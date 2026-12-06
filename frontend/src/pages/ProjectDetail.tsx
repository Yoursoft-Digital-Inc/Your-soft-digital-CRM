import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { getFiles, type FileResponse } from "@/features/files/services/files-service";
import { RoofingStageRail } from "@/features/projects/components/RoofingStageRail";
import {
  getProjectById,
  getProjectStages,
  updateProjectStage,
  type ProjectEntity,
  type ProjectStageOption,
} from "@/features/projects/services/projects-service";
import {
  ROOFING_TASK_SUGGESTIONS,
  buildRoofingFileBuckets,
  formatCurrency,
  formatRelativeTimeline,
  formatTimelineDate,
  getActualCost,
  getCategoryGroupLabel,
  getContractValue,
  getCrewSummary,
  getGrossProfit,
  getInsuranceIndicator,
  getNextAction,
  getPermitIndicator,
  getProfitMargin,
  getProjectClientName,
  getProjectCode,
  getProjectJobType,
  getProjectPriorityLabel,
  getProjectProgress,
  getProjectSite,
  getRoofingStage,
  getRoofingStageMeta,
  getWorkStatus,
  groupFilesByCategory,
  normalizeRoofingTaskTitle,
} from "@/features/projects/roofing-operations";
import { createTask, getTasks, type TaskEntity } from "@/features/tasks/services/tasks-service";
import { getEmployees } from "@/features/users/services/users-service";
import { useIsMobile } from "@/hooks/useIsMobile";
import "./project-detail-reference.css";

function readText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function toNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function getTaskStatusLabel(status: unknown): string {
  const text = readText(status).toUpperCase();
  if (!text) return "Open";
  if (text === "TODO") return "To Do";
  if (text === "IN_PROGRESS") return "In Progress";
  if (text === "DONE") return "Done";
  return text
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getTaskStatusTone(status: unknown): string {
  const text = readText(status).toUpperCase();
  if (text === "DONE" || text === "COMPLETED") return "green";
  if (text === "IN_PROGRESS") return "blue";
  return "grey";
}

function getTaskPriorityTone(priority: unknown): string {
  const text = readText(priority).toUpperCase();
  if (text === "HIGH" || text === "URGENT" || text === "CRITICAL") return "red";
  if (text === "MEDIUM" || text === "NORMAL") return "orange";
  return "green";
}

function getStageTagTone(stageKey: string): string {
  switch (stageKey) {
    case "inspection":
      return "blue";
    case "estimate":
      return "orange";
    case "insurance":
      return "purple";
    case "permit":
      return "green";
    case "production":
      return "purple";
    case "quality-check":
      return "orange";
    default:
      return "green";
  }
}

function getToneTag(tone: string): string {
  switch (tone) {
    case "success":
      return "green";
    case "info":
      return "blue";
    case "warning":
      return "orange";
    case "danger":
      return "red";
    default:
      return "grey";
  }
}

function getAssigneeLabel(task: Record<string, unknown>): string {
  const assignee = (task.assignee as Record<string, unknown> | undefined) || (task.assignedTo as Record<string, unknown> | undefined);
  const direct = readText((assignee?.user as Record<string, unknown> | undefined)?.firstName) || readText(assignee?.firstName);
  const last = readText((assignee?.user as Record<string, unknown> | undefined)?.lastName) || readText(assignee?.lastName);
  const fullName = [direct, last].filter(Boolean).join(" ").trim();
  return fullName || readText(assignee?.name) || "Unassigned";
}

function getMemberName(member: Record<string, unknown>): string {
  const employee = (member.employee as Record<string, unknown> | undefined) || {};
  const user = (employee.user as Record<string, unknown> | undefined) || (member.user as Record<string, unknown> | undefined) || {};
  const fullName = [readText(user.firstName), readText(user.lastName)].filter(Boolean).join(" ").trim();
  return fullName || readText(member.name) || readText(employee.department) || "Team Member";
}

function StatCard({
  label,
  value,
  supporting,
  icon,
  tone,
}: {
  label: string;
  value: string;
  supporting?: string;
  icon: string;
  tone: "blue" | "orange" | "green" | "purple" | "red";
}) {
  return (
    <div className="rp-stat-card">
      <div className="rp-card-header">
        <div className="rp-card-info">
          <span className="rp-card-title">{label}</span>
          <h2 className="rp-card-value">{value}</h2>
          {supporting ? <span className="rp-card-subtitle">{supporting}</span> : null}
        </div>
        <div className={`rp-card-icon-box ${tone}`}>
          <i className={icon} />
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#f1f0f8] py-2 last:border-b-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="max-w-[62%] break-words text-right text-xs font-semibold text-foreground">{value}</span>
    </div>
  );
}

function PanelHead({
  icon,
  title,
  description,
}: {
  icon: string;
  title: string;
  description: string;
}) {
  return (
    <div className="ci-card-head">
      <div className="ci-card-icon">
        <i className={icon} />
      </div>
      <div className="ci-card-titles">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

function getLiveProjectInvoice(project: ProjectEntity | null): Record<string, unknown> | null {
  if (!project || !Array.isArray(project.invoices) || project.invoices.length === 0) return null;
  const invoices = project.invoices as Array<Record<string, unknown>>;
  return invoices.find((invoice) => readText(invoice.status).toUpperCase() === "DRAFT") ?? invoices[0] ?? null;
}

function getInvoiceItems(invoice: Record<string, unknown> | null) {
  if (!invoice || !Array.isArray(invoice.items)) return [] as Array<Record<string, unknown>>;
  return [...(invoice.items as Array<Record<string, unknown>>)].sort(
    (left, right) => toNumber(left.sortOrder) - toNumber(right.sortOrder),
  );
}

function textHasKeyword(value: string, keywords: string[]) {
  const haystack = value.toLowerCase();
  return keywords.some((keyword) => haystack.includes(keyword));
}

function buildProjectBillingSearchText(project: ProjectEntity, invoiceItems: Array<Record<string, unknown>>) {
  const sourceRows = [
    ...(Array.isArray(project.projectMaterials) ? project.projectMaterials : []),
    ...(Array.isArray(project.projectExpenses) ? project.projectExpenses : []),
    ...(Array.isArray(project.projectLaborEntries) ? project.projectLaborEntries : []),
    ...invoiceItems,
  ];

  return sourceRows
    .map((row) =>
      [readText(row.name), readText(row.description), readText(row.vendor), readText(row.workerName)].filter(Boolean).join(" "),
    )
    .join(" ")
    .toLowerCase();
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile } = useIsMobile();

  const [project, setProject] = useState<ProjectEntity | null>(null);
  const [tasks, setTasks] = useState<TaskEntity[]>([]);
  const [files, setFiles] = useState<FileResponse[]>([]);
  const [employees, setEmployees] = useState<Record<string, unknown>[]>([]);
  const [stageOptions, setStageOptions] = useState<ProjectStageOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [updatingStage, setUpdatingStage] = useState(false);
  const [showAddTask, setShowAddTask] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [mobileSection, setMobileSection] = useState<"overview" | "tasks" | "files" | "timeline">("overview");
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    priority: "MEDIUM",
    status: "TODO",
    dueDate: "",
    assignedToId: "none",
  });
  const overviewRef = useRef<HTMLDivElement | null>(null);
  const tasksRef = useRef<HTMLDivElement | null>(null);
  const filesRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  const fetchProject = useCallback(async () => {
    if (!id) return;
    try {
      setIsLoading(true);
      const data = await getProjectById(id);
      setProject(data);
    } catch (error) {
      console.error("Error fetching project:", error);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  const fetchTasks = useCallback(async () => {
    if (!id) return;
    try {
      setLoadingTasks(true);
      const data = await getTasks({ projectId: id, limit: 100 });
      setTasks(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setLoadingTasks(false);
    }
  }, [id]);

  const fetchFiles = useCallback(async () => {
    if (!id) return;
    try {
      setLoadingFiles(true);
      const data = await getFiles({ projectId: id, limit: 100 });
      setFiles(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching files:", error);
    } finally {
      setLoadingFiles(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProject();
    fetchTasks();
    fetchFiles();
  }, [fetchFiles, fetchProject, fetchTasks]);

  useEffect(() => {
    getEmployees()
      .then((data) => setEmployees(Array.isArray(data) ? (data as Record<string, unknown>[]) : []))
      .catch(() => setEmployees([]));
  }, []);

  useEffect(() => {
    getProjectStages()
      .then((data) => setStageOptions(data.filter((stage) => stage.isUuid)))
      .catch(() => setStageOptions([]));
  }, []);

  const handleStageChange = async (stageId: string) => {
    if (!id || !stageId || stageId === readText(project?.stage?.id)) return;

    setUpdatingStage(true);
    try {
      const updated = await updateProjectStage(id, stageId, "Moved from project detail workflow");
      setProject(updated);
      await Promise.all([fetchProject(), fetchTasks()]);
      toast({
        title: "Job stage updated",
        description: "Automations for this project stage are now running.",
      });
    } catch (error) {
      console.error("Error updating project stage:", error);
      toast({
        title: "Stage update failed",
        description: "The project stage could not be changed right now.",
        variant: "destructive",
      });
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleCreateTask = async () => {
    if (!newTask.title.trim() || !id) return;

    setCreatingTask(true);
    try {
      await createTask({
        title: newTask.title.trim(),
        description: newTask.description.trim() || null,
        priority: newTask.priority,
        status: newTask.status,
        dueDate: newTask.dueDate ? new Date(newTask.dueDate).toISOString() : null,
        assignedToId: newTask.assignedToId !== "none" ? newTask.assignedToId : null,
        projectId: id,
      });

      toast({
        title: "Roofing task created",
        description: `"${newTask.title}" was added to this job.`,
      });
      setShowAddTask(false);
      setNewTask({
        title: "",
        description: "",
        priority: "MEDIUM",
        status: "TODO",
        dueDate: "",
        assignedToId: "none",
      });
      fetchTasks();
    } catch (error) {
      console.error("Error creating task:", error);
      toast({
        title: "Task creation failed",
        description: "The task could not be created right now.",
        variant: "destructive",
      });
    } finally {
      setCreatingTask(false);
    }
  };

  const projectTasks = useMemo(() => {
    if (!project) return [] as Array<Record<string, unknown>>;
    const projectTaskRows = Array.isArray(project.projectTasks) ? (project.projectTasks as Array<Record<string, unknown>>) : [];
    const crmTaskRows = tasks as Array<Record<string, unknown>>;
    const seen = new Set<string>();
    return [...projectTaskRows, ...crmTaskRows].filter((task) => {
      const taskId = readText(task.id);
      if (!taskId) return true;
      if (seen.has(taskId)) return false;
      seen.add(taskId);
      return true;
    });
  }, [project, tasks]);

  const displayTasks = useMemo(
    () =>
      projectTasks.map((task, index) => ({
        ...task,
        id: readText(task.id),
        status: readText(task.status),
        priority: readText(task.priority),
        description: readText(task.description),
        dueDate: readText(task.dueDate),
        normalizedTitle: normalizeRoofingTaskTitle(task.title, index),
        statusLabel: getTaskStatusLabel(task.status),
      })),
    [projectTasks],
  );

  const doneTasks = displayTasks.filter((task) => {
    const status = readText(task.status).toUpperCase();
    return status === "DONE" || status === "COMPLETED";
  }).length;

  const groupedFiles = useMemo(() => {
    if (!project) return [];
    const linkedFiles = files.map(({ id, name, originalName, createdAt, path }) => ({ id, name, originalName, createdAt, path }));
    return groupFilesByCategory(buildRoofingFileBuckets(project, linkedFiles));
  }, [files, project]);

  const scrollToSection = useCallback((section: "overview" | "tasks" | "files" | "timeline") => {
    setMobileSection(section);
    const refs = {
      overview: overviewRef,
      tasks: tasksRef,
      files: filesRef,
      timeline: timelineRef,
    } as const;
    refs[section].current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  if (isLoading) {
    return (
      <div className="content-area pd-page">
        <div className="space-y-4">
          <Skeleton className="h-14 w-full rounded-[16px]" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-[104px] w-full rounded-[14px]" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-[16px]" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="content-area pd-page">
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="ir-form-card w-full max-w-lg text-center">
            <div className="ir-stat-icon red mx-auto">
              <i className="fa-solid fa-circle-exclamation" />
            </div>
            <h2 className="ir-title mt-4 text-[22px]">Roofing job not found</h2>
            <p className="ir-subtitle">The project may have been deleted or the link is no longer valid.</p>
            <button type="button" className="ir-btn-ghost mt-5" onClick={() => navigate("/projects")}>
              <i className="fa-solid fa-arrow-left" />
              Back to Operations Board
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stageKey = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stageKey);
  const progress = getProjectProgress(project);
  const contractValue = getContractValue(project);
  const actualCost = getActualCost(project);
  const grossProfit = getGrossProfit(project);
  const profitMargin = getProfitMargin(project);
  const permit = getPermitIndicator(project);
  const insurance = getInsuranceIndicator(project);
  const workStatus = getWorkStatus(project);
  const dueDate = project.estimatedEndDate ?? project.dueDate ?? project.endDate ?? project.actualEndDate;
  const startDate = project.actualStartDate ?? project.estimatedStartDate ?? project.startDate;
  const members = Array.isArray(project.members)
    ? (project.members as Array<Record<string, unknown>>)
    : Array.isArray(project.teamMembers)
      ? (project.teamMembers as Array<Record<string, unknown>>)
      : [];
  const crewSummary = getCrewSummary(project);
  const hasCrewAssignment = crewSummary !== "No crew assigned";
  const materialCost = Array.isArray(project.projectMaterials)
    ? project.projectMaterials.reduce((sum, item) => sum + toNumber(item.totalCost ?? item.unitCost), 0)
    : 0;
  const laborCost = Array.isArray(project.projectLaborEntries)
    ? project.projectLaborEntries.reduce((sum, item) => sum + toNumber(item.totalCost ?? item.cost), 0)
    : 0;
  const expenseCost = Array.isArray(project.projectExpenses)
    ? project.projectExpenses.reduce((sum, item) => sum + toNumber(item.amount ?? item.totalCost), 0)
    : 0;
  const currencyCode = project.currency || "USD";
  const liveInvoice = getLiveProjectInvoice(project);
  const liveInvoiceItems = getInvoiceItems(liveInvoice);
  const liveInvoiceStatus = readText(liveInvoice?.status).toUpperCase() || "DRAFT";
  const liveInvoiceSubtotal = toNumber(liveInvoice?.subtotal);
  const liveInvoiceTaxAmount = toNumber(liveInvoice?.taxAmount);
  const liveInvoiceTotal = toNumber(liveInvoice?.total);
  const liveInvoiceAmountPaid = toNumber(liveInvoice?.amountPaid);
  const liveInvoiceAmountDue = toNumber(liveInvoice?.amountDue);
  const liveInvoiceTaxRate = toNumber(liveInvoice?.taxRate ?? project.quote?.taxRate);
  const isCompletedJob = readText(project.status).toUpperCase() === "COMPLETED" || Boolean(project.isCompleted);
  const billingSearchText = buildProjectBillingSearchText(project, liveInvoiceItems);
  const missedBillingAmount = (() => {
    const labor = Array.isArray(project.projectLaborEntries)
      ? project.projectLaborEntries
          .filter((entry) => entry.isBillable === false)
          .reduce((sum, entry) => sum + toNumber(entry.totalCost), 0)
      : 0;
    const addons = Array.isArray(project.projectExpenses)
      ? project.projectExpenses
          .filter((expense) => expense.billableToClient !== true)
          .reduce((sum, expense) => sum + toNumber(expense.amount ?? expense.totalAmount), 0)
      : 0;
    return labor + addons;
  })();
  const missedBillingRows = (() => {
    const rows: Array<{ label: string; value: number }> = [];
    const skippedLabor = Array.isArray(project.projectLaborEntries)
      ? project.projectLaborEntries
          .filter((entry) => entry.isBillable === false)
          .reduce((sum, entry) => sum + toNumber(entry.totalCost), 0)
      : 0;
    const skippedAddons = Array.isArray(project.projectExpenses)
      ? project.projectExpenses
          .filter((expense) => expense.billableToClient !== true)
          .reduce((sum, expense) => sum + toNumber(expense.amount ?? expense.totalAmount), 0)
      : 0;

    if (skippedLabor > 0) rows.push({ label: "Labor not marked billable", value: skippedLabor });
    if (skippedAddons > 0) rows.push({ label: "Add-ons not included yet", value: skippedAddons });
    return rows;
  })();
  const invoiceSuggestions = (() => {
    const suggestions: string[] = [];
    if (!textHasKeyword(billingSearchText, ["disposal", "dump", "haul"])) {
      suggestions.push("Add disposal fee?");
    }
    if (Array.isArray(project.projectInspections) && project.projectInspections.length > 0 && !textHasKeyword(billingSearchText, ["inspection"])) {
      suggestions.push("Include inspection charge?");
    }
    if (permit.label !== "Not Required" && !textHasKeyword(billingSearchText, ["permit"])) {
      suggestions.push("Bill permit fee?");
    }
    return suggestions.slice(0, 3);
  })();

  const taskSuggestionChip =
    "inline-flex items-center gap-1.5 rounded-[10px] border border-primary/20 bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-line-2 hover:text-primary";
  const softTile = "rounded-[12px] border border-border bg-card p-4 shadow-[0_1px_3px_rgba(30,20,90,0.04)]";

  return (
    <div className="content-area pd-page">
      {/* ===== HERO ===== */}
      <section className="ir-hero">
        <div className="ir-hero-copy">
          <div className="ir-hero-art" aria-hidden="true">
            <img
              src="/assets/zodo-reference/roofing-project/bluehouse-roofingp.svg"
              alt=""
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rp-tag ${getStageTagTone(stageKey)}`}>{stageMeta.label}</span>
              <span className="rp-tag blue">{getProjectJobType(project)}</span>
              <span className="rp-tag orange">Priority: {getProjectPriorityLabel(project)}</span>
              {stageKey === "production" ? (
                <span className="rp-tag green">
                  <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> Production Live
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{getProjectCode(project)}</p>
            <h1 className="ir-title">{project.name}</h1>
            <p className="ir-subtitle">
              {getProjectClientName(project)}
              {project.description ? ` • ${project.description}` : ""}
            </p>
          </div>
        </div>
        <div className="ir-hero-actions">
          <button type="button" className="ir-btn-ghost" onClick={() => navigate("/projects")}>
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            Back to Board
          </button>
          <button type="button" className="ir-btn-primary" onClick={() => navigate(`/projects/${id}/edit`)}>
            <i className="fa-solid fa-pen" aria-hidden="true" />
            Edit Job
          </button>
        </div>
      </section>

      {/* ===== KPI GRID ===== */}
      <div ref={overviewRef} className="rp-kpi-grid">
        <StatCard
          label="Contract Value"
          value={formatCurrency(contractValue, currencyCode)}
          supporting="Booked revenue for this job"
          icon="fa-solid fa-file-invoice-dollar"
          tone="purple"
        />
        <StatCard
          label="Estimated Cost"
          value={formatCurrency(toNumber(project.estimatedCost), currencyCode)}
          supporting="Expected production spend"
          icon="fa-solid fa-calculator"
          tone="blue"
        />
        <StatCard
          label="Actual Cost"
          value={formatCurrency(actualCost, currencyCode)}
          supporting="Materials, labor, and expenses"
          icon="fa-solid fa-money-bill-trend-up"
          tone="red"
        />
        <StatCard
          label="Gross Profit"
          value={formatCurrency(grossProfit, currencyCode)}
          supporting="Revenue minus actual cost"
          icon="fa-solid fa-arrow-trend-up"
          tone="green"
        />
        <StatCard
          label="Profit Margin"
          value={`${profitMargin.toFixed(1)}%`}
          supporting="Margin on contract value"
          icon="fa-solid fa-percent"
          tone="green"
        />
        <StatCard
          label="Progress"
          value={`${progress}%`}
          supporting="Job completion"
          icon="fa-solid fa-gauge-high"
          tone="orange"
        />
      </div>

      {isMobile && (
        <div className="sticky top-3 z-20 mb-4 overflow-x-auto rounded-2xl bg-card p-2 shadow-[0_2px_10px_rgba(30,30,63,0.06)]">
          <Tabs value={mobileSection} onValueChange={(value) => scrollToSection(value as "overview" | "tasks" | "files" | "timeline")}>
            <TabsList className="inline-flex w-max rounded-2xl bg-soft">
              <TabsTrigger value="overview" className="rounded-xl px-4">Overview</TabsTrigger>
              <TabsTrigger value="tasks" className="rounded-xl px-4">Tasks</TabsTrigger>
              <TabsTrigger value="files" className="rounded-xl px-4">Files</TabsTrigger>
              <TabsTrigger value="timeline" className="rounded-xl px-4">Timeline</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      )}

      <div className="ir-workspace">
        {/* ===== MAIN COLUMN ===== */}
        <div className="ir-form-col">
          {/* Financial breakdown */}
          <article className="ir-form-card">
            <PanelHead
              icon="fa-solid fa-chart-pie"
              title="Financial Visibility"
              description="Contract value, actual spend, and profitability while the job moves through the board."
            />
            <dl className="ir-summary-list mt-4">
              <div>
                <dt>Material Cost</dt>
                <dd>{formatCurrency(materialCost, currencyCode)}</dd>
              </div>
              <div>
                <dt>Labor Cost</dt>
                <dd>{formatCurrency(laborCost, currencyCode)}</dd>
              </div>
              <div>
                <dt>Other Expenses</dt>
                <dd>{formatCurrency(expenseCost, currencyCode)}</dd>
              </div>
              <div>
                <dt>Estimated Cost</dt>
                <dd>{formatCurrency(toNumber(project.estimatedCost), currencyCode)}</dd>
              </div>
              <div>
                <dt>Gross Profit</dt>
                <dd>{formatCurrency(grossProfit, currencyCode)}</dd>
              </div>
              <div>
                <dt>Profit Margin</dt>
                <dd>{profitMargin.toFixed(1)}%</dd>
              </div>
            </dl>
          </article>

          {/* Invoice preview */}
          <article className="ir-form-card">
            <div className="ci-card-head">
              <div className="ci-card-icon">
                <i className="fa-solid fa-file-invoice" />
              </div>
              <div className="ci-card-titles">
                <h2>Invoice Preview</h2>
                <p>This job continuously builds the invoice draft so billing is ready when the roof is done.</p>
              </div>
              {liveInvoice ? (
                <div className="ci-due-card">
                  <div className="ci-due-text">
                    <span className="ci-due-label">Draft total</span>
                    <span className="ci-due-value">{formatCurrency(liveInvoiceTotal, currencyCode)}</span>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-5 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
              <div className="space-y-4">
                <div className={softTile}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Draft Status</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rp-tag blue">{liveInvoice ? liveInvoiceStatus.replace(/_/g, " ") : "Draft pending"}</span>
                    <span className="rp-tag green">{isCompletedJob ? "Ready for review" : "Auto-sync active"}</span>
                  </div>

                  <div className="mt-3">
                    {isCompletedJob && liveInvoice ? (
                      <button
                        type="button"
                        className="ci-primary-btn"
                        onClick={() =>
                          navigate(
                            `/invoice/create?projectId=${encodeURIComponent(project.id)}&invoiceId=${encodeURIComponent(readText(liveInvoice.id))}&mode=review`,
                          )
                        }
                      >
                        <i className="fa-solid fa-file-lines" aria-hidden="true" />
                        Review &amp; Send Invoice
                      </button>
                    ) : (
                      <button type="button" className="ci-ghost-btn" onClick={() => navigate(`/projects/${id}/edit`)}>
                        <i className="fa-solid fa-pen" aria-hidden="true" />
                        Update Job Costs
                      </button>
                    )}
                  </div>

                  <div className="mt-4">
                    <DetailRow label="Client" value={getProjectClientName(project)} />
                    <DetailRow label="Job Site" value={getProjectSite(project)} />
                    <DetailRow label="Linked Quote" value={readText(project.quote?.quoteNumber) || "No estimate linked"} />
                    <DetailRow label="Sync Mode" value={isCompletedJob ? "Locked on completion" : "Live with every job update"} />
                  </div>
                </div>

                {missedBillingAmount > 0 ? (
                  <div className="rounded-[14px] border border-[#fde9c8] bg-warning-soft p-4">
                    <div className="flex items-start gap-3">
                      <div className="ir-stat-icon orange">
                        <i className="fa-solid fa-circle-exclamation" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground">
                          You forgot to bill {formatCurrency(missedBillingAmount, currencyCode)}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Some labor or add-ons are still outside the live invoice draft.
                        </p>
                        <div className="mt-3 space-y-2">
                          {missedBillingRows.map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between rounded-[10px] border border-[#f3ead9] bg-card px-3 py-2 text-xs"
                            >
                              <span className="text-muted-foreground">{row.label}</span>
                              <span className="font-semibold text-foreground">{formatCurrency(row.value, currencyCode)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ir-status-card">
                    <div className="ir-status-icon">
                      <i className="fa-solid fa-circle-check" />
                    </div>
                    <div>
                      <h3>Billing coverage looks clean</h3>
                      <p>Materials, billable labor, and selected add-ons are flowing into the invoice draft automatically.</p>
                    </div>
                  </div>
                )}

                {invoiceSuggestions.length > 0 ? (
                  <div className={softTile}>
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Smart Suggestions</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {invoiceSuggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          className={taskSuggestionChip}
                          onClick={() => navigate(`/projects/${id}/edit`)}
                        >
                          <i className="fa-solid fa-wand-magic-sparkles text-primary" aria-hidden="true" />
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div>
                {!liveInvoice ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-[14px] border border-dashed border-primary/20 bg-primary-soft px-6 py-12 text-center">
                    <i className="fa-regular fa-file-lines text-3xl text-muted-foreground" aria-hidden="true" />
                    <h3 className="mt-4 text-base font-bold text-foreground">Invoice draft is being prepared</h3>
                    <p className="mt-2 max-w-sm text-xs text-muted-foreground">
                      Link this job to a client estimate and the invoice preview will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="ci-preview">
                    <div className="ci-preview-top">
                      <div className="ci-preview-brand">
                        <i className="fa-solid fa-house-chimney text-xl text-primary" aria-hidden="true" />
                        <div>
                          <strong>{readText(liveInvoice.invoiceNumber) || "Draft invoice"}</strong>
                          <span>{isCompletedJob ? "Final values locked" : "Live draft"}</span>
                        </div>
                      </div>
                      <div className="ci-preview-meta">
                        <h3>INVOICE</h3>
                        <p>{formatCurrency(liveInvoiceTotal, currencyCode)}</p>
                      </div>
                    </div>

                    <div className="ci-preview-cols">
                      <div className="ci-preview-col">
                        <h4>Billed To</h4>
                        <p>
                          {getProjectClientName(project)}
                          <span>{getProjectSite(project)}</span>
                        </p>
                      </div>
                      <div className="ci-preview-col">
                        <h4>Sync</h4>
                        <p>
                          {isCompletedJob ? "Locked on completion" : "Live with every update"}
                          <span>{liveInvoiceStatus.replace(/_/g, " ")}</span>
                        </p>
                      </div>
                    </div>

                    <table className="ci-preview-table">
                      <thead>
                        <tr>
                          <th>Line Item</th>
                          <th style={{ textAlign: "right" }}>Qty</th>
                          <th style={{ textAlign: "right" }}>Rate</th>
                          <th style={{ textAlign: "right" }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {liveInvoiceItems.map((item, index) => (
                          <tr key={`${readText(item.description)}-${index}`}>
                            <td>{readText(item.description) || "Line item"}</td>
                            <td style={{ textAlign: "right" }}>{toNumber(item.quantity).toFixed(2)}</td>
                            <td style={{ textAlign: "right" }}>{formatCurrency(toNumber(item.unitPrice), currencyCode)}</td>
                            <td style={{ textAlign: "right" }}>{formatCurrency(toNumber(item.amount), currencyCode)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="ci-preview-totals">
                      <div>
                        <span>Subtotal</span>
                        <strong>{formatCurrency(liveInvoiceSubtotal, currencyCode)}</strong>
                      </div>
                      <div>
                        <span>{liveInvoiceTaxRate > 0 ? `Taxes (${liveInvoiceTaxRate.toFixed(1)}%)` : "Taxes"}</span>
                        <strong>{formatCurrency(liveInvoiceTaxAmount, currencyCode)}</strong>
                      </div>
                      <div>
                        <span>Paid</span>
                        <strong>{formatCurrency(liveInvoiceAmountPaid, currencyCode)}</strong>
                      </div>
                      <div className="ci-preview-grand">
                        <span>Amount Due</span>
                        <strong>{formatCurrency(liveInvoiceAmountDue || liveInvoiceTotal, currencyCode)}</strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </article>

          {/* Production */}
          <article className="ir-form-card">
            <PanelHead
              icon="fa-solid fa-helmet-safety"
              title="Production"
              description="Crew readiness, permit and insurance checkpoints, and field execution details for this roofing job."
            />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className={softTile}>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Crew Assigned</p>
                <p className="mt-2 text-base font-bold text-foreground">{crewSummary}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {hasCrewAssignment ? "Crew assignment captured for this job" : "Assign a crew when production is ready"}
                </p>
              </div>

              <div className={softTile}>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Work Status</p>
                <p className="mt-2 text-base font-bold text-foreground">{workStatus}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stageKey === "production" ? "This job is currently in field operations." : "Move the job to Production when crews are scheduled."}
                </p>
              </div>

              <div className={softTile}>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Permit</p>
                <div className="mt-2">
                  <span className={`rp-tag ${getToneTag(permit.tone)}`}>{permit.label}</span>
                </div>
                <div className="mt-3">
                  <DetailRow label="Permit Number" value={readText(project.permitNumber) || "Not captured"} />
                  <DetailRow label="Submitted" value={formatTimelineDate(project.permitPulledDate)} />
                  <DetailRow label="Approved" value={formatTimelineDate(project.permitApprovedDate)} />
                </div>
              </div>

              <div className={softTile}>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Insurance</p>
                <div className="mt-2">
                  <span className={`rp-tag ${getToneTag(insurance.tone)}`}>{insurance.label}</span>
                </div>
                <div className="mt-3">
                  <DetailRow label="Carrier" value={readText(project.insuranceCompany) || "Not needed"} />
                  <DetailRow label="Claim #" value={readText(project.claimNumber) || "Not captured"} />
                  <DetailRow label="Policy #" value={readText(project.policyNumber) || "Not captured"} />
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <div className={softTile}>
                <h3 className="text-sm font-bold text-foreground">Field Snapshot</h3>
                <div className="mt-3">
                  <DetailRow label="Start Date" value={formatTimelineDate(startDate)} />
                  <DetailRow label="Target Finish" value={formatTimelineDate(dueDate)} />
                  <DetailRow label="Job Site" value={getProjectSite(project)} />
                  <DetailRow label="Roof Type" value={readText(project.roofType) || "Not captured"} />
                  <DetailRow label="Manufacturer" value={readText(project.shingleManufacturer) || "Not captured"} />
                  <DetailRow label="Color" value={readText(project.shingleColor) || "Not captured"} />
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <div className="rounded-[14px] border border-border bg-primary-soft p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-primary">Overview</p>
                  <p className="mt-2 text-xs leading-relaxed text-foreground">
                    {stageMeta.description}. Current next step:{" "}
                    <span className="font-bold text-foreground">{getNextAction(project)}</span>.
                  </p>
                </div>

                {members.length > 0 ? (
                  <div className={softTile}>
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Assigned Team</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {members.slice(0, 8).map((member) => (
                        <span key={readText(member.id) || getMemberName(member)} className="rp-tag purple">
                          {getMemberName(member)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </article>

          {/* Tasks */}
          <article ref={tasksRef} className="ir-form-card">
            <div className="ci-card-head">
              <div className="ci-card-icon">
                <i className="fa-regular fa-square-check" />
              </div>
              <div className="ci-card-titles">
                <h2>Tasks</h2>
                <p>Roofing-specific work items for inspection, permit coordination, installation, and closeout.</p>
              </div>
              <div className="ml-auto">
                <button type="button" className="ci-primary-btn" onClick={() => setShowAddTask(true)}>
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  Add Roofing Task
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {ROOFING_TASK_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setNewTask((current) => ({ ...current, title: suggestion }))}
                  className={taskSuggestionChip}
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="ir-stat-card">
                <div className="ir-stat-icon orange">
                  <i className="fa-regular fa-clock" />
                </div>
                <div>
                  <strong>{displayTasks.length - doneTasks}</strong>
                  <span>Open Tasks</span>
                </div>
              </div>
              <div className="ir-stat-card">
                <div className="ir-stat-icon green">
                  <i className="fa-solid fa-circle-check" />
                </div>
                <div>
                  <strong>{doneTasks}</strong>
                  <span>Completed</span>
                </div>
              </div>
              <div className="ir-stat-card">
                <div className="ir-stat-icon purple">
                  <i className="fa-solid fa-gauge-high" />
                </div>
                <div>
                  <strong>{displayTasks.length ? Math.round((doneTasks / displayTasks.length) * 100) : 0}%</strong>
                  <span>Completion</span>
                </div>
              </div>
            </div>

            <div className="mt-4">
              {loadingTasks ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <i className="fa-solid fa-circle-notch fa-spin mr-2 text-primary" aria-hidden="true" />
                  Loading roofing tasks...
                </div>
              ) : displayTasks.length === 0 ? (
                <div className="flex flex-col items-center rounded-[14px] border border-dashed border-primary/20 bg-primary-soft px-6 py-12 text-center">
                  <i className="fa-regular fa-square-check text-3xl text-muted-foreground" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-bold text-foreground">No tasks on this job yet</h3>
                  <p className="mt-2 max-w-md text-xs text-muted-foreground">
                    Start with inspection, permit submission, or material ordering so the crew has a clear next step.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayTasks.map((task, index) => (
                    <div
                      key={readText(task.id) || `${task.normalizedTitle}-${index}`}
                      className="rounded-[14px] border border-border bg-card p-4 shadow-[0_2px_8px_rgba(30,30,63,0.03)] transition-shadow hover:border-primary/20 hover:shadow-[0_8px_18px_rgba(108,92,231,0.08)]"
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rp-tag ${getTaskStatusTone(task.status)}`}>{task.statusLabel}</span>
                            <span className={`rp-tag ${getTaskPriorityTone(task.priority)}`}>{readText(task.priority) || "Medium"}</span>
                          </div>
                          <h3 className="mt-2 text-sm font-bold text-foreground">{task.normalizedTitle}</h3>
                          {readText(task.description) ? (
                            <p className="mt-1 text-xs text-muted-foreground">{readText(task.description)}</p>
                          ) : null}
                        </div>

                        <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[360px]">
                          <div className="rounded-[10px] bg-soft px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Due</p>
                            <p className="mt-1 text-xs font-semibold text-foreground">{formatTimelineDate(readText(task.dueDate))}</p>
                          </div>
                          <div className="rounded-[10px] bg-soft px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Assignee</p>
                            <p className="mt-1 truncate text-xs font-semibold text-foreground">{getAssigneeLabel(task)}</p>
                          </div>
                          <div className="rounded-[10px] bg-soft px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Relative</p>
                            <p className="mt-1 text-xs font-semibold text-foreground">{formatRelativeTimeline(readText(task.dueDate))}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>

          {/* Files */}
          <article ref={filesRef} className="ir-form-card">
            <div className="ci-card-head">
              <div className="ci-card-icon">
                <i className="fa-regular fa-folder-open" />
              </div>
              <div className="ci-card-titles">
                <h2>Files</h2>
                <p>Documents are grouped the way a roofing team expects: inspection, contract, permit, insurance, and operations.</p>
              </div>
              <div className="ml-auto">
                <button
                  type="button"
                  className="ci-ghost-btn"
                  onClick={() => navigate(`/filemanager?projectId=${encodeURIComponent(id || "")}`)}
                >
                  <i className="fa-solid fa-upload" aria-hidden="true" />
                  Manage Files
                </button>
              </div>
            </div>

            <div className="mt-4">
              {loadingFiles ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <i className="fa-solid fa-circle-notch fa-spin mr-2 text-primary" aria-hidden="true" />
                  Loading job files...
                </div>
              ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                  {groupedFiles.map((group) => (
                    <div key={group.key} className="rounded-[14px] border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-foreground">{getCategoryGroupLabel(group.key)}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {group.items.length} file{group.items.length === 1 ? "" : "s"}
                          </p>
                        </div>
                        <span className="rp-tag purple">{group.label}</span>
                      </div>

                      <div className="mt-3 space-y-3">
                        {group.items.length === 0 ? (
                          <div className="rounded-[10px] border border-dashed border-primary/20 bg-primary-soft px-3 py-4 text-center text-xs text-muted-foreground">
                            No {group.label.toLowerCase()} files yet
                          </div>
                        ) : (
                          group.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start justify-between gap-3 rounded-[10px] border border-[#f1f0f8] bg-primary-soft p-3"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <div className="flex h-9 w-9 flex-none items-center justify-center rounded-[8px] bg-card text-primary shadow-[0_1px_3px_rgba(30,20,90,0.06)]">
                                  <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-foreground">{item.title}</p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {item.sourceLabel} • {item.dateLabel}
                                  </p>
                                </div>
                              </div>

                              {item.href ? (
                                <a
                                  href={item.href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-[8px] border border-primary/20 bg-card p-2 text-primary transition-colors hover:border-line-2"
                                >
                                  <i className="fa-solid fa-download" aria-hidden="true" />
                                </a>
                              ) : null}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>

          {/* Timeline */}
          <article ref={timelineRef} className="ir-form-card">
            <PanelHead
              icon="fa-solid fa-clock-rotate-left"
              title="Activity Timeline"
              description="A running history of updates, task changes, and activity around this roofing job."
            />
            <div className="mt-4">
              <ActivityTimeline entityType="Project" entityId={id!} />
            </div>
          </article>
        </div>

        {/* ===== ASIDE ===== */}
        <aside className="ir-aside">
          <article className="ir-summary-card">
            <h3>Job Summary</h3>
            <dl className="ir-summary-list">
              <div>
                <dt>Job Code</dt>
                <dd>{getProjectCode(project)}</dd>
              </div>
              <div>
                <dt>Stage</dt>
                <dd>{stageMeta.label}</dd>
              </div>
              <div>
                <dt>Job Type</dt>
                <dd>{getProjectJobType(project)}</dd>
              </div>
              <div>
                <dt>Client</dt>
                <dd>{getProjectClientName(project)}</dd>
              </div>
              <div>
                <dt>Job Site</dt>
                <dd>{getProjectSite(project)}</dd>
              </div>
              <div>
                <dt>Start</dt>
                <dd>{formatTimelineDate(startDate)}</dd>
              </div>
              <div>
                <dt>Target Finish</dt>
                <dd>{formatTimelineDate(dueDate)}</dd>
              </div>
              <div>
                <dt>Crew</dt>
                <dd>{crewSummary}</dd>
              </div>
              <div>
                <dt>Next Action</dt>
                <dd>{getNextAction(project)}</dd>
              </div>
              <div>
                <dt>Work Status</dt>
                <dd>{workStatus}</dd>
              </div>
            </dl>

            <div className="ir-progress-row mt-4">{progress}% Complete</div>
            <div className="ir-progress-track">
              <span style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">{formatRelativeTimeline(dueDate)}</p>
          </article>

          {stageOptions.length > 0 ? (
            <article className="ir-summary-card">
              <h3>Automated Stage</h3>
              <div className="ci-field">
                <label htmlFor="project-stage">Pipeline stage</label>
                <select
                  id="project-stage"
                  className="ci-select"
                  value={readText(project.stage?.id)}
                  onChange={(event) => handleStageChange(event.target.value)}
                  disabled={updatingStage}
                >
                  {stageOptions.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.name}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {updatingStage
                  ? "Running stage workflow..."
                  : "Changing this stage triggers project tasks, billing, and follow-up automation."}
              </p>
            </article>
          ) : null}

          <article className="ir-summary-card">
            <h3>Stage Progress</h3>
            <RoofingStageRail currentStage={stageKey} />
          </article>

          <article className="ir-status-card">
            <div className="ir-status-icon">
              <i className={isCompletedJob ? "fa-solid fa-circle-check" : "fa-solid fa-helmet-safety"} />
            </div>
            <div>
              <h3>{isCompletedJob ? "Job completed" : stageMeta.label}</h3>
              <p>{stageMeta.description}</p>
            </div>
          </article>

          <article className="ir-summary-card">
            <h3>Quick Actions</h3>
            <div className="ir-quick-actions">
              <button type="button" className="ir-quick purple" onClick={() => navigate(`/projects/${id}/edit`)}>
                <i className="fa-solid fa-pen" aria-hidden="true" /> Update Job Costs
              </button>
              <button type="button" className="ir-quick orange" onClick={() => setShowAddTask(true)}>
                <i className="fa-solid fa-plus" aria-hidden="true" /> Add Roofing Task
              </button>
              <button
                type="button"
                className="ir-quick blue"
                onClick={() => navigate(`/filemanager?projectId=${encodeURIComponent(id || "")}`)}
              >
                <i className="fa-solid fa-upload" aria-hidden="true" /> Manage Files
              </button>
              <button type="button" className="ir-quick green" onClick={() => navigate("/projects")}>
                <i className="fa-solid fa-briefcase" aria-hidden="true" /> Operations Board
              </button>
            </div>
          </article>
        </aside>
      </div>

      {isMobile ? (
        <div className="fixed inset-x-4 bottom-4 z-40 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-white/95 p-2 shadow-2xl backdrop-blur">
          <button type="button" className="ir-btn-ghost justify-center" onClick={() => navigate(`/projects/${id}/edit`)}>
            <i className="fa-solid fa-pen" aria-hidden="true" />
            Update
          </button>
          <button type="button" className="ir-btn-ghost justify-center" onClick={() => setShowAddTask(true)}>
            <i className="fa-solid fa-plus" aria-hidden="true" />
            Task
          </button>
          <button
            type="button"
            className="ir-btn-primary justify-center"
            onClick={() => navigate(`/filemanager?projectId=${encodeURIComponent(id || "")}`)}
          >
            <i className="fa-solid fa-download" aria-hidden="true" />
            File
          </button>
        </div>
      ) : null}

      <Dialog open={showAddTask} onOpenChange={setShowAddTask}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Add Roofing Task</DialogTitle>
            <DialogDescription>
              Use roofing-friendly task names so the field team knows exactly what comes next on this job.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex flex-wrap gap-2">
              {ROOFING_TASK_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setNewTask((current) => ({ ...current, title: suggestion }))}
                  className={taskSuggestionChip}
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <div className="ci-field">
              <label htmlFor="task-title">Task Name</label>
              <input
                id="task-title"
                className="ci-input"
                style={{ paddingLeft: 14 }}
                placeholder="Inspection"
                value={newTask.title}
                onChange={(event) => setNewTask((current) => ({ ...current, title: event.target.value }))}
              />
            </div>

            <div className="ci-field">
              <label htmlFor="task-description">Description</label>
              <textarea
                id="task-description"
                className="ci-textarea"
                style={{ paddingLeft: 14 }}
                placeholder="Add notes for the crew, permit runner, or office team..."
                value={newTask.description}
                onChange={(event) => setNewTask((current) => ({ ...current, description: event.target.value }))}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="ci-field">
                <label htmlFor="task-priority">Priority</label>
                <select
                  id="task-priority"
                  className="ci-select"
                  value={newTask.priority}
                  onChange={(event) => setNewTask((current) => ({ ...current, priority: event.target.value }))}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>

              <div className="ci-field">
                <label htmlFor="task-status">Status</label>
                <select
                  id="task-status"
                  className="ci-select"
                  value={newTask.status}
                  onChange={(event) => setNewTask((current) => ({ ...current, status: event.target.value }))}
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="ci-field">
                <label htmlFor="task-due-date">Due Date</label>
                <input
                  id="task-due-date"
                  type="date"
                  className="ci-input"
                  style={{ paddingLeft: 14 }}
                  value={newTask.dueDate}
                  onChange={(event) => setNewTask((current) => ({ ...current, dueDate: event.target.value }))}
                />
              </div>

              <div className="ci-field">
                <label htmlFor="task-assignee">Assign To</label>
                <select
                  id="task-assignee"
                  className="ci-select"
                  value={newTask.assignedToId}
                  onChange={(event) => setNewTask((current) => ({ ...current, assignedToId: event.target.value }))}
                >
                  <option value="none">Unassigned</option>
                  {employees.map((employee) => {
                    const user = (employee.user as Record<string, unknown> | undefined) || {};
                    const employeeId = readText(user.id) || readText(employee.id);
                    const employeeName = [readText(user.firstName), readText(user.lastName)]
                      .filter(Boolean)
                      .join(" ")
                      .trim();

                    if (!employeeId || !employeeName) return null;

                    return (
                      <option key={employeeId} value={employeeId}>
                        {employeeName}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <button type="button" className="ci-ghost-btn" onClick={() => setShowAddTask(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="ci-primary-btn"
              onClick={handleCreateTask}
              disabled={creatingTask || !newTask.title.trim()}
            >
              {creatingTask ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                  Creating...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  Create Task
                </>
              )}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
