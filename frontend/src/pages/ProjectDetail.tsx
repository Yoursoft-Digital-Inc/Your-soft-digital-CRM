// Roofing job detail (/projects/:id) on the Planora template: the template
// page head with Back/Edit actions, a header card with the house artwork as
// the property image, a stat strip and template cards for finance, invoice,
// production, tasks, files and activity. Data loading, stage automation and
// the task dialog are unchanged.
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import Icon from "@/components/planora/tpl/Icon";
import { Card, CardHead, PageHead, Progress as TProgress, Segmented } from "@/components/planora/tpl/ui";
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
import { TplLoading, TplPage } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import "./projects-planora.css";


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

/* Template chip tones (`.chip <tone>`). */
function getTaskStatusTone(status: unknown): string {
  const text = readText(status).toUpperCase();
  if (text === "DONE" || text === "COMPLETED") return "green";
  if (text === "IN_PROGRESS") return "blue";
  return "muted";
}

function getTaskPriorityTone(priority: unknown): string {
  const text = readText(priority).toUpperCase();
  if (text === "HIGH" || text === "URGENT" || text === "CRITICAL") return "red";
  if (text === "MEDIUM" || text === "NORMAL") return "amber";
  return "green";
}

const STAGE_TONE: Record<string, string> = {
  inspection: "blue",
  estimate: "teal",
  insurance: "pink",
  permit: "amber",
  production: "accent",
  "quality-check": "pink",
  completed: "green",
  invoiced: "blue",
};

const STAGE_COLOR: Record<string, string> = {
  inspection: "var(--blue)",
  estimate: "var(--teal)",
  insurance: "var(--pink)",
  permit: "var(--amber)",
  production: "var(--accent)",
  "quality-check": "var(--pink)",
  completed: "var(--green)",
  invoiced: "var(--blue)",
};

function getToneTag(tone: string): string {
  switch (tone) {
    case "success":
      return "green";
    case "info":
      return "blue";
    case "warning":
      return "amber";
    case "danger":
      return "red";
    default:
      return "muted";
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

const TONE_COLOR: Record<string, string> = {
  blue: "var(--blue)",
  orange: "var(--amber)",
  green: "var(--green)",
  purple: "var(--accent)",
  red: "var(--red)",
};

/** Template stat tile (icon, label, value, note). */
const liveInvoiceStatusIsPaid = (invoice: unknown) =>
  readText((invoice as { status?: unknown } | null | undefined)?.status).toUpperCase() === "PAID";

function StatCard({
  label,
  value,
  supporting,
  icon,
  tone,
  d = 0,
}: {
  label: string;
  value: string;
  supporting?: string;
  icon: string;
  tone: "blue" | "orange" | "green" | "purple" | "red";
  d?: number;
}) {
  return (
    <Card className="jd-stat" d={d} style={{ "--kc": TONE_COLOR[tone] }}>
      <span className="jd-stat-ic rv" style={{ "--i": 0 } as CSSProperties}>
        <Icon name={icon} size={18} stroke={2} />
      </span>
      <span className="rv" style={{ "--i": 1 } as CSSProperties}>
        <small>{label}</small>
        <strong title={value}>{value}</strong>
        {supporting ? <em>{supporting}</em> : null}
      </span>
    </Card>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Template card with a `.card-head`. */
function PanelCard({
  title,
  description,
  actions,
  children,
  d = 0,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  d?: number;
}) {
  return (
    <Card d={d}>
      <CardHead title={title} sub={description}>
        {actions}
      </CardHead>
      {children}
    </Card>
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
      <TplPage root="jd-page" testId="project-detail-page">
        <PageHead title="Roofing Job" eyebrow="Jobs" sub="Loading the job record…" />
        <Card d={80}>
          <TplLoading rows={4} />
        </Card>
      </TplPage>
    );
  }

  if (!project) {
    return (
      <TplPage root="jd-page" testId="project-detail-page">
        <PageHead title="Roofing job not found" eyebrow="Jobs" />
        <Card d={80}>
          <div className="empty">
            <span className="empty-ic" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
              <Icon name="info" size={22} />
            </span>
            <strong>Roofing job not found</strong>
            <p>The project may have been deleted or the link is no longer valid.</p>
            <button type="button" className="btn outline" onClick={() => navigate("/projects")}>
              <Icon name="arrowLeft" size={16} /> Back to Operations Board
            </button>
          </div>
        </Card>
      </TplPage>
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
  // A paid invoice has nothing due: never fall back to the total when amountDue is 0.
  const liveInvoiceAmountDue = liveInvoiceStatusIsPaid(liveInvoice)
    ? 0
    : liveInvoice?.amountDue != null
      ? toNumber(liveInvoice.amountDue)
      : Math.max(0, toNumber(liveInvoice?.total) - toNumber(liveInvoice?.amountPaid));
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

  const stageColor = STAGE_COLOR[stageKey] ?? "var(--accent)";
  const completionPct = displayTasks.length ? Math.round((doneTasks / displayTasks.length) * 100) : 0;
  const goToFiles = () => navigate(`/filemanager?projectId=${encodeURIComponent(id || "")}`);

  return (
    <TplPage root={isMobile ? "jd-page has-bar" : "jd-page"} testId="project-detail-page">
      <PageHead
        title={project.name || "Roofing Job"}
        eyebrow={`Jobs · ${getProjectCode(project)}`}
        sub={`${getProjectClientName(project)}${project.description ? ` • ${project.description}` : ""}`}
      >
        <button type="button" className="btn outline" onClick={() => navigate("/projects")}>
          <Icon name="arrowLeft" size={17} /> Back to Board
        </button>
        <button type="button" className="btn accent" onClick={() => navigate(`/projects/${id}/edit`)}>
          <Icon name="pencil" size={17} /> Edit Job
        </button>
      </PageHead>

      {/* ===== HEADER CARD: property image + job facts ===== */}
      <Card className="jd-hero" d={60}>
        <div className="jd-hero-art rv" style={{ "--i": 0 } as CSSProperties}>
          <img src={houseFor(0)} alt={`${project.name} property`} />
          <span className={`chip sm ${STAGE_TONE[stageKey] ?? "muted"}`}>
            <span className="chip-dot" />
            {stageMeta.label}
          </span>
        </div>
        <div className="jd-hero-body">
          <div className="jd-tags rv" style={{ "--i": 1 } as CSSProperties}>
            <span className="chip sm blue">{getProjectJobType(project)}</span>
            <span className="chip sm amber">Priority: {getProjectPriorityLabel(project)}</span>
            <span className="chip sm muted">{workStatus}</span>
            {stageKey === "production" ? (
              <span className="chip sm green">
                <Icon name="sparkle" size={13} /> Production Live
              </span>
            ) : null}
          </div>
          <dl className="jd-facts rv" style={{ "--i": 2 } as CSSProperties}>
            <div>
              <dt><Icon name="building" size={13} /> Client</dt>
              <dd title={getProjectClientName(project)}>{getProjectClientName(project)}</dd>
            </div>
            <div>
              <dt><Icon name="pin" size={13} /> Job Site</dt>
              <dd title={getProjectSite(project)}>{getProjectSite(project)}</dd>
            </div>
            <div>
              <dt><Icon name="calendar" size={13} /> Target Finish</dt>
              <dd title={formatRelativeTimeline(dueDate)}>{formatTimelineDate(dueDate)}</dd>
            </div>
            <div>
              <dt><Icon name="users" size={13} /> Crew</dt>
              <dd title={crewSummary}>{crewSummary}</dd>
            </div>
          </dl>
          <div className="jd-progress rv" style={{ "--i": 3 } as CSSProperties}>
            <TProgress value={Math.min(Math.max(progress, 0), 100)} color={progress >= 100 ? "var(--green)" : stageColor} />
            <b>{progress}% complete</b>
          </div>
          <p className="jd-muted rv" style={{ "--i": 4, margin: 0 } as CSSProperties}>
            Next: <b>{getNextAction(project)}</b> · {formatRelativeTimeline(dueDate)}
          </p>
        </div>
      </Card>

      {/* ===== STAT STRIP ===== */}
      <div ref={overviewRef} className="jd-stats">
        <StatCard
          label="Contract Value"
          value={formatCurrency(contractValue, currencyCode)}
          supporting="Booked revenue for this job"
          icon="receipt"
          tone="purple"
          d={120}
        />
        <StatCard
          label="Estimated Cost"
          value={formatCurrency(toNumber(project.estimatedCost), currencyCode)}
          supporting="Expected production spend"
          icon="layers"
          tone="blue"
          d={170}
        />
        <StatCard
          label="Actual Cost"
          value={formatCurrency(actualCost, currencyCode)}
          supporting="Materials, labor, and expenses"
          icon="dollar"
          tone="red"
          d={220}
        />
        <StatCard
          label="Gross Profit"
          value={formatCurrency(grossProfit, currencyCode)}
          supporting="Revenue minus actual cost"
          icon="trend"
          tone="green"
          d={270}
        />
        <StatCard
          label="Profit Margin"
          value={`${profitMargin.toFixed(1)}%`}
          supporting="Margin on contract value"
          icon="percent"
          tone="green"
          d={320}
        />
        <StatCard
          label="Progress"
          value={`${progress}%`}
          supporting="Job completion"
          icon="chart"
          tone="orange"
          d={370}
        />
      </div>

      {isMobile ? (
        <div className="jd-mobile-tabs">
          <Segmented
            size="sm"
            label="Job sections"
            value={mobileSection}
            onChange={(value: "overview" | "tasks" | "files" | "timeline") => scrollToSection(value)}
            items={[
              { value: "overview", label: "Overview" },
              { value: "tasks", label: "Tasks" },
              { value: "files", label: "Files" },
              { value: "timeline", label: "Timeline" },
            ]}
          />
        </div>
      ) : null}

      <div className="jd-split">
        {/* ===== MAIN COLUMN ===== */}
        <div className="jd-col">
          <PanelCard
            d={300}
            title="Financial Visibility"
            description="Contract value, actual spend, and profitability while the job moves through the board."
          >
            <dl className="jd-kv cols">
              <DetailRow label="Material Cost" value={formatCurrency(materialCost, currencyCode)} />
              <DetailRow label="Labor Cost" value={formatCurrency(laborCost, currencyCode)} />
              <DetailRow label="Other Expenses" value={formatCurrency(expenseCost, currencyCode)} />
              <DetailRow label="Estimated Cost" value={formatCurrency(toNumber(project.estimatedCost), currencyCode)} />
              <DetailRow label="Gross Profit" value={formatCurrency(grossProfit, currencyCode)} />
              <DetailRow label="Profit Margin" value={`${profitMargin.toFixed(1)}%`} />
            </dl>
          </PanelCard>

          <PanelCard
            d={360}
            title="Invoice Preview"
            description="This job continuously builds the invoice draft so billing is ready when the roof is done."
            actions={liveInvoice ? <span className="chip accent">Draft total {formatCurrency(liveInvoiceTotal, currencyCode)}</span> : null}
          >
            <div className="jd-invoice">
              <div>
                <div className="jd-tile">
                  <small>Draft Status</small>
                  <div className="jd-chips">
                    <span className="chip sm blue">{liveInvoice ? liveInvoiceStatus.replace(/_/g, " ") : "Draft pending"}</span>
                    <span className="chip sm green">{isCompletedJob ? "Ready for review" : "Auto-sync active"}</span>
                  </div>
                  <div>
                    {isCompletedJob && liveInvoice ? (
                      <button
                        type="button"
                        className="btn sm accent"
                        onClick={() =>
                          navigate(
                            `/invoice/create?projectId=${encodeURIComponent(project.id)}&invoiceId=${encodeURIComponent(readText(liveInvoice.id))}&mode=review`,
                          )
                        }
                      >
                        <Icon name="file" size={15} />
                        Review &amp; Send Invoice
                      </button>
                    ) : (
                      <button type="button" className="btn sm outline" onClick={() => navigate(`/projects/${id}/edit`)}>
                        <Icon name="pencil" size={15} />
                        Update Job Costs
                      </button>
                    )}
                  </div>
                  <dl className="jd-kv">
                    <DetailRow label="Client" value={getProjectClientName(project)} />
                    <DetailRow label="Job Site" value={getProjectSite(project)} />
                    <DetailRow label="Linked Quote" value={readText(project.quote?.quoteNumber) || "No estimate linked"} />
                    <DetailRow label="Sync Mode" value={isCompletedJob ? "Locked on completion" : "Live with every job update"} />
                  </dl>
                </div>

                {missedBillingAmount > 0 ? (
                  <div className="jd-alert">
                    <span>
                      <Icon name="info" size={17} />
                    </span>
                    <div>
                      <strong>You forgot to bill {formatCurrency(missedBillingAmount, currencyCode)}</strong>
                      <p>Some labor or add-ons are still outside the live invoice draft.</p>
                      <ul>
                        {missedBillingRows.map((row) => (
                          <li key={row.label}>
                            <span>{row.label}</span>
                            <b>{formatCurrency(row.value, currencyCode)}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div className="jd-alert ok">
                    <span>
                      <Icon name="checkCircle" size={17} />
                    </span>
                    <div>
                      <strong>Billing coverage looks clean</strong>
                      <p>Materials, billable labor, and selected add-ons are flowing into the invoice draft automatically.</p>
                    </div>
                  </div>
                )}

                {invoiceSuggestions.length > 0 ? (
                  <div className="jd-tile">
                    <small>Smart Suggestions</small>
                    <div className="jd-chips">
                      {invoiceSuggestions.map((suggestion) => (
                        <button key={suggestion} type="button" className="chip accent" onClick={() => navigate(`/projects/${id}/edit`)}>
                          <Icon name="sparkle" size={13} />
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div>
                {!liveInvoice ? (
                  <div className="jd-empty-box">
                    <Icon name="file" size={26} />
                    <strong>Invoice draft is being prepared</strong>
                    <span>Link this job to a client estimate and the invoice preview will appear here automatically.</span>
                  </div>
                ) : (
                  <div className="jd-preview">
                    <div className="jd-preview-top">
                      <div>
                        <strong>{readText(liveInvoice.invoiceNumber) || "Draft invoice"}</strong>
                        <small>{isCompletedJob ? "Final values locked" : "Live draft"}</small>
                      </div>
                      <div>
                        <h4>INVOICE</h4>
                        <b>{formatCurrency(liveInvoiceTotal, currencyCode)}</b>
                      </div>
                    </div>

                    <div className="jd-preview-cols">
                      <div>
                        <h5>Billed To</h5>
                        <p>
                          {getProjectClientName(project)}
                          <span>{getProjectSite(project)}</span>
                        </p>
                      </div>
                      <div>
                        <h5>Sync</h5>
                        <p>
                          {isCompletedJob ? "Locked on completion" : "Live with every update"}
                          <span>{liveInvoiceStatus.replace(/_/g, " ")}</span>
                        </p>
                      </div>
                    </div>

                    <div className="table-wrap">
                      <table className="table">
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
                            <tr key={`${readText(item.description)}-${index}`} style={{ "--i": index } as CSSProperties}>
                              <td>{readText(item.description) || "Line item"}</td>
                              <td style={{ textAlign: "right" }}>{toNumber(item.quantity).toFixed(2)}</td>
                              <td style={{ textAlign: "right" }}>{formatCurrency(toNumber(item.unitPrice), currencyCode)}</td>
                              <td style={{ textAlign: "right", fontWeight: 700 }}>{formatCurrency(toNumber(item.amount), currencyCode)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="jd-totals">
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
                      <div>
                        <span>Amount Due</span>
                        <strong>{formatCurrency(liveInvoiceAmountDue, currencyCode)}</strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </PanelCard>

          <PanelCard
            d={420}
            title="Production"
            description="Crew readiness, permit and insurance checkpoints, and field execution details for this roofing job."
          >
            <div className="jd-tiles">
              <div className="jd-tile">
                <small>Crew Assigned</small>
                <strong>{crewSummary}</strong>
                <p>{hasCrewAssignment ? "Crew assignment captured for this job" : "Assign a crew when production is ready"}</p>
              </div>

              <div className="jd-tile">
                <small>Work Status</small>
                <strong>{workStatus}</strong>
                <p>{stageKey === "production" ? "This job is currently in field operations." : "Move the job to Production when crews are scheduled."}</p>
              </div>

              <div className="jd-tile">
                <small>Permit</small>
                <div>
                  <span className={`chip sm ${getToneTag(permit.tone)}`}>{permit.label}</span>
                </div>
                <dl className="jd-kv">
                  <DetailRow label="Permit Number" value={readText(project.permitNumber) || "Not captured"} />
                  <DetailRow label="Submitted" value={formatTimelineDate(project.permitPulledDate)} />
                  <DetailRow label="Approved" value={formatTimelineDate(project.permitApprovedDate)} />
                </dl>
              </div>

              <div className="jd-tile">
                <small>Insurance</small>
                <div>
                  <span className={`chip sm ${getToneTag(insurance.tone)}`}>{insurance.label}</span>
                </div>
                <dl className="jd-kv">
                  <DetailRow label="Carrier" value={readText(project.insuranceCompany) || "Not needed"} />
                  <DetailRow label="Claim #" value={readText(project.claimNumber) || "Not captured"} />
                  <DetailRow label="Policy #" value={readText(project.policyNumber) || "Not captured"} />
                </dl>
              </div>

              <div className="jd-tile">
                <small>Field Snapshot</small>
                <dl className="jd-kv">
                  <DetailRow label="Start Date" value={formatTimelineDate(startDate)} />
                  <DetailRow label="Target Finish" value={formatTimelineDate(dueDate)} />
                  <DetailRow label="Job Site" value={getProjectSite(project)} />
                  <DetailRow label="Roof Type" value={readText(project.roofType) || "Not captured"} />
                  <DetailRow label="Manufacturer" value={readText(project.shingleManufacturer) || "Not captured"} />
                  <DetailRow label="Color" value={readText(project.shingleColor) || "Not captured"} />
                </dl>
              </div>

              <div className="jd-col" style={{ gap: 14, alignContent: "start" }}>
                <div className="jd-note">
                  <small>Overview</small>
                  {stageMeta.description}. Current next step: <b>{getNextAction(project)}</b>.
                </div>

                {members.length > 0 ? (
                  <div className="jd-tile">
                    <small>Assigned Team</small>
                    <div className="jd-chips">
                      {members.slice(0, 8).map((member) => (
                        <span key={readText(member.id) || getMemberName(member)} className="chip sm accent">
                          {getMemberName(member)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </PanelCard>

          <div ref={tasksRef}>
            <PanelCard
              d={480}
              title="Tasks"
              description="Roofing-specific work items for inspection, permit coordination, installation, and closeout."
              actions={
                <button type="button" className="btn sm accent" onClick={() => setShowAddTask(true)}>
                  <Icon name="plus" size={15} /> Add Roofing Task
                </button>
              }
            >
              <div className="jd-chips" style={{ marginBottom: 16 }}>
                {ROOFING_TASK_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="chip"
                    onClick={() => setNewTask((current) => ({ ...current, title: suggestion }))}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              <div className="jd-stats three" style={{ marginBottom: 16 }}>
                <StatCard label="Open Tasks" value={String(displayTasks.length - doneTasks)} icon="clock" tone="orange" />
                <StatCard label="Completed" value={String(doneTasks)} icon="checkCircle" tone="green" />
                <StatCard label="Completion" value={`${completionPct}%`} icon="chart" tone="purple" />
              </div>

              {loadingTasks ? (
                <TplLoading rows={3} />
              ) : displayTasks.length === 0 ? (
                <div className="jd-empty-box">
                  <Icon name="checkCircle" size={26} />
                  <strong>No tasks on this job yet</strong>
                  <span>Start with inspection, permit submission, or material ordering so the crew has a clear next step.</span>
                </div>
              ) : (
                <div className="jd-tasks">
                  {displayTasks.map((task, index) => (
                    <div key={readText(task.id) || `${task.normalizedTitle}-${index}`} className="jd-task">
                      <div style={{ minWidth: 0 }}>
                        <div className="jd-chips">
                          <span className={`chip sm ${getTaskStatusTone(task.status)}`}>{task.statusLabel}</span>
                          <span className={`chip sm ${getTaskPriorityTone(task.priority)}`}>{readText(task.priority) || "Medium"}</span>
                        </div>
                        <h3>{task.normalizedTitle}</h3>
                        {readText(task.description) ? <p>{readText(task.description)}</p> : null}
                      </div>

                      <dl>
                        <div>
                          <dt>Due</dt>
                          <dd>{formatTimelineDate(readText(task.dueDate))}</dd>
                        </div>
                        <div>
                          <dt>Assignee</dt>
                          <dd title={getAssigneeLabel(task)}>{getAssigneeLabel(task)}</dd>
                        </div>
                        <div>
                          <dt>Relative</dt>
                          <dd>{formatRelativeTimeline(readText(task.dueDate))}</dd>
                        </div>
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </PanelCard>
          </div>

          <div ref={filesRef}>
            <PanelCard
              d={540}
              title="Files"
              description="Documents are grouped the way a roofing team expects: inspection, contract, permit, insurance, and operations."
              actions={
                <button type="button" className="btn sm outline" onClick={goToFiles}>
                  <Icon name="upload" size={15} /> Manage Files
                </button>
              }
            >
              {loadingFiles ? (
                <TplLoading rows={3} />
              ) : (
                <div className="jd-files">
                  {groupedFiles.map((group) => (
                    <div key={group.key}>
                      <header>
                        <div>
                          <h3>{getCategoryGroupLabel(group.key)}</h3>
                          <p>
                            {group.items.length} file{group.items.length === 1 ? "" : "s"}
                          </p>
                        </div>
                        <span className="chip sm accent">{group.label}</span>
                      </header>

                      {group.items.length === 0 ? (
                        <div className="jd-file-empty">No {group.label.toLowerCase()} files yet</div>
                      ) : (
                        group.items.map((item) => (
                          <div key={item.id} className="jd-file">
                            <div>
                              <span>
                                <Icon name="file" size={16} />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <p title={item.title}>{item.title}</p>
                                <small>
                                  {item.sourceLabel} • {item.dateLabel}
                                </small>
                              </div>
                            </div>

                            {item.href ? (
                              <a
                                href={item.href}
                                target="_blank"
                                rel="noreferrer"
                                className="icon-btn sm"
                                aria-label={`Download ${item.title}`}
                              >
                                <Icon name="download" size={15} />
                              </a>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              )}
            </PanelCard>
          </div>

          <div ref={timelineRef}>
            <PanelCard
              d={600}
              title="Activity Timeline"
              description="A running history of updates, task changes, and activity around this roofing job."
            >
              <ActivityTimeline entityType="Project" entityId={id!} />
            </PanelCard>
          </div>
        </div>

        {/* ===== ASIDE ===== */}
        <aside className="jd-col">
          <PanelCard d={320} title="Job Summary">
            <dl className="jd-kv">
              <DetailRow label="Job Code" value={getProjectCode(project)} />
              <DetailRow label="Stage" value={stageMeta.label} />
              <DetailRow label="Job Type" value={getProjectJobType(project)} />
              <DetailRow label="Client" value={getProjectClientName(project)} />
              <DetailRow label="Job Site" value={getProjectSite(project)} />
              <DetailRow label="Start" value={formatTimelineDate(startDate)} />
              <DetailRow label="Target Finish" value={formatTimelineDate(dueDate)} />
              <DetailRow label="Crew" value={crewSummary} />
              <DetailRow label="Next Action" value={getNextAction(project)} />
              <DetailRow label="Work Status" value={workStatus} />
            </dl>
            <div className="jd-progress" style={{ marginTop: 14 }}>
              <TProgress value={Math.min(Math.max(progress, 0), 100)} color={progress >= 100 ? "var(--green)" : stageColor} thin />
              <b>{progress}% Complete</b>
            </div>
            <p className="jd-muted">{formatRelativeTimeline(dueDate)}</p>
          </PanelCard>

          {stageOptions.length > 0 ? (
            <PanelCard d={380} title="Automated Stage">
              <div className="jd-field">
                <label htmlFor="project-stage">Pipeline stage</label>
                <select
                  id="project-stage"
                  className="jd-select"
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
              <p className="jd-muted">
                {updatingStage
                  ? "Running stage workflow..."
                  : "Changing this stage triggers project tasks, billing, and follow-up automation."}
              </p>
            </PanelCard>
          ) : null}

          <PanelCard d={440} title="Stage Progress">
            <RoofingStageRail currentStage={stageKey} />
          </PanelCard>

          <Card d={500}>
            <div className="jd-alert ok" style={{ background: "transparent", padding: 0 }}>
              <span style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Icon name={isCompletedJob ? "checkCircle" : "shield"} size={17} />
              </span>
              <div>
                <strong>{isCompletedJob ? "Job completed" : stageMeta.label}</strong>
                <p>{stageMeta.description}</p>
              </div>
            </div>
          </Card>

          <PanelCard d={560} title="Quick Actions">
            <div className="jd-quick">
              <button type="button" className="btn soft" onClick={() => navigate(`/projects/${id}/edit`)}>
                <Icon name="pencil" size={16} /> Update Job Costs
              </button>
              <button type="button" className="btn soft" onClick={() => setShowAddTask(true)}>
                <Icon name="plus" size={16} /> Add Roofing Task
              </button>
              <button type="button" className="btn soft" onClick={goToFiles}>
                <Icon name="upload" size={16} /> Manage Files
              </button>
              <button type="button" className="btn soft" onClick={() => navigate("/projects")}>
                <Icon name="briefcase" size={16} /> Operations Board
              </button>
            </div>
          </PanelCard>
        </aside>
      </div>

      {isMobile ? (
        <div className="jd-mobile-bar">
          <button type="button" className="btn outline" onClick={() => navigate(`/projects/${id}/edit`)}>
            <Icon name="pencil" size={16} />
            Update
          </button>
          <button type="button" className="btn outline" onClick={() => setShowAddTask(true)}>
            <Icon name="plus" size={16} />
            Task
          </button>
          <button type="button" className="btn accent" onClick={goToFiles}>
            <Icon name="download" size={16} />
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
                    // Task assignees are Employee IDs; the login (User) ID is rejected by the server.
                    const employeeId = readText(employee.id);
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
    </TplPage>
  );
}
