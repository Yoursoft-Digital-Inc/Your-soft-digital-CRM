import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { projectsRepository } from './projects.repository';
import { normalizeProjectDto, ProjectQueryDto, toNumber } from './projects.dto';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { AppError } from '../../common/errors/AppError';
import { DataAccessContext } from '../../common/access/data-access';
import { liveInvoiceSyncService } from './live-invoice-sync.service';
import { seedProjectStages } from './seed-project-stages';

const STANDARD_ROOFING_TASKS = [
  { title: 'Day 1 - Site setup, safety check, and material delivery', taskType: 'SCHEDULING', priority: 'HIGH', offsetDays: 0 },
  { title: 'Day 1 - Tear off damaged roofing and protect property', taskType: 'GENERAL', priority: 'HIGH', offsetDays: 0 },
  { title: 'Day 2 - Decking repair, underlayment, and flashing prep', taskType: 'GENERAL', priority: 'HIGH', offsetDays: 1 },
  { title: 'Day 3 - Install roofing system and ventilation', taskType: 'GENERAL', priority: 'HIGH', offsetDays: 2 },
  { title: 'Day 4 - Ridge, flashing, gutters, and detail work', taskType: 'GENERAL', priority: 'NORMAL', offsetDays: 3 },
  { title: 'Day 5 - Cleanup, magnet sweep, final inspection, and warranty handoff', taskType: 'INSPECTION', priority: 'HIGH', offsetDays: 4 },
] as const;

const ROOFING_STAGE_SLUGS = [
  'inspection',
  'estimate',
  'insurance',
  'permit',
  'production',
  'quality-check',
  'completed',
  'invoiced',
] as const;

type RoofingStageSlug = typeof ROOFING_STAGE_SLUGS[number];

const PIPELINE_STAGE_INDEX = new Map<string, number>(
  ROOFING_STAGE_SLUGS.map((stage, index) => [stage, index]),
);

const NOT_FOUND_MESSAGES = new Set([
  'PROJECT_NOT_FOUND',
  'PROJECT_TASK_NOT_FOUND',
  'PROJECT_MATERIAL_NOT_FOUND',
  'PROJECT_LABOR_NOT_FOUND',
  'PROJECT_EXPENSE_NOT_FOUND',
  'PROJECT_CREW_ASSIGNMENT_NOT_FOUND',
  'PROJECT_DOCUMENT_NOT_FOUND',
  'PROJECT_PHOTO_NOT_FOUND',
  'PROJECT_NOTE_NOT_FOUND',
  'PROJECT_INSPECTION_NOT_FOUND',
  'PROJECT_CHANGE_ORDER_NOT_FOUND',
  'QUOTE_NOT_FOUND',
]);

function mapProjectError(error: unknown): never {
  if (error instanceof AppError) {
    throw error;
  }

  if (error instanceof Error && NOT_FOUND_MESSAGES.has(error.message)) {
    throw new NotFoundError('Requested resource not found', ErrorCodes.RESOURCE_NOT_FOUND);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new ConflictError('A project resource with this unique value already exists', ErrorCodes.RESOURCE_ALREADY_EXISTS);
    }
    if (error.code === 'P2003') {
      throw new BadRequestError('Invalid related resource reference', ErrorCodes.INVALID_INPUT);
    }
  }

  if (error instanceof Error) {
    throw new BadRequestError(error.message, ErrorCodes.INVALID_INPUT);
  }

  throw new BadRequestError('Project operation failed', ErrorCodes.INVALID_INPUT);
}

export class ProjectsService {
  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      mapProjectError(error);
    }
  }

  private async syncProjectRevenueState(
    projectId: string,
    tenantId: string,
    options?: { allowCompletedSync?: boolean },
  ) {
    const current = await projectsRepository.findById(projectId, tenantId);
    const isCompleted = (current as any)?.status === 'COMPLETED' || Boolean((current as any)?.isCompleted);
    if (isCompleted && !options?.allowCompletedSync) {
      return;
    }

    await projectsRepository.recalculateFinancials(projectId, tenantId);
    await liveInvoiceSyncService.syncProjectInvoiceDraft(tenantId, projectId, options);
  }

  private async getProjectDetailOrThrow(projectId: string, tenantId: string) {
    const project = await projectsRepository.findById(projectId, tenantId);
    if (!project) {
      throw new NotFoundError('Project not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
    return project;
  }

  private asCustomFields(projectOrDto: Record<string, any>): Record<string, any> {
    const customFields = projectOrDto.customFields;
    return customFields && typeof customFields === 'object' && !Array.isArray(customFields) ? customFields : {};
  }

  private addDays(date: Date, days: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  private async runPostCreateActions(project: Record<string, any>, tenantId: string, createdById?: string) {
    const customFields = this.asCustomFields(project);
    const notifications = customFields.notifications && typeof customFields.notifications === 'object' ? customFields.notifications : {};
    const actions = customFields.postCreateActions && typeof customFields.postCreateActions === 'object' ? customFields.postCreateActions : {};
    const shouldCreateTasks = notifications.createTasksFromTemplate !== false;
    let preferredAssignee = project.projectManagerId || project.salesRepId || undefined;
    if (shouldCreateTasks && !preferredAssignee && createdById) {
      const creator = await prisma.employee.findFirst({
        where: { tenantId, OR: [{ id: createdById }, { userId: createdById }] },
        select: { id: true },
      });
      preferredAssignee = creator?.id;
    }
    const startDate = project.estimatedStartDate ? new Date(project.estimatedStartDate) : new Date();

    if (shouldCreateTasks) {
      const existingTasks = await projectsRepository.getTasks(project.id, tenantId);
      const existingTitles = new Set(existingTasks.map((task: any) => String(task.title || '').toLowerCase()));
      const standardTasks = STANDARD_ROOFING_TASKS.map((task) => ({
        title: task.title,
        description: 'Auto-created roofing production task.',
        taskType: task.taskType,
        priority: task.priority,
        offsetDays: task.offsetDays,
        estimatedMinutes: undefined as number | undefined,
      }));
      const templateTasks = Array.isArray(customFields.templateTasks)
        ? customFields.templateTasks
          .filter((task: any) => task && typeof task === 'object' && String(task.title || '').trim().length > 0)
          .map((task: any, index: number) => ({
            title: String(task.title || '').trim(),
            description: task.description || 'Auto-created from job template.',
            taskType: task.taskType || 'GENERAL',
            priority: task.priority || 'NORMAL',
            offsetDays: Number.isFinite(Number(task.offsetDays)) ? Number(task.offsetDays) : index,
            estimatedMinutes: Number.isFinite(Number(task.estimatedMinutes)) ? Number(task.estimatedMinutes) : undefined,
          }))
        : [];
      const tasksToCreate = templateTasks.length > 0 ? templateTasks : standardTasks;

      for (const [index, task] of tasksToCreate.entries()) {
        if (existingTitles.has(task.title.toLowerCase())) continue;
        await projectsRepository.createTask(project.id, tenantId, {
          title: task.title,
          description: task.description || 'Auto-created roofing production task.',
          taskType: task.taskType,
          priority: task.priority,
          status: 'PENDING',
          assignedToId: preferredAssignee,
          startDate: this.addDays(startDate, task.offsetDays).toISOString(),
          dueDate: this.addDays(startDate, task.offsetDays).toISOString(),
          estimatedMinutes: task.estimatedMinutes,
          sortOrder: index,
        }, createdById);
      }
    }

    if (customFields.crewId && customFields.assignCrewLater !== true) {
      const existingAssignments = Array.isArray(project.crewAssignments) ? project.crewAssignments : [];
      const alreadyAssigned = existingAssignments.some((assignment: any) => assignment.crewId === customFields.crewId);
      if (!alreadyAssigned) {
        await projectsRepository.assignCrew(project.id, tenantId, {
          crewId: customFields.crewId,
          scheduledStartDate: startDate.toISOString(),
          scheduledEndDate: (project.estimatedEndDate ? new Date(project.estimatedEndDate) : this.addDays(startDate, 4)).toISOString(),
          status: 'SCHEDULED',
          workerCount: Number(customFields.crewMemberCount || 0),
          notes: customFields.crewInstructions || project.internalNotes || null,
        });
      }
    }

    if (actions.scheduleInspection) {
      const inspections = Array.isArray(project.projectInspections) ? project.projectInspections : [];
      const hasInitialInspection = inspections.some((inspection: any) => inspection.type === 'INITIAL');
      if (!hasInitialInspection) {
        await projectsRepository.scheduleInspection(project.id, tenantId, {
          type: 'INITIAL',
          scheduledDate: startDate.toISOString(),
          status: 'SCHEDULED',
          notes: 'Auto-scheduled from project creation workflow.',
        }, createdById);
      }
    }

    if (actions.generateInvoice || project.clientId) {
      await this.syncProjectRevenueState(project.id, tenantId);
    }
  }

  private async emitCreatedStageEvent(project: Record<string, any>, tenantId: string, changedById?: string) {
    if (!project.stageId || !project.stage) return;
    const { eventBus } = await import('../../common/events/event-bus');
    eventBus.emit('project.stageChanged', {
      tenantId,
      projectId: project.id,
      projectName: project.name || '',
      clientId: project.clientId || undefined,
      clientName: project.client?.clientName || undefined,
      previousStageSlug: undefined,
      previousStageName: undefined,
      newStageSlug: project.stage.slug,
      newStageName: project.stage.name,
      contractValue: project.contractValue ? Number(project.contractValue) : undefined,
      changedById,
      projectManagerId: project.projectManagerId || undefined,
      salesRepId: project.salesRepId || undefined,
    });
  }

  private async autoAdvanceApprovedPermit(projectId: string, tenantId: string, changedById?: string) {
    const project = await this.getProjectDetailOrThrow(projectId, tenantId) as Record<string, any>;
    const stageSlug = String(project.stage?.slug || '').toLowerCase();
    const permitStatus = String(project.permitStatus || '').toUpperCase();
    const permitCleared = project.permitRequired === false || permitStatus === 'APPROVED' || permitStatus === 'NOT_REQUIRED';
    if (stageSlug !== 'permit' || !permitCleared) {
      return;
    }

    const productionStage = await prisma.projectStage.findFirst({
      where: { tenantId, slug: 'production' },
      select: { id: true },
    });
    if (!productionStage || productionStage.id === project.stageId) {
      return;
    }

    await this.updateStage(
      projectId,
      tenantId,
      productionStage.id,
      changedById,
      'Permit approved or not required; moved to Production automatically.',
    );
  }

  private normalizeProjectType(serviceType?: string | null): 'REPAIR' | 'REPLACEMENT' | 'INSPECTION' | 'MAINTENANCE' | 'INSURANCE_CLAIM' | 'OTHER' {
    const value = String(serviceType || '').toLowerCase();
    if (value.includes('repair')) return 'REPAIR';
    if (value.includes('inspect')) return 'INSPECTION';
    if (value.includes('maint')) return 'MAINTENANCE';
    if (value.includes('insurance') || value.includes('claim') || value.includes('storm') || value.includes('hail')) return 'INSURANCE_CLAIM';
    if (value.includes('replace') || value.includes('roof')) return 'REPLACEMENT';
    return 'REPLACEMENT';
  }

  private normalizePropertyType(propertyType?: string | null): 'RESIDENTIAL' | 'COMMERCIAL' | 'MULTI_FAMILY' | 'HOA' | 'INDUSTRIAL' {
    const value = String(propertyType || '').toLowerCase();
    if (value.includes('commercial')) return 'COMMERCIAL';
    if (value.includes('multi')) return 'MULTI_FAMILY';
    if (value.includes('hoa')) return 'HOA';
    if (value.includes('industrial')) return 'INDUSTRIAL';
    return 'RESIDENTIAL';
  }

  private normalizePriority(urgency?: string | null): 'NORMAL' | 'HIGH' | 'URGENT' | 'EMERGENCY' {
    const value = String(urgency || '').toLowerCase();
    if (value.includes('emergency')) return 'EMERGENCY';
    if (value.includes('asap') || value.includes('urgent')) return 'URGENT';
    if (value.includes('soon') || value.includes('week')) return 'HIGH';
    return 'NORMAL';
  }

  private async getStageIdBySlug(tenantId: string, slug: RoofingStageSlug): Promise<string | undefined> {
    let stage = await prisma.projectStage.findFirst({
      where: { tenantId, slug },
      select: { id: true },
    });

    if (!stage) {
      await seedProjectStages();
      stage = await prisma.projectStage.findFirst({
        where: { tenantId, slug },
        select: { id: true },
      });
    }

    return stage?.id;
  }

  private async findPipelineProject(tenantId: string, refs: { clientId?: string | null; leadId?: string | null; quoteId?: string | null }) {
    const or: Prisma.ProjectWhereInput[] = [];
    if (refs.clientId) or.push({ clientId: refs.clientId });
    if (refs.leadId) or.push({ leadId: refs.leadId });
    if (refs.quoteId) or.push({ quoteId: refs.quoteId });
    if (or.length === 0) return null;

    return prisma.project.findFirst({
      where: {
        tenantId,
        deletedAt: null,
        status: { not: 'ARCHIVED' },
        OR: or,
      },
      include: {
        stage: true,
        projectInspections: { select: { id: true }, take: 1 },
        projectDocuments: {
          where: { category: 'INSPECTION_REPORT' },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async addUniquePipelineNote(projectId: string, tenantId: string, content: string, createdById?: string) {
    const existing = await prisma.projectNote.findFirst({
      where: {
        tenantId,
        projectId,
        content,
      },
      select: { id: true },
    });

    if (existing) return;

    await projectsRepository.addNote(projectId, tenantId, {
      content,
      noteType: 'IMPORTANT',
      isInternal: true,
      visibleToClient: false,
    }, createdById);
  }

  private async hasInspectionEvidence(project: Record<string, any>, tenantId: string): Promise<boolean> {
    if (Array.isArray(project.projectInspections) && project.projectInspections.length > 0) return true;
    if (Array.isArray(project.projectDocuments) && project.projectDocuments.length > 0) return true;

    if (project.leadId || project.clientId) {
      const inspection = await prisma.leadInspection.findFirst({
        where: {
          tenantId,
          OR: [
            ...(project.leadId ? [{ leadId: project.leadId }] : []),
            ...(project.clientId ? [{ clientId: project.clientId }] : []),
          ],
        },
        select: { id: true },
      });
      return Boolean(inspection);
    }

    return false;
  }

  private async moveProjectToStageSlug(
    projectId: string,
    tenantId: string,
    slug: RoofingStageSlug,
    changedById?: string,
    notes?: string,
  ) {
    const project = await this.getProjectDetailOrThrow(projectId, tenantId) as Record<string, any>;
    const currentSlug = String(project.stage?.slug || '').toLowerCase();
    const currentIndex = PIPELINE_STAGE_INDEX.get(currentSlug);
    const targetIndex = PIPELINE_STAGE_INDEX.get(slug) ?? 0;
    const stageId = await this.getStageIdBySlug(tenantId, slug);

    if (!stageId) return project;
    if (currentSlug === slug) return project;
    if (currentIndex !== undefined && currentIndex > targetIndex) return project;

    return this.updateStage(projectId, tenantId, stageId, changedById, notes);
  }

  private async createPipelineProject(
    tenantId: string,
    refs: { clientId?: string | null; leadId?: string | null; quoteId?: string | null },
    stageSlug: RoofingStageSlug,
    createdById?: string,
  ) {
    const [lead, client, quote, stageId] = await Promise.all([
      refs.leadId
        ? prisma.lead.findFirst({
          where: { id: refs.leadId, tenantId },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            propertyAddress: true,
            city: true,
            state: true,
            zipCode: true,
            serviceType: true,
            propertyType: true,
            urgencyLevel: true,
            currentRoofMaterial: true,
            potentialValue: true,
            assignedToId: true,
            isInsuranceClaim: true,
            insuranceCompanyName: true,
            claimNumber: true,
            notes: true,
          },
        })
        : Promise.resolve(null),
      refs.clientId
        ? prisma.client.findFirst({
          where: { id: refs.clientId, tenantId },
          select: {
            id: true,
            clientName: true,
            streetAddress: true,
            city: true,
            province: true,
            postalCode: true,
            serviceType: true,
            propertyType: true,
            currentRoofMaterial: true,
            assignedOwnerId: true,
            internalNotes: true,
          },
        })
        : Promise.resolve(null),
      refs.quoteId
        ? prisma.quote.findFirst({
          where: { id: refs.quoteId, tenantId },
          select: { id: true, quoteNumber: true, total: true, notes: true },
        })
        : Promise.resolve(null),
      this.getStageIdBySlug(tenantId, stageSlug),
    ]);

    const clientName = client?.clientName || [lead?.firstName, lead?.lastName].filter(Boolean).join(' ') || 'New Client';
    const serviceType = lead?.serviceType || client?.serviceType || 'Roof Replacement';
    const address = lead?.propertyAddress || client?.streetAddress || null;
    const value = quote?.total ? toNumber(quote.total) : toNumber(lead?.potentialValue);
    const details = [
      'Project auto-created from CRM pipeline.',
      `Client: ${clientName}`,
      address ? `Property: ${address}` : null,
      serviceType ? `Service: ${serviceType}` : null,
      value > 0 ? `Estimated value: $${value.toLocaleString()}` : null,
    ].filter(Boolean).join(' ');

    const project = await this.create(tenantId, {
      name: `${serviceType} - ${clientName}`,
      description: details,
      clientId: refs.clientId || undefined,
      leadId: refs.leadId || undefined,
      quoteId: refs.quoteId || undefined,
      status: 'ACTIVE',
      priority: this.normalizePriority(lead?.urgencyLevel),
      projectType: this.normalizeProjectType(serviceType),
      propertyType: this.normalizePropertyType(lead?.propertyType || client?.propertyType),
      stageId: stageId || undefined,
      salesRepId: lead?.assignedToId || client?.assignedOwnerId || undefined,
      contractValue: value > 0 ? value : undefined,
      estimatedCost: value > 0 ? Math.round(value * 0.65) : undefined,
      budget: value > 0 ? value : undefined,
      roofType: lead?.currentRoofMaterial || client?.currentRoofMaterial || undefined,
      jobSiteAddress: address || undefined,
      jobSiteCity: lead?.city || client?.city || undefined,
      jobSiteState: lead?.state || client?.province || undefined,
      jobSiteZip: lead?.zipCode || client?.postalCode || undefined,
      isInsuranceJob: String(lead?.isInsuranceClaim || '').toLowerCase() === 'yes',
      insuranceCompany: lead?.insuranceCompanyName || undefined,
      claimNumber: lead?.claimNumber || undefined,
      internalNotes: lead?.notes || client?.internalNotes || quote?.notes || undefined,
      customFields: {
        pipelineSource: 'crm-automation',
        pipelineCreatedFrom: refs.quoteId ? 'quote' : refs.leadId ? 'lead' : 'client',
      },
    }, createdById);

    return project as Record<string, any>;
  }

  async ensureProjectForConvertedLead(
    tenantId: string,
    refs: { leadId: string; clientId: string },
    createdById?: string,
  ) {
    return this.guarded(async () => {
      const existing = await this.findPipelineProject(tenantId, refs);
      if (existing) {
        await projectsRepository.update(existing.id, tenantId, {
          clientId: existing.clientId || refs.clientId,
          leadId: existing.leadId || refs.leadId,
        });
        await this.addUniquePipelineNote(
          existing.id,
          tenantId,
          'Lead converted into client; project linked to the client pipeline.',
          createdById,
        );
        await this.moveProjectToStageSlug(existing.id, tenantId, 'inspection', createdById, 'Lead converted; project is ready for inspection.');
        return this.getProjectDetailOrThrow(existing.id, tenantId);
      }

      const project = await this.createPipelineProject(tenantId, refs, 'inspection', createdById);
      await this.addUniquePipelineNote(
        project.id,
        tenantId,
        'Lead converted into client; project created automatically and moved to Inspection.',
        createdById,
      );
      return this.getProjectDetailOrThrow(project.id, tenantId);
    });
  }

  async syncLeadInspectionToProject(
    tenantId: string,
    inspection: Record<string, any>,
    changedById?: string,
  ) {
    return this.guarded(async () => {
      const refs = {
        leadId: inspection.leadId || undefined,
        clientId: inspection.clientId || undefined,
      };
      // Jobs are created only when the deal is won (QA-1 #7). An inspection
      // is linked to a job that already exists, never creates one.
      const project = await this.findPipelineProject(tenantId, refs);
      if (!project) return null;
      const projectId = project.id;

      await this.moveProjectToStageSlug(
        projectId,
        tenantId,
        'inspection',
        changedById,
        'Inspection created against this client/lead.',
      );

      const existingProjectInspection = await prisma.projectInspection.findFirst({
        where: {
          tenantId,
          projectId,
          notes: { contains: inspection.id },
        },
        select: { id: true },
      });

      if (!existingProjectInspection) {
        await projectsRepository.scheduleInspection(projectId, tenantId, {
          type: 'INITIAL',
          scheduledDate: inspection.inspectionDate || new Date().toISOString(),
          actualDate: inspection.inspectionDate || new Date().toISOString(),
          status: 'COMPLETED',
          notes: `Linked CRM inspection ${inspection.id}${inspection.inspectorName ? ` by ${inspection.inspectorName}` : ''}.`,
        }, changedById);
      }

      const fileIds = Array.isArray(inspection.photoFileIds) ? inspection.photoFileIds : [];
      if (fileIds.length > 0) {
        await prisma.file.updateMany({
          where: { tenantId, id: { in: fileIds } },
          data: { projectId },
        });

        const pdfFiles = await prisma.file.findMany({
          where: { tenantId, id: { in: fileIds }, mimeType: 'application/pdf' },
          select: { id: true, originalName: true },
        });

        for (const file of pdfFiles) {
          const existingDocument = await prisma.projectDocument.findFirst({
            where: { tenantId, projectId, documentId: file.id },
            select: { id: true },
          });
          if (!existingDocument) {
            await projectsRepository.attachDocument(projectId, tenantId, {
              documentId: file.id,
              category: 'INSPECTION_REPORT',
              description: file.originalName || 'Inspection report PDF',
              visibleToClient: true,
            }, changedById);
          }
        }
      }

      await this.addUniquePipelineNote(
        projectId,
        tenantId,
        'Inspection created/linked; project pipeline is now at Inspection.',
        changedById,
      );

      return this.getProjectDetailOrThrow(projectId, tenantId);
    });
  }

  async syncEstimateToProject(
    tenantId: string,
    quote: { quoteId: string; quoteNumber?: string | null; clientId?: string | null; leadId?: string | null; total?: number | null },
    changedById?: string,
  ) {
    return this.guarded(async () => {
      // Jobs are created only when the deal is won (QA-1 #7): a draft or sent
      // estimate updates the job that already exists and never creates one
      // (that made jobs with no client, and a second job per extra quote).
      // Only the job explicitly linked to this quote. A job found through the
      // client or lead is someone else's deal: adopting it re-priced an
      // unrelated $12,000 job when a $1,130 quote was created (Final-B
      // retest). Signing goes through findDealProject.
      if (!quote.quoteId) return null;
      const project = await prisma.project.findFirst({
        where: { tenantId, quoteId: quote.quoteId, deletedAt: null, status: { not: 'ARCHIVED' } },
        include: {
          stage: true,
          projectInspections: { select: { id: true }, take: 1 },
          projectDocuments: { where: { category: 'INSPECTION_REPORT' }, select: { id: true }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!project) return null;
      const projectId = project.id;

      const hasInspection = await this.hasInspectionEvidence(project as any, tenantId);
      if (!hasInspection) {
        await this.addUniquePipelineNote(
          projectId,
          tenantId,
          'Inspection stage was skipped before estimate creation. Review whether a site inspection is still required.',
          changedById,
        );
      }

      await this.moveProjectToStageSlug(
        projectId,
        tenantId,
        'estimate',
        changedById,
        quote.quoteNumber ? `Estimate ${quote.quoteNumber} created/updated.` : 'Estimate created/updated.',
      );

      return this.getProjectDetailOrThrow(projectId, tenantId);
    });
  }

  /**
   * Lead lost (QA-1 #7): archive its jobs that never got past the sales
   * stage — no signed/accepted quote, no payment, not in production.
   * Returns the number of jobs archived.
   */
  async archiveJobsForLostLead(tenantId: string, leadId: string): Promise<number> {
    const result = await prisma.project.updateMany({
      where: {
        tenantId,
        leadId,
        deletedAt: null,
        status: { in: ['DRAFT', 'PENDING', 'PLANNING', 'ACTIVE'] },
        isCompleted: false,
        OR: [{ quoteId: null }, { quote: { status: { notIn: ['SIGNED', 'ACCEPTED'] } } }],
        invoices: { none: { amountPaid: { gt: 0 } } },
      },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    return result.count;
  }

  /**
   * Deal won (quote accepted/signed or proposal accepted): returns the one job
   * for this quote/lead/client, creating it only if the pipeline has none yet.
   * Every deal-won listener goes through here so an acceptance never creates
   * more than one job.
   */
  /**
   * The job that belongs to this deal: the one linked to the quote, else an
   * open job of the same lead that has no won quote of its own. Never a job
   * found only through the client — signing a quote must not re-price an
   * unrelated job of the same client (QA Final-B #1).
   */
  async findDealProject(tenantId: string, refs: { quoteId?: string | null; leadId?: string | null }) {
    const base = { tenantId, deletedAt: null, status: { not: 'ARCHIVED' as const } };
    const include = {
      stage: true,
      projectInspections: { select: { id: true }, take: 1 },
      projectDocuments: { where: { category: 'INSPECTION_REPORT' as const }, select: { id: true }, take: 1 },
    };
    if (refs.quoteId) {
      const byQuote = await prisma.project.findFirst({ where: { ...base, quoteId: refs.quoteId }, include, orderBy: { createdAt: 'desc' } });
      if (byQuote) return byQuote;
    }
    if (refs.leadId) {
      return prisma.project.findFirst({
        where: {
          ...base,
          leadId: refs.leadId,
          OR: [{ quoteId: null }, { quote: { status: { notIn: ['SIGNED', 'ACCEPTED'] } } }],
        },
        include,
        orderBy: { createdAt: 'desc' },
      });
    }
    return null;
  }

  async ensureProjectForAcceptedQuote(
    tenantId: string,
    refs: { quoteId?: string | null; clientId?: string | null; leadId?: string | null; total?: number | null },
    createdById?: string,
  ) {
    return this.guarded(async () => {
      let project = await this.findDealProject(tenantId, refs);
      if (!project) {
        project = await this.createPipelineProject(tenantId, refs, 'estimate', createdById) as any;
      }
      if (!project) {
        throw new BadRequestError('Project pipeline could not be created for this deal', ErrorCodes.INVALID_INPUT);
      }
      const projectId = project.id;
      const total = Number(refs.total || 0);

      await projectsRepository.update(projectId, tenantId, {
        clientId: (project as any).clientId || refs.clientId || undefined,
        leadId: (project as any).leadId || refs.leadId || undefined,
        quoteId: refs.quoteId || (project as any).quoteId || undefined,
        // The accepted quote is the contract.
        ...(total > 0 ? { contractValue: total, budget: total } : {}),
      });
      await this.syncProjectRevenueState(projectId, tenantId);
      return this.getProjectDetailOrThrow(projectId, tenantId);
    });
  }

  async create(tenantId: string, data: Record<string, any>, createdById?: string) {
    const dto = normalizeProjectDto(data);
    // A hand-made job gets an invoice draft only when asked for
    // (postCreateActions.generateInvoice === true); no flag means no draft.
    const fields = this.asCustomFields(dto);
    const actions = fields.postCreateActions && typeof fields.postCreateActions === 'object' ? fields.postCreateActions : {};
    if (actions.generateInvoice !== true) {
      dto.customFields = { ...fields, postCreateActions: { ...actions, generateInvoice: false } } as any;
    }
    return this.guarded(async () => {
      const project = await projectsRepository.create(tenantId, dto, createdById);
      await this.runPostCreateActions(project as any, tenantId, createdById);
      await this.emitCreatedStageEvent(project as any, tenantId, createdById);
      await this.emitProjectCreated(project as any, tenantId);
      return this.getProjectDetailOrThrow(project.id, tenantId);
    });
  }

  /** Every job (hand-made or automatic) starts the project.created automation. */
  private async emitProjectCreated(project: Record<string, any>, tenantId: string) {
    // Job templates are stored as projects but are not real jobs.
    if (this.asCustomFields(project).jobTemplate === true) return;
    let assignedToUserId: string | undefined;
    const assigneeId = project.projectManagerId || project.salesRepId;
    if (assigneeId) {
      const employee = await prisma.employee.findFirst({ where: { id: assigneeId, tenantId }, select: { userId: true } });
      assignedToUserId = employee?.userId || undefined;
    }
    const { eventBus } = await import('../../common/events/event-bus');
    eventBus.emit('project.created', {
      tenantId,
      projectId: project.id,
      projectName: project.name || '',
      clientId: project.clientId || undefined,
      assignedToUserId,
    });
  }

  private async emitStatusChanged(previous: Record<string, any> | null | undefined, project: Record<string, any>, tenantId: string) {
    const previousStatus = String(previous?.status || '');
    const newStatus = String(project?.status || '');
    if (!newStatus || previousStatus === newStatus) return;
    const { eventBus } = await import('../../common/events/event-bus');
    eventBus.emit('project.statusChanged', {
      tenantId,
      projectId: project.id,
      projectName: project.name || '',
      previousStatus,
      newStatus,
      clientId: project.clientId || undefined,
    });
  }

  async saveDraft(tenantId: string, data: Record<string, any>, createdById?: string) {
    const dto = normalizeProjectDto(data);
    return this.guarded(async () => {
      const draft = await projectsRepository.saveDraft(tenantId, dto, createdById);
      return this.getProjectDetailOrThrow(draft.id, tenantId);
    });
  }

  async createFromQuote(tenantId: string, quoteId: string, userId?: string) {
    return this.guarded(async () => {
      const project = await projectsRepository.createFromQuote(tenantId, quoteId, userId);
      const projectId = (project as any)?.id;
      if (!projectId) {
        throw new NotFoundError('Project not found', ErrorCodes.RESOURCE_NOT_FOUND);
      }
      await this.syncProjectRevenueState(projectId, tenantId);
      return this.getProjectDetailOrThrow(projectId, tenantId);
    });
  }

  async getById(id: string, tenantId: string) {
    return this.guarded(async () => {
      const current = await this.getProjectDetailOrThrow(id, tenantId);
      const isCompleted = (current as any)?.status === 'COMPLETED' || Boolean((current as any)?.isCompleted);
      if (!isCompleted) {
        await liveInvoiceSyncService.syncProjectInvoiceDraft(tenantId, id);
      }
      return this.getProjectDetailOrThrow(id, tenantId);
    });
  }

  async getStages(tenantId: string) {
    return this.guarded(async () => {
      let stages = await projectsRepository.getStages(tenantId);
      const existingSlugs = new Set(stages.map((stage: any) => String(stage.slug || '')));
      const missingRoofingStage = ROOFING_STAGE_SLUGS.some((slug) => !existingSlugs.has(slug));
      if (missingRoofingStage) {
        await seedProjectStages();
        stages = await projectsRepository.getStages(tenantId);
      }
      return stages;
    });
  }

  async getAvailableCrews(tenantId: string) {
    return this.guarded(() => projectsRepository.getAvailableCrews(tenantId));
  }

  async getMany(tenantId: string, query: ProjectQueryDto, dataAccess?: DataAccessContext) {
    return this.guarded(async () => {
      const { data, total } = await projectsRepository.findMany(tenantId, query, dataAccess);
      const page = query.page ?? 1;
      const limit = query.limit ?? 20;
      const totalPages = Math.ceil(total / limit);

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      };
    });
  }

  async getKanban(tenantId: string, dataAccess?: DataAccessContext) {
    return this.guarded(() => projectsRepository.getKanban(tenantId, dataAccess));
  }

  async getCalendar(tenantId: string, dataAccess?: DataAccessContext) {
    return this.guarded(() => projectsRepository.getCalendar(tenantId, dataAccess));
  }

  async getMap(tenantId: string, dataAccess?: DataAccessContext) {
    return this.guarded(() => projectsRepository.getMap(tenantId, dataAccess));
  }

  async getSummaryStats(tenantId: string, dataAccess?: DataAccessContext) {
    return this.guarded(() => projectsRepository.getSummaryStats(tenantId, dataAccess));
  }

  async update(id: string, tenantId: string, data: Record<string, any>, changedById?: string) {
    const dto = normalizeProjectDto(data);
    return this.guarded(async () => {
      const previous = dto.status !== undefined ? await projectsRepository.findById(id, tenantId) : null;
      const project = await projectsRepository.update(id, tenantId, dto);
      await this.syncProjectRevenueState(project.id, tenantId);
      await this.autoAdvanceApprovedPermit(project.id, tenantId, changedById);
      if (previous) await this.emitStatusChanged(previous as any, project as any, tenantId);
      return this.getProjectDetailOrThrow(project.id, tenantId);
    });
  }

  async updateStage(id: string, tenantId: string, stageId: string, changedById?: string, notes?: string) {
    // Fetch current project + stage info before update
    const currentProject = await projectsRepository.findById(id, tenantId);
    const previousStage = (currentProject as any)?.stage;

    const updated = await this.guarded(() => projectsRepository.updateStage(id, tenantId, stageId, changedById, notes));

    // Fetch new stage to get slug/name
    const newStage = await prisma.projectStage.findUnique({ where: { id: stageId } });

    if (newStage) {
      const { eventBus } = await import('../../common/events/event-bus');
      eventBus.emit('project.stageChanged', {
        tenantId,
        projectId: id,
        projectName: (updated as any)?.name || '',
        clientId: (updated as any)?.clientId || undefined,
        clientName: (updated as any)?.client?.clientName || undefined,
        previousStageSlug: previousStage?.slug || undefined,
        previousStageName: previousStage?.name || undefined,
        newStageSlug: newStage.slug,
        newStageName: newStage.name,
        contractValue: (updated as any)?.contractValue ? Number((updated as any).contractValue) : undefined,
        changedById,
        projectManagerId: (updated as any)?.projectManagerId || undefined,
        salesRepId: (updated as any)?.salesRepId || undefined,
      });
    }

    return updated;
  }

  async updateStatus(id: string, tenantId: string, status: string) {
    return this.guarded(async () => {
      const previous = await projectsRepository.findById(id, tenantId);
      const project = await projectsRepository.updateStatus(id, tenantId, status);
      await this.emitStatusChanged(previous as any, project as any, tenantId);
      const allowCompletedSync = status === 'COMPLETED';
      await this.syncProjectRevenueState(project.id, tenantId, { allowCompletedSync });
      return this.getProjectDetailOrThrow(project.id, tenantId);
    });
  }

  async assignProjectManager(id: string, tenantId: string, projectManagerId?: string | null) {
    return this.guarded(() => projectsRepository.assignProjectManager(id, tenantId, projectManagerId));
  }

  async delete(id: string, tenantId: string) {
    return this.guarded(async () => {
      await projectsRepository.softDelete(id, tenantId);
    });
  }

  async getFinancials(id: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getFinancials(id, tenantId));
  }

  async getProfitability(id: string, tenantId: string) {
    return this.guarded(async () => {
      const financials = await projectsRepository.getFinancials(id, tenantId);
      const contractValue = toNumber(financials.project?.contractValue);
      const actualCost = financials.materialsCost + financials.laborCost + financials.expensesCost;
      const grossProfit = contractValue - actualCost;
      const profitMargin = contractValue > 0 ? (grossProfit / contractValue) * 100 : 0;

      return {
        project: financials.project,
        contractValue,
        actualCost,
        grossProfit,
        profitMargin,
        estimatedCost: toNumber(financials.project?.estimatedCost),
        invoiced: financials.invoiced,
        paid: financials.paid,
        outstanding: financials.invoiced - financials.paid,
        breakdown: {
          materials: financials.materialsCost,
          labor: financials.laborCost,
          expenses: financials.expensesCost,
        },
      };
    });
  }

  async recalculateFinancials(id: string, tenantId: string) {
    return this.guarded(async () => {
      const result = await projectsRepository.recalculateFinancials(id, tenantId);
      await liveInvoiceSyncService.syncProjectInvoiceDraft(tenantId, id);
      return result;
    });
  }

  async getTasks(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getTasks(projectId, tenantId));
  }

  async createTask(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.createTask(projectId, tenantId, data, userId));
  }

  async updateTask(projectId: string, taskId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updateTask(projectId, taskId, tenantId, data));
  }

  async completeTask(projectId: string, taskId: string, tenantId: string, userId?: string) {
    return this.guarded(() => projectsRepository.completeTask(projectId, taskId, tenantId, userId));
  }

  async deleteTask(projectId: string, taskId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.deleteTask(projectId, taskId, tenantId));
  }

  async getMaterials(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getMaterials(projectId, tenantId));
  }

  async addMaterial(projectId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(async () => {
      const material = await projectsRepository.addMaterial(projectId, tenantId, data);
      await this.syncProjectRevenueState(projectId, tenantId);
      return material;
    });
  }

  async updateMaterial(projectId: string, materialId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(async () => {
      const material = await projectsRepository.updateMaterial(projectId, materialId, tenantId, data);
      await this.syncProjectRevenueState(projectId, tenantId);
      return material;
    });
  }

  async deleteMaterial(projectId: string, materialId: string, tenantId: string) {
    return this.guarded(async () => {
      const deleted = await projectsRepository.deleteMaterial(projectId, materialId, tenantId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return deleted;
    });
  }

  async importMaterialsFromQuote(projectId: string, tenantId: string) {
    return this.guarded(async () => {
      const result = await projectsRepository.importMaterialsFromQuote(projectId, tenantId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return result;
    });
  }

  async getLabor(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getLabor(projectId, tenantId));
  }

  async addLabor(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(async () => {
      const labor = await projectsRepository.addLabor(projectId, tenantId, data, userId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return labor;
    });
  }

  async updateLabor(projectId: string, laborId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(async () => {
      const labor = await projectsRepository.updateLabor(projectId, laborId, tenantId, data);
      await this.syncProjectRevenueState(projectId, tenantId);
      return labor;
    });
  }

  async deleteLabor(projectId: string, laborId: string, tenantId: string) {
    return this.guarded(async () => {
      const deleted = await projectsRepository.deleteLabor(projectId, laborId, tenantId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return deleted;
    });
  }

  async getLaborSummary(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getLaborSummary(projectId, tenantId));
  }

  async getExpenses(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getExpenses(projectId, tenantId));
  }

  async addExpense(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(async () => {
      const expense = await projectsRepository.addExpense(projectId, tenantId, data, userId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return expense;
    });
  }

  async updateExpense(projectId: string, expenseId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(async () => {
      const expense = await projectsRepository.updateExpense(projectId, expenseId, tenantId, data);
      await this.syncProjectRevenueState(projectId, tenantId);
      return expense;
    });
  }

  async deleteExpense(projectId: string, expenseId: string, tenantId: string) {
    return this.guarded(async () => {
      const deleted = await projectsRepository.deleteExpense(projectId, expenseId, tenantId);
      await this.syncProjectRevenueState(projectId, tenantId);
      return deleted;
    });
  }

  async getCrewAssignments(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getCrewAssignments(projectId, tenantId));
  }

  async assignCrew(projectId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.assignCrew(projectId, tenantId, data));
  }

  async updateCrewAssignment(projectId: string, assignmentId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updateCrewAssignment(projectId, assignmentId, tenantId, data));
  }

  async deleteCrewAssignment(projectId: string, assignmentId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.deleteCrewAssignment(projectId, assignmentId, tenantId));
  }

  async getDocuments(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getDocuments(projectId, tenantId));
  }

  async attachDocument(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.attachDocument(projectId, tenantId, data, userId));
  }

  async removeDocument(projectId: string, docId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.removeDocument(projectId, docId, tenantId));
  }

  async getPhotos(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getPhotos(projectId, tenantId));
  }

  async uploadPhoto(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.uploadPhoto(projectId, tenantId, data, userId));
  }

  async updatePhoto(projectId: string, photoId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updatePhoto(projectId, photoId, tenantId, data));
  }

  async deletePhoto(projectId: string, photoId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.deletePhoto(projectId, photoId, tenantId));
  }

  async getNotes(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getNotes(projectId, tenantId));
  }

  async addNote(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.addNote(projectId, tenantId, data, userId));
  }

  async updateNote(projectId: string, noteId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updateNote(projectId, noteId, tenantId, data));
  }

  async deleteNote(projectId: string, noteId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.deleteNote(projectId, noteId, tenantId));
  }

  async getCommunications(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getCommunications(projectId, tenantId));
  }

  async logCommunication(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.logCommunication(projectId, tenantId, data, userId));
  }

  async getInspections(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getInspections(projectId, tenantId));
  }

  async scheduleInspection(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.scheduleInspection(projectId, tenantId, data, userId));
  }

  async updateInspection(projectId: string, inspId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updateInspection(projectId, inspId, tenantId, data));
  }

  async recordInspectionResult(projectId: string, inspId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.recordInspectionResult(projectId, inspId, tenantId, data));
  }

  async getChangeOrders(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getChangeOrders(projectId, tenantId));
  }

  async createChangeOrder(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.createChangeOrder(projectId, tenantId, data, userId));
  }

  async updateChangeOrder(projectId: string, coId: string, tenantId: string, data: Record<string, any>) {
    return this.guarded(() => projectsRepository.updateChangeOrder(projectId, coId, tenantId, data));
  }

  async approveChangeOrder(projectId: string, coId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.approveChangeOrder(projectId, coId, tenantId));
  }

  async getWeatherDelays(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getWeatherDelays(projectId, tenantId));
  }

  async addWeatherDelay(projectId: string, tenantId: string, data: Record<string, any>, userId?: string) {
    return this.guarded(() => projectsRepository.addWeatherDelay(projectId, tenantId, data, userId));
  }

  async getTimeline(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getTimeline(projectId, tenantId));
  }

  async getStageHistory(projectId: string, tenantId: string) {
    return this.guarded(() => projectsRepository.getStageHistory(projectId, tenantId));
  }
}

export const projectsService = new ProjectsService();
