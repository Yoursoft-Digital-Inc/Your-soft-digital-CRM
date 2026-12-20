// Roofing Jobs (/projects, /projects/active|archived|templates) on the
// Planora template: the template page head, the Deals KPI strip, a toolbar
// card with status tabs, and the dashboard's house job cards (`.rjob`), a
// stage board (`.lanes`) and a list (`.table`). Data, permissions, stage
// rules and dialogs are unchanged.
import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import {
  Card,
  Checkbox as TCheckbox,
  Menu,
  PageHead,
  Progress as TProgress,
  SearchInput,
  Segmented,
  Select as TSelect,
} from "@/components/planora/tpl/ui";
import {
  ProjectStageOption,
  ProjectEntity,
  createProject,
  deleteProjectById,
  getProjectStages,
  getAllProjects,
  updateProject,
  updateProjectStage,
  updateProjectStatus,
} from "@/features/projects";
import {
  ROOFING_STAGE_ORDER,
  RoofingStageKey,
  buildStageBreakdown,
  formatCurrency,
  formatRelativeTimeline,
  formatTimelineDate,
  getActualCost,
  getContractValue,
  getCrewSummary,
  getGrossProfit,
  getProjectClientName,
  getProjectCode,
  getProjectJobType,
  getProjectPriorityLabel,
  getProjectProgress,
  getProjectSite,
  getRoofingStage,
  getRoofingStageMeta,
  getWorkStatus,
} from "@/features/projects/roofing-operations";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { MobileCreateFab, SwipeActionCard } from "@/features/clients/components/responsive-helpers";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
// Relative imports keep these pages loadable by the unit-test bundler, which
// only stubs `@/components/*`, `@/features/*` and `@/services/*`.
import { resolveCrmPage } from "../config/crm-pages";
import { KpiRow, TplPage } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import "./projects-planora.css";


function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

// ============================================
// SHARED BITS
// ============================================

/** Template chip tone and colour per roofing stage. */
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

const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

const getInitials = (name: string) =>
  name.split(" ").filter(Boolean).map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "J";

const getDueDate = (project: ProjectEntity) => project.estimatedEndDate ?? project.dueDate ?? project.endDate;

/** Status dot: on hold, done, in production, or waiting. */
function statusDotClass(project: ProjectEntity, stage: RoofingStageKey) {
  if (project.status?.toUpperCase() === "ON_HOLD") return "bg-warning";
  if (stage === "completed" || stage === "invoiced") return "bg-emerald-500";
  if (stage === "production") return "bg-[#0891B2]";
  return "bg-slate-400";
}

function priorityClass(label: string) {
  if (label === "High") return "bg-red-100 text-red-700";
  if (label === "Medium") return "bg-warning/10 text-warning-ink";
  return "bg-soft text-ink-2";
}

const profitClass = (profit: number) => (profit > 0 ? "jobs-pos" : profit < 0 ? "jobs-neg" : "");

function jobMenu({
  onView,
  onEdit,
  onDelete,
  canUpdate,
  canDelete,
  archived = false,
}: {
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canUpdate?: boolean;
  canDelete?: boolean;
  archived?: boolean;
}) {
  // On an archived job the same action restores it, so say so.
  const archiveItem = archived
    ? { label: "Restore", icon: "refresh", run: () => onDelete?.() }
    : { label: "Archive", icon: "archive", tone: "danger", run: () => onDelete?.() };
  return [
    { label: "View Details", icon: "eye", run: () => onView?.() },
    ...(canUpdate ? [{ label: "Edit", icon: "pencil", run: () => onEdit?.() }] : []),
    ...(canDelete ? ["divider", archiveItem] : []),
  ];
}

// ============================================
// PROJECT ROW (list view — template `.table` row)
// ============================================

const ProjectRow = ({
  project,
  index = 0,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  canUpdate,
  canDelete,
}: {
  project: ProjectEntity;
  index?: number;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canUpdate?: boolean;
  canDelete?: boolean;
}) => {
  const stage = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stage);
  const progress = getProjectProgress(project);
  const clientName = getProjectClientName(project);
  const site = getProjectSite(project);
  const contractVal = getContractValue(project);
  const profit = getGrossProfit(project);
  const dueDate = getDueDate(project);
  const priorityLabel = getProjectPriorityLabel(project);

  return (
    <tr className={cn("click", isSelected && "sel")} style={{ "--i": index } as CSSProperties} onClick={onView}>
      <td className="th-check" onClick={stop}>
        {onSelect ? <TCheckbox checked={Boolean(isSelected)} onChange={onSelect} label={`Select ${project.name}`} /> : null}
      </td>

      <td>
        <div className="jobs-cell">
          <div className="jobs-thumb relative">
            <img src={houseFor(index)} alt="" loading="lazy" />
            <div className={cn("absolute -bottom-0.5 -right-0.5 jobs-dot", statusDotClass(project, stage))} />
          </div>
          <span className="jobs-cell-text">
            <strong title={project.name}>{project.name}</strong>
            <small>
              {clientName ? `${clientName} · ` : ""}
              {getProjectCode(project)}
            </small>
          </span>
        </div>
      </td>

      <td>
        <span className={cn("chip sm", STAGE_TONE[stage] ?? "muted")}>
          <span className="chip-dot" />
          {stageMeta.label}
        </span>
      </td>

      <td>
        <span className={cn("jb-pri", priorityClass(priorityLabel))}>{priorityLabel}</span>
      </td>

      <td>
        <b>{formatCurrency(contractVal)}</b>
      </td>

      <td>
        <span className={profitClass(profit)}>{formatCurrency(profit)}</span>
      </td>

      <td>
        <span className="jobs-site">
          <Icon name="pin" size={14} />
          <span>{site || "-"}</span>
        </span>
      </td>

      <td>{formatTimelineDate(dueDate)}</td>

      <td>
        <div className="jobs-progress">
          <TProgress value={Math.min(progress, 100)} color={progress >= 100 ? "var(--green)" : STAGE_COLOR[stage]} thin />
          <b>{progress}%</b>
        </div>
      </td>

      <td className="jobs-actions" onClick={stop}>
        <div>
          <button type="button" className="icon-btn sm" onClick={onView} title="View" aria-label={`View ${project.name}`}>
            <Icon name="eye" size={16} />
          </button>
          {canUpdate ? (
            <button type="button" className="icon-btn sm" onClick={onEdit} title="Edit" aria-label={`Edit ${project.name}`}>
              <Icon name="pencil" size={16} />
            </button>
          ) : null}
          <Menu icon="dotsV" size={18} label={`Actions for ${project.name}`} items={jobMenu({ onView, onEdit, onDelete, canUpdate, canDelete, archived: isArchivedProject(project) })} />
        </div>
      </td>
    </tr>
  );
};

// ============================================
// PROJECT CARD (house card — the dashboard's `.rjob`)
// ============================================

const ProjectCard = ({
  project,
  index = 0,
  compact = false,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  canUpdate,
  canDelete,
}: {
  project: ProjectEntity;
  index?: number;
  compact?: boolean;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  canUpdate?: boolean;
  canDelete?: boolean;
}) => {
  const stage = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stage);
  const progress = getProjectProgress(project);
  const clientName = getProjectClientName(project);
  const site = getProjectSite(project);
  const contractVal = getContractValue(project);
  const profit = getGrossProfit(project);
  const dueDate = getDueDate(project);
  const priorityLabel = getProjectPriorityLabel(project);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onView?.();
  };

  return (
    <Card
      as="article"
      className={cn("rjob jobs-card", compact && "is-compact", isSelected && "is-sel")}
      d={compact ? 0 : 200 + Math.min(index, 8) * 60}
      onClick={onView}
      onKeyDown={onKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Open ${project.name}`}
    >
      <div className="rjob-art rv" style={{ "--i": 0 } as CSSProperties}>
        <img src={houseFor(index)} alt="" loading="lazy" draggable={false} />
        <span className={cn("chip sm", STAGE_TONE[stage] ?? "muted")}>
          <span className="chip-dot" />
          {stageMeta.label}
        </span>
        {onSelect ? (
          <span className="jobs-sel" onClick={stop}>
            <TCheckbox checked={Boolean(isSelected)} onChange={onSelect} label={`Select ${project.name}`} />
          </span>
        ) : null}
      </div>

      <div className="rjob-body">
        <div className="jobs-title rv" style={{ "--i": 1 } as CSSProperties}>
          <div className="jobs-av relative" aria-hidden="true">
            {getInitials(project.name || "Job")}
            <div className={cn("absolute -bottom-0.5 -right-0.5 jobs-dot", statusDotClass(project, stage))} />
          </div>
          <span className="jobs-title-text">
            <strong title={project.name}>{project.name}</strong>
            <small>
              {clientName ? `${clientName} · ` : ""}
              {getProjectCode(project)}
            </small>
          </span>
          <span onClick={stop}>
            <Menu icon="dotsV" size={18} label={`Actions for ${project.name}`} items={jobMenu({ onView, onEdit, onDelete, canUpdate, canDelete, archived: isArchivedProject(project) })} />
          </span>
        </div>

        <dl className="rjob-facts rv" style={{ "--i": 2 } as CSSProperties}>
          <div>
            <dt><Icon name="pin" size={13} /> Location</dt>
            <dd title={site}>{site || "-"}</dd>
          </div>
          <div>
            <dt><Icon name="dollar" size={13} /> Value</dt>
            <dd>{formatCurrency(contractVal)}</dd>
          </div>
          {compact ? null : (
            <div>
              <dt><Icon name="users" size={13} /> Crew</dt>
              <dd title={getCrewSummary(project)}>{getCrewSummary(project)}</dd>
            </div>
          )}
          <div>
            <dt><Icon name="calendar" size={13} /> Deadline</dt>
            <dd title={formatRelativeTimeline(dueDate)}>{formatTimelineDate(dueDate)}</dd>
          </div>
        </dl>

        <div className="jobs-progress rv" style={{ "--i": 3 } as CSSProperties}>
          <TProgress value={Math.min(progress, 100)} color={progress >= 100 ? "var(--green)" : STAGE_COLOR[stage]} thin />
          <b>{progress}%</b>
        </div>

        <footer className="rjob-foot rv" style={{ "--i": 4 } as CSSProperties}>
          <span className="jobs-tags">
            <span className={cn("jb-pri", priorityClass(priorityLabel))}>{priorityLabel}</span>
            {compact ? null : <span className={profitClass(profit)}>{formatCurrency(profit)} profit</span>}
          </span>
          {compact ? null : (
            <button
              type="button"
              className="link-btn"
              onClick={(event) => {
                event.stopPropagation();
                onView?.();
              }}
            >
              View Job <Icon name="arrowUpRight" size={14} />
            </button>
          )}
        </footer>
      </div>
    </Card>
  );
};

const MobileJobCard = ({
  project,
  index,
  onView,
  onEdit,
  onArchive,
  canUpdate,
  canArchive,
}: {
  project: ProjectEntity;
  index: number;
  onView: () => void;
  onEdit: () => void;
  onArchive: () => void;
  canUpdate: boolean;
  canArchive: boolean;
}) => {
  const content = (
    <ProjectCard
      project={project}
      index={index}
      onView={onView}
      onEdit={onEdit}
      onDelete={onArchive}
      canUpdate={canUpdate}
      canDelete={canArchive}
    />
  );

  return canArchive ? (
    <SwipeActionCard
      onView={onView}
      onDelete={onArchive}
      primaryLabel="View"
      secondaryLabel={isArchivedProject(project) ? "Restore" : "Archive"}
    >
      {content}
    </SwipeActionCard>
  ) : (
    content
  );
};

// ============================================
// STAGE BOARD (template `.lanes` / `.lane`)
// ============================================

const ProjectKanbanBoard = ({
  projects,
  selectedProjects,
  draggingProjectId,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onDragStart,
  onDragEnd,
  onStageDrop,
  canUpdate,
  canDelete,
}: {
  projects: ProjectEntity[];
  selectedProjects: Set<string | number>;
  draggingProjectId: string | number | null;
  onSelect: (id: string | number) => void;
  onView: (project: ProjectEntity) => void;
  onEdit: (project: ProjectEntity) => void;
  onDelete: (project: ProjectEntity) => void;
  onDragStart: (project: ProjectEntity) => void;
  onDragEnd: () => void;
  onStageDrop: (project: ProjectEntity, stageKey: RoofingStageKey) => void;
  canUpdate: boolean;
  canDelete: boolean;
}) => {
  const stageBreakdown = buildStageBreakdown(projects);
  const [overStage, setOverStage] = useState<RoofingStageKey | null>(null);

  return (
    <div className="lanes jobs-lanes">
      {ROOFING_STAGE_ORDER.map((stageKey, laneIndex) => {
        const stageMeta = getRoofingStageMeta(stageKey);
        const stageProjects = projects.filter((project) => getRoofingStage(project) === stageKey);
        const stageValue = stageProjects.reduce((sum, project) => sum + getContractValue(project), 0);
        const stageStats = stageBreakdown.find((item) => item.key === stageKey);
        const isOver = overStage === stageKey && draggingProjectId != null;

        return (
          <Card
            key={stageKey}
            className={cn("lane", isOver && "over")}
            d={260 + laneIndex * 60}
            style={{ "--sc": STAGE_COLOR[stageKey] ?? "var(--accent)" }}
            aria-label={`${stageMeta.label} stage`}
            onDragOver={(event) => {
              event.preventDefault();
              if (overStage !== stageKey) setOverStage(stageKey);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverStage(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setOverStage(null);
              const projectId = event.dataTransfer.getData("text/plain");
              const droppedProject = projects.find((project) => String(project.id) === projectId);
              if (droppedProject) {
                onStageDrop(droppedProject, stageKey);
              }
            }}
          >
            <header className="lane-head rv" style={{ "--i": 0 } as CSSProperties}>
              <span className="lane-name">
                <i />
                {stageMeta.label}
                <em>{stageStats?.count ?? stageProjects.length}</em>
              </span>
              <b>{formatCurrency(stageValue)}</b>
            </header>

            <div className="lane-body">
              {stageProjects.map((project, index) => (
                <div
                  key={project.id}
                  draggable={canUpdate}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", String(project.id));
                    onDragStart(project);
                  }}
                  onDragEnd={() => {
                    setOverStage(null);
                    onDragEnd();
                  }}
                  className={cn("jobs-drag", draggingProjectId === project.id && "is-drag")}
                >
                  <ProjectCard
                    project={project}
                    index={laneIndex + index}
                    compact
                    isSelected={selectedProjects.has(project.id)}
                    onSelect={() => onSelect(project.id)}
                    onView={() => onView(project)}
                    onEdit={() => onEdit(project)}
                    onDelete={() => onDelete(project)}
                    canUpdate={canUpdate}
                    canDelete={canDelete}
                  />
                </div>
              ))}
              {stageProjects.length === 0 ? (
                <div className="lane-empty">
                  <Icon name="home" size={18} />
                  {isOver ? `Drop here to move to ${stageMeta.label}` : `No jobs in ${stageMeta.label}`}
                </div>
              ) : null}
              {isOver && stageProjects.length ? <div className="lane-drop">Drop here to move to {stageMeta.label}</div> : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
};

// ============================================
// LOADING + EMPTY
// ============================================

function ProjectsLoadingGrid() {
  return (
    <div className="rjobs" aria-busy="true" aria-label="Loading jobs">
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index} className="rjob jobs-skel" d={index * 60} />
      ))}
    </div>
  );
}

function EmptyState({ onCreate, canCreate, isTemplate = false }: { onCreate: () => void; canCreate: boolean; isTemplate?: boolean }) {
  return (
    <div className="empty jobs-empty">
      <Illustration name="house" />
      <strong>{isTemplate ? "No templates match this view" : "No roofing jobs match this view"}</strong>
      <p>{isTemplate ? "No job templates found." : "No jobs found for the current filters."}</p>
      {canCreate ? (
        <button type="button" className="btn accent sm" onClick={onCreate}>
          <Icon name="plus" size={15} />
          {isTemplate ? "Create Template" : "Create Roofing Job"}
        </button>
      ) : null}
    </div>
  );
}

// ============================================
// MAIN PAGE COMPONENT
// ============================================

type ViewMode = "kanban" | "grid" | "table";
const PRIORITY_OPTIONS = ["ALL", "Low", "Medium", "High"] as const;
type JobsTab = "active" | "archived" | "templates";
type PendingStageAction = {
  project: ProjectEntity;
  stageKey: RoofingStageKey;
  stageId: string;
  title: string;
  description: string;
  actionLabel: string;
  path: string;
};

const STAGE_ACTION_REQUIREMENTS: Partial<Record<RoofingStageKey, {
  title: string;
  description: string;
  actionLabel: string;
  buildPath: (project: ProjectEntity) => string;
  isSatisfied: (project: ProjectEntity) => boolean;
}>> = {
  estimate: {
    title: "Create estimate first?",
    description: "Before moving this project to Estimate, create or link the estimate for this client. After the estimate is created, the project will move forward automatically.",
    actionLabel: "Create Estimate",
    buildPath: (project) => {
      const params = new URLSearchParams();
      const clientId = project.client?.id || "";
      const leadId = typeof project.leadId === "string" ? project.leadId : "";
      if (clientId) params.set("clientId", clientId);
      if (leadId) params.set("leadId", leadId);
      params.set("projectId", String(project.id));
      return `/quotes${params.toString() ? `?action=create&${params.toString()}` : "?action=create"}`;
    },
    isSatisfied: (project) => Boolean(project.quoteId || project.quote?.id),
  },
  inspection: {
    title: "Create inspection first?",
    description: "Before moving this project to Inspection, create the inspection against this client so the report and PDF can be stored in the project.",
    actionLabel: "Create Inspection",
    buildPath: (project) => {
      const params = new URLSearchParams();
      const clientId = project.client?.id || "";
      const leadId = typeof project.leadId === "string" ? project.leadId : "";
      if (clientId) params.set("clientId", clientId);
      if (leadId) params.set("leadId", leadId);
      params.set("projectId", String(project.id));
      return `/inspections/new${params.toString() ? `?${params.toString()}` : ""}`;
    },
    isSatisfied: (project) => {
      const inspections = Array.isArray(project.projectInspections) ? project.projectInspections : [];
      const docs = Array.isArray(project.projectDocuments) ? project.projectDocuments : [];
      return inspections.length > 0 || docs.some((doc) => String((doc as Record<string, unknown>).category || "") === "INSPECTION_REPORT");
    },
  },
  invoiced: {
    title: "Create invoice first?",
    description: "Before moving this project to Invoiced, create the invoice from this project so billing stays connected.",
    actionLabel: "Create Invoice",
    buildPath: (project) => `/invoice/create?projectId=${encodeURIComponent(String(project.id))}`,
    isSatisfied: (project) => Number(project._count?.invoices || 0) > 0 || (Array.isArray(project.invoices) && project.invoices.length > 0),
  },
};

const STAGE_PROGRESS_BY_KEY: Record<RoofingStageKey, number> = {
  inspection: 10,
  estimate: 25,
  insurance: 35,
  permit: 45,
  production: 65,
  "quality-check": 85,
  completed: 100,
  invoiced: 100,
};

type TemplateTask = {
  title: string;
  description?: string;
  priority?: string;
  offsetDays?: number;
  estimatedMinutes?: number;
};

type TemplateFormState = {
  name: string;
  projectType: string;
  defaultTimeline: string;
  crewSize: string;
  tasks: TemplateTask[];
};

const EMPTY_TEMPLATE_FORM: TemplateFormState = {
  name: "",
  projectType: "REPLACEMENT",
  defaultTimeline: "4-5 Days",
  crewSize: "4",
  tasks: [
    { title: "Site setup and safety check", priority: "HIGH", offsetDays: 0, estimatedMinutes: 120 },
    { title: "Roof repair or replacement work", priority: "HIGH", offsetDays: 1, estimatedMinutes: 480 },
    { title: "Cleanup and final walkthrough", priority: "NORMAL", offsetDays: 4, estimatedMinutes: 180 },
  ],
};

function getProjectCustomFields(project: ProjectEntity): Record<string, unknown> {
  const customFields = project.customFields;
  return customFields && typeof customFields === "object" && !Array.isArray(customFields)
    ? customFields as Record<string, unknown>
    : {};
}

function isProjectTemplate(project: ProjectEntity): boolean {
  return getProjectCustomFields(project).jobTemplate === true;
}

function isArchivedProject(project: ProjectEntity): boolean {
  const status = String(project.status || "").toUpperCase();
  return status === "COMPLETED" || status === "CANCELLED" || status === "ARCHIVED" || Boolean(project.archivedAt);
}

function isActiveProject(project: ProjectEntity): boolean {
  const status = String(project.status || "").toUpperCase();
  return !isProjectTemplate(project) && status !== "DRAFT" && !isArchivedProject(project);
}

function getTemplateTasks(project: ProjectEntity): TemplateTask[] {
  const tasks = getProjectCustomFields(project).templateTasks;
  return Array.isArray(tasks) ? tasks as TemplateTask[] : [];
}

function buildTemplateForm(project?: ProjectEntity | null): TemplateFormState {
  if (!project) return { ...EMPTY_TEMPLATE_FORM, tasks: EMPTY_TEMPLATE_FORM.tasks.map((task) => ({ ...task })) };
  const customFields = getProjectCustomFields(project);
  const tasks = getTemplateTasks(project);
  return {
    name: String(customFields.templateName || project.name || ""),
    projectType: String(project.projectType || "REPLACEMENT"),
    defaultTimeline: String(customFields.defaultTimeline || "4-5 Days"),
    crewSize: String(customFields.crewSize || "4"),
    tasks: tasks.length > 0 ? tasks.map((task) => ({ ...task })) : EMPTY_TEMPLATE_FORM.tasks.map((task) => ({ ...task })),
  };
}

export default function ProjectsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isMobile } = useIsMobile();
  const canCreateProjects = useCanPerformAction("projects", "create");
  const canUpdateProjects = useCanPerformAction("projects", "update");
  const canDeleteProjects = useCanPerformAction("projects", "delete");

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [jobTypeFilter, setJobTypeFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("kanban");
  const [jobsTab, setJobsTab] = useState<JobsTab>("active");
  const [selectedProjects, setSelectedProjects] = useState<Set<string | number>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<ProjectEntity | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ProjectEntity | null>(null);
  const [pendingStageAction, setPendingStageAction] = useState<PendingStageAction | null>(null);
  const [draggingProjectId, setDraggingProjectId] = useState<string | number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ProjectEntity | null>(null);
  const [templateForm, setTemplateForm] = useState<TemplateFormState>(() => buildTemplateForm());

  useEffect(() => {
    if (location.pathname.includes("/templates")) {
      setJobsTab("templates");
    } else if (location.pathname.includes("/archived")) {
      setJobsTab("archived");
    } else if (location.pathname.includes("/active")) {
      setJobsTab("active");
    }
  }, [location.pathname]);

  const showPermissionDenied = (description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  };

  const debouncedSearch = useDebouncedValue(search, 250);

  const projectsQuery = useQuery({
    queryKey: ["projects", "roofing-operations-board"],
    queryFn: () =>
      getAllProjects({
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
  });

  const stagesQuery = useQuery({
    queryKey: ["projects", "stages"],
    queryFn: getProjectStages,
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string | number) => {
      if (!canDeleteProjects) {
        throw new Error("PERMISSION_DENIED");
      }

      return deleteProjectById(id);
    },
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: "Roofing job archived", description: "The job was removed from the active operations board." });
    },
    onError: (error) => {
      if (error instanceof Error && error.message === "PERMISSION_DENIED") {
        showPermissionDenied("You no longer have permission to archive projects.");
        return;
      }

      toast({ title: "Archive failed", description: "The job could not be archived right now.", variant: "destructive" });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string | number; status: string }) => updateProjectStatus(id, status as never),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({
        title: "Job updated",
        description: variables.status === "COMPLETED" ? "The job is now marked complete." : "The job moved into active production.",
      });
    },
    onError: () => {
      toast({ title: "Update failed", description: "The job could not be updated.", variant: "destructive" });
    },
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stageId, notes }: {
      id: string | number;
      stageId: string;
      stageSlug: RoofingStageKey;
      stageName: string;
      stageColor?: string;
      notes?: string;
    }) =>
      updateProjectStage(id, stageId, notes),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ["projects", "roofing-operations-board"] });
      const previousProjects = queryClient.getQueryData<ProjectEntity[]>(["projects", "roofing-operations-board"]);

      queryClient.setQueryData<ProjectEntity[]>(["projects", "roofing-operations-board"], (current = []) =>
        current.map((project) =>
          project.id === variables.id
            ? {
              ...project,
              stage: {
                id: variables.stageId,
                name: variables.stageName,
                slug: variables.stageSlug,
                color: variables.stageColor,
              },
              progress: STAGE_PROGRESS_BY_KEY[variables.stageSlug],
              completionPercentage: STAGE_PROGRESS_BY_KEY[variables.stageSlug],
            }
            : project
        )
      );

      return { previousProjects };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({
        title: "Project stage updated",
        description: "The project was moved on the pipeline.",
      });
    },
    onError: (_error, _variables, context) => {
      if (context?.previousProjects) {
        queryClient.setQueryData(["projects", "roofing-operations-board"], context.previousProjects);
      }
      toast({
        title: "Stage update failed",
        description: "The project could not be moved right now.",
        variant: "destructive",
      });
    },
  });

  const templateMutation = useMutation({
    mutationFn: async ({ template, existingId }: { template: TemplateFormState; existingId?: string | number }) => {
      const templateTasks = template.tasks
        .map((task, index) => ({
          title: task.title.trim(),
          description: task.description?.trim() || "",
          priority: task.priority || "NORMAL",
          offsetDays: Number.isFinite(Number(task.offsetDays)) ? Math.max(0, Math.round(Number(task.offsetDays))) : index,
          estimatedMinutes: Number.isFinite(Number(task.estimatedMinutes)) && Number(task.estimatedMinutes) > 0
            ? Math.round(Number(task.estimatedMinutes))
            : undefined,
        }))
        .filter((task) => task.title.length > 0);
      const payload = {
        name: template.name.trim(),
        projectType: template.projectType as never,
        propertyType: "RESIDENTIAL" as never,
        status: "DRAFT" as never,
        estimatedDuration: Number.parseInt(template.defaultTimeline, 10) || null,
        customFields: {
          jobTemplate: true,
          templateName: template.name.trim(),
          defaultTimeline: template.defaultTimeline.trim(),
          crewSize: Number.parseInt(template.crewSize, 10) > 0 ? Number.parseInt(template.crewSize, 10) : null,
          templateTasks,
          templateDefaults: {
            projectType: template.projectType,
            estimatedDuration: template.defaultTimeline,
            createTasksFromTemplate: true,
            templateTasks,
          },
          notifications: { createTasksFromTemplate: false },
        },
      };

      return existingId ? updateProject(existingId, payload) : createProject(payload);
    },
    onSuccess: () => {
      setTemplateDialogOpen(false);
      setEditingTemplate(null);
      setTemplateForm(buildTemplateForm());
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: "Template saved", description: "The job template is ready to use." });
    },
    onError: () => {
      toast({ title: "Template save failed", description: "Please review the template fields and try again.", variant: "destructive" });
    },
  });

  const restoreMutation = useMutation({
    // Back to the status it had before it was archived (ACTIVE if unknown).
    mutationFn: (project: ProjectEntity) => {
      const previous = String(getProjectCustomFields(project).statusBeforeArchive || "").toUpperCase();
      const status = previous && previous !== "ARCHIVED" ? previous : "ACTIVE";
      return updateProjectStatus(project.id, status as never);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: "Job restored", description: "The job is back with the status it had before it was archived." });
    },
    onError: () => {
      toast({ title: "Restore failed", description: "The job could not be restored.", variant: "destructive" });
    },
  });

  const allProjects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);

  const jobTypeOptions = useMemo(() => {
    const values = Array.from(new Set(allProjects.map((project) => getProjectJobType(project)).filter(Boolean)));
    return ["ALL", ...values.sort((a, b) => a.localeCompare(b))];
  }, [allProjects]);

  const tabCounts = useMemo(() => {
    return allProjects.reduce(
      (acc, project) => {
        if (isProjectTemplate(project)) {
          acc.templates += 1;
        } else if (isArchivedProject(project)) {
          acc.archived += 1;
        } else {
          acc.active += 1;
        }
        return acc;
      },
      { active: 0, archived: 0, templates: 0 }
    );
  }, [allProjects]);

  const filteredProjects = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();

    return allProjects.filter((project) => {
      const isArchivedJob = isArchivedProject(project);
      const isTemplateJob = isProjectTemplate(project);
      const matchesTab =
        jobsTab === "active"
          ? isActiveProject(project)
          : jobsTab === "archived"
          ? isArchivedJob
          : isTemplateJob;

      const stage = getRoofingStage(project);
      const priority = getProjectPriorityLabel(project);
      const jobType = getProjectJobType(project);
      const searchableText = [project.name, getProjectClientName(project), getProjectCode(project)]
        .join(" ").toLowerCase();

      const matchesSearch = !needle || searchableText.includes(needle);
      const matchesStage = stageFilter === "ALL" || stage === stageFilter;
      const matchesPriority = priorityFilter === "ALL" || priority === priorityFilter;
      const matchesJobType = jobTypeFilter === "ALL" || jobType === jobTypeFilter;

      return matchesTab && matchesSearch && matchesStage && matchesPriority && matchesJobType;
    });
  }, [allProjects, debouncedSearch, jobTypeFilter, jobsTab, priorityFilter, stageFilter]);

  const orderedProjects = useMemo(() => {
    return [...filteredProjects].sort((first, second) => {
      const firstDue = new Date(first.estimatedEndDate ?? first.dueDate ?? first.endDate ?? first.createdAt ?? 0).getTime();
      const secondDue = new Date(second.estimatedEndDate ?? second.dueDate ?? second.endDate ?? second.createdAt ?? 0).getTime();
      const firstOverdue = firstDue > 0 && firstDue < Date.now();
      const secondOverdue = secondDue > 0 && secondDue < Date.now();

      if (firstOverdue !== secondOverdue) return firstOverdue ? -1 : 1;

      const firstStage = ROOFING_STAGE_ORDER.indexOf(getRoofingStage(first));
      const secondStage = ROOFING_STAGE_ORDER.indexOf(getRoofingStage(second));
      if (firstStage !== secondStage) return firstStage - secondStage;

      return firstDue - secondDue;
    });
  }, [filteredProjects]);

  const hasActiveFilters =
    debouncedSearch.trim().length > 0 ||
    stageFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    jobTypeFilter !== "ALL";

  // Templates are not jobs: keep them out of the job counts and totals.
  const metricsProjects = (hasActiveFilters ? filteredProjects : allProjects).filter((project) => !isProjectTemplate(project));
  const totalContractValue = metricsProjects.reduce((sum, project) => sum + getContractValue(project), 0);
  const totalActualCost = metricsProjects.reduce((sum, project) => sum + getActualCost(project), 0);
  const totalGrossProfit = metricsProjects.reduce((sum, project) => sum + getGrossProfit(project), 0);
  const productionCount = metricsProjects.filter((project) => getRoofingStage(project) === "production").length;
  const completedCount = metricsProjects.filter((project) => {
    const stage = getRoofingStage(project);
    return stage === "completed" || stage === "invoiced";
  }).length;

  const toggleSelect = (id: string | number) => {
    setSelectedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedProjects(new Set(orderedProjects.map((p) => p.id)));
    } else {
      setSelectedProjects(new Set());
    }
  };

  const allSelected = orderedProjects.length > 0 && selectedProjects.size === orderedProjects.length;

  const getStageOption = (stageKey: RoofingStageKey): ProjectStageOption | undefined => {
    const stageOptions = stagesQuery.data ?? [];
    return stageOptions.find((stage) => stage.slug === stageKey) || stageOptions.find((stage) => stage.id === stageKey);
  };

  const handleStageDrop = (project: ProjectEntity, targetStageKey: RoofingStageKey) => {
    if (!canUpdateProjects) {
      showPermissionDenied("You do not have permission to move project stages.");
      return;
    }

    const currentStageKey = getRoofingStage(project);
    if (currentStageKey === targetStageKey) return;

    const targetStage = getStageOption(targetStageKey);
    if (!targetStage) {
      toast({
        title: stagesQuery.isError ? "Stages unavailable" : "Stage not ready",
        description: stagesQuery.isError
          ? "Project stages could not be loaded. Refresh the page to try again."
          : "Project stages are still loading. Try again in a moment.",
        variant: "destructive",
      });
      return;
    }

    const requirement = STAGE_ACTION_REQUIREMENTS[targetStageKey];
    if (requirement && !requirement.isSatisfied(project)) {
      setPendingStageAction({
        project,
        stageKey: targetStageKey,
        stageId: targetStage.id,
        title: requirement.title,
        description: requirement.description,
        actionLabel: requirement.actionLabel,
        path: requirement.buildPath(project),
      });
      return;
    }

    stageMutation.mutate({
      id: project.id,
      stageId: targetStage.id,
      stageSlug: targetStageKey,
      stageName: targetStage.name || getRoofingStageMeta(targetStageKey).label,
      stageColor: targetStage.color,
      notes: `Moved manually on the project pipeline from ${getRoofingStageMeta(currentStageKey).label} to ${getRoofingStageMeta(targetStageKey).label}.`,
    });
  };

  const openTemplateDialog = (template?: ProjectEntity) => {
    setEditingTemplate(template || null);
    setTemplateForm(buildTemplateForm(template));
    setTemplateDialogOpen(true);
  };

  const updateTemplateTask = (index: number, patch: Partial<TemplateTask>) => {
    setTemplateForm((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task, taskIndex) => taskIndex === index ? { ...task, ...patch } : task),
    }));
  };

  const removeTemplateTask = (index: number) => {
    setTemplateForm((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((_, taskIndex) => taskIndex !== index),
    }));
  };

  const moveTemplateTask = (index: number, direction: -1 | 1) => {
    setTemplateForm((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.tasks.length) return prev;
      const tasks = [...prev.tasks];
      const [task] = tasks.splice(index, 1);
      tasks.splice(nextIndex, 0, task);
      return { ...prev, tasks: tasks.map((item, taskIndex) => ({ ...item, offsetDays: item.offsetDays ?? taskIndex })) };
    });
  };

  const handleUseTemplate = (template: ProjectEntity) => {
    navigate(`/projects/add?templateId=${encodeURIComponent(String(template.id))}`);
  };

  const handleArchiveOrRestore = (project: ProjectEntity) => {
    if (jobsTab === "archived" || isArchivedProject(project)) {
      setPendingRestore(project);
      return;
    }
    setPendingDelete(project);
  };

  const pageMeta = resolveCrmPage(location.pathname);
  const atRiskCount = metricsProjects.filter((project) => !isProjectTemplate(project) && getWorkStatus(project) === "Delayed").length;
  const completionShare = metricsProjects.length ? completedCount / metricsProjects.length : 0;
  const openProject = (project: ProjectEntity) => navigate(`/projects/${project.id}`);
  const editProject = (project: ProjectEntity) => navigate(`/projects/${project.id}/edit`);
  const clearFilters = () => {
    setSearch("");
    setStageFilter("ALL");
    setPriorityFilter("ALL");
    setJobTypeFilter("ALL");
  };
  const stageSelectOptions = [
    { value: "ALL", label: "All Stages" },
    ...ROOFING_STAGE_ORDER.map((stageKey) => ({ value: stageKey, label: getRoofingStageMeta(stageKey).label })),
  ];
  const jobTypeSelectOptions = jobTypeOptions.map((option) => ({ value: option, label: option === "ALL" ? "All Job Types" : option }));
  const prioritySelectOptions = PRIORITY_OPTIONS.map((option) => ({ value: option, label: option === "ALL" ? "All Priorities" : option }));

  let body: ReactNode;
  if (projectsQuery.isLoading) {
    body = <ProjectsLoadingGrid />;
  } else if (orderedProjects.length === 0) {
    body = (
      <EmptyState
        isTemplate={jobsTab === "templates"}
        onCreate={() => (jobsTab === "templates" ? openTemplateDialog() : navigate("/projects/add"))}
        canCreate={canCreateProjects}
      />
    );
  } else if (jobsTab === "templates") {
    body = (
      <div className="table-wrap">
        <table className="table jobs-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Job Type</th>
              <th>Tasks Count</th>
              <th>Created By</th>
              <th>Last Updated</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orderedProjects.map((template, index) => {
              const customFields = getProjectCustomFields(template);
              return (
                <tr key={template.id} style={{ "--i": index } as CSSProperties}>
                  <td>
                    <span className="jobs-cell-text">
                      <strong>{String(customFields.templateName || template.name)}</strong>
                      <small>{String(customFields.defaultTimeline || "4-5 Days")} timeline</small>
                    </span>
                  </td>
                  <td>
                    <span className="chip sm accent">{getProjectJobType(template)}</span>
                  </td>
                  <td>{getTemplateTasks(template).length}</td>
                  <td>{template.createdByName || "Workspace"}</td>
                  <td>{formatTimelineDate(template.updatedAt)}</td>
                  <td>
                    <div className="jobs-tpl-actions">
                      <button type="button" className="btn sm outline" onClick={() => navigate(`/projects/${template.id}`)}>
                        View
                      </button>
                      {canUpdateProjects ? (
                        <button type="button" className="btn sm outline" onClick={() => openTemplateDialog(template)}>
                          Edit
                        </button>
                      ) : null}
                      {canCreateProjects ? (
                        <button type="button" className="btn sm accent" onClick={() => handleUseTemplate(template)}>
                          Use Template
                        </button>
                      ) : null}
                      {canDeleteProjects ? (
                        <button type="button" className="btn sm danger" onClick={() => setPendingDelete(template)}>
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  } else if (viewMode === "kanban") {
    body = (
      <ProjectKanbanBoard
        projects={orderedProjects}
        selectedProjects={selectedProjects}
        draggingProjectId={draggingProjectId}
        onSelect={toggleSelect}
        onView={openProject}
        onEdit={editProject}
        onDelete={handleArchiveOrRestore}
        onDragStart={(project) => setDraggingProjectId(project.id)}
        onDragEnd={() => setDraggingProjectId(null)}
        onStageDrop={handleStageDrop}
        canUpdate={canUpdateProjects}
        canDelete={canDeleteProjects}
      />
    );
  } else if (isMobile) {
    body = (
      <div className="rjobs">
        {orderedProjects.map((project, index) => (
          <MobileJobCard
            key={project.id}
            project={project}
            index={index}
            onView={() => openProject(project)}
            onEdit={() => editProject(project)}
            onArchive={() => handleArchiveOrRestore(project)}
            canUpdate={canUpdateProjects}
            canArchive={canDeleteProjects}
          />
        ))}
      </div>
    );
  } else if (viewMode === "table") {
    body = (
      <div className="table-wrap">
        <table className="table jobs-table">
          <thead>
            <tr>
              <th className="th-check">
                <TCheckbox
                  checked={allSelected}
                  mixed={selectedProjects.size > 0 && !allSelected}
                  onChange={toggleSelectAll}
                  label="Select all jobs"
                />
              </th>
              <th>Project</th>
              <th>Stage</th>
              <th>Priority</th>
              <th>Contract</th>
              <th>Profit</th>
              <th>Site</th>
              <th>Due</th>
              <th>Progress</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orderedProjects.map((project, index) => (
              <ProjectRow
                key={project.id}
                project={project}
                index={index}
                isSelected={selectedProjects.has(project.id)}
                onSelect={() => toggleSelect(project.id)}
                onView={() => openProject(project)}
                onEdit={() => editProject(project)}
                onDelete={() => handleArchiveOrRestore(project)}
                canUpdate={canUpdateProjects}
                canDelete={canDeleteProjects}
              />
            ))}
          </tbody>
        </table>
      </div>
    );
  } else {
    body = (
      <div className="rjobs">
        {orderedProjects.map((project, index) => (
          <ProjectCard
            key={project.id}
            project={project}
            index={index}
            isSelected={selectedProjects.has(project.id)}
            onSelect={() => toggleSelect(project.id)}
            onView={() => openProject(project)}
            onEdit={() => editProject(project)}
            onDelete={() => handleArchiveOrRestore(project)}
            canUpdate={canUpdateProjects}
            canDelete={canDeleteProjects}
          />
        ))}
      </div>
    );
  }

  return (
    <>
    <TplPage root="lp-page jobs-page" testId="projects-page">
      <PageHead
        title={pageMeta?.title ?? "Roofing Jobs"}
        eyebrow={pageMeta?.section ?? "Jobs"}
        sub={pageMeta?.description ?? "Every job from contract to final inspection, with crew and budget."}
      >
        <button
          type="button"
          className="icon-btn"
          onClick={() => queryClient.invalidateQueries({ queryKey: ["projects"] })}
          aria-label="Refresh jobs"
          title="Refresh"
          data-tip="Refresh"
        >
          <Icon name="refresh" size={17} />
        </button>
        {jobsTab === "templates" && canCreateProjects ? (
          <button type="button" className="btn accent" onClick={() => openTemplateDialog()}>
            <Icon name="plus" size={17} /> Create Template
          </button>
        ) : null}
      </PageHead>

      <KpiRow
        cards={[
          { id: "total", label: "Total Jobs", icon: "briefcase", value: metricsProjects.length, note: "Across portfolio", color: "var(--accent)" },
          {
            id: "production",
            label: "In Production",
            icon: "bolt",
            value: productionCount,
            note: "In field execution",
            color: "var(--amber)",
            onClick: () => setStageFilter("production"),
          },
          { id: "risk", label: "At Risk", icon: "flag", value: atRiskCount, note: "Past target finish", color: "var(--red)" },
          {
            id: "value",
            label: "Contract Value",
            icon: "dollar",
            value: totalContractValue,
            fmt: (n) => formatCurrency(n),
            note: "Total booked revenue",
            color: "var(--blue)",
          },
          {
            id: "profit",
            label: "Gross Profit",
            icon: "trend",
            value: totalGrossProfit,
            fmt: (n) => formatCurrency(n),
            note: `${formatCurrency(totalActualCost)} actual cost`,
            color: "var(--green)",
          },
          {
            id: "completed",
            label: "Completed",
            icon: "checkCircle",
            value: completedCount,
            note: "Finished / invoiced",
            color: "var(--teal)",
            ring: completionShare,
          },
        ]}
      />

      <Card className="ct-table-card jobs-main" d={300}>
        <div className="toolbar rv" style={{ "--i": 0 } as CSSProperties}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search jobs, clients, codes..." />
          <span className="grow" />
          {isMobile ? (
            <button type="button" className="icon-btn" onClick={() => setFiltersOpen(true)} aria-label="Filter jobs" data-tip="Filters">
              <Icon name="filter" size={17} />
            </button>
          ) : (
            <>
              <TSelect value={stageFilter} onChange={setStageFilter} label="Stage" options={stageSelectOptions} />
              <TSelect value={jobTypeFilter} onChange={setJobTypeFilter} label="Job Type" options={jobTypeSelectOptions} />
              <TSelect value={priorityFilter} onChange={setPriorityFilter} label="Priority" align="end" options={prioritySelectOptions} />
            </>
          )}
          {hasActiveFilters ? (
            <button type="button" className="btn sm ghost" onClick={clearFilters}>
              Clear Filters
            </button>
          ) : null}
          {jobsTab !== "templates" ? (
            <Segmented
              size="sm"
              iconOnly
              label="Job view"
              value={viewMode}
              onChange={(value: ViewMode) => setViewMode(value)}
              items={[
                { value: "kanban", label: "Kanban", icon: "board" },
                { value: "grid", label: "Grid", icon: "grid" },
                { value: "table", label: "List", icon: "list" },
              ]}
            />
          ) : null}
        </div>

        <div className="ct-status rv" style={{ "--i": 1 } as CSSProperties}>
          <Segmented
            size="sm"
            label="Job status"
            value={jobsTab}
            onChange={(value: JobsTab) => {
              setJobsTab(value);
              setSelectedProjects(new Set());
            }}
            items={[
              { value: "active", label: "Active", count: tabCounts.active },
              { value: "archived", label: "Archived", count: tabCounts.archived },
              { value: "templates", label: "Templates", count: tabCounts.templates },
            ]}
          />
        </div>

        {selectedProjects.size > 0 ? (
          <div className="bulkbar">
            <TCheckbox checked mixed={!allSelected} onChange={() => setSelectedProjects(new Set())} label="Clear selection" />
            <span className="grow">{selectedProjects.size} selected</span>
            <button type="button" className="btn sm outline" onClick={() => setSelectedProjects(new Set())}>
              <Icon name="close" size={15} /> Clear Selection
            </button>
          </div>
        ) : null}

        {body}

        <div className="jobs-foot">
          <span>
            Showing <b>{orderedProjects.length}</b> of <b>{allProjects.length}</b> projects
          </span>
          <span>{selectedProjects.size > 0 ? `${selectedProjects.size} selected` : ""}</span>
        </div>
      </Card>
    </TplPage>

      {isMobile && canCreateProjects && (
        <MobileCreateFab
          onClick={() => jobsTab === "templates" ? openTemplateDialog() : navigate("/projects/add")}
          ariaLabel="Add Job"
          className="bg-primary shadow-[0_16px_36px_rgba(108,92,231,0.35)] hover:bg-primary"
        >
          <Plus size={22} />
        </MobileCreateFab>
      )}

      <Drawer open={isMobile && filtersOpen} onOpenChange={setFiltersOpen}>
        <DrawerContent className="max-h-[85dvh]">
          <DrawerHeader>
            <DrawerTitle>Filter Jobs</DrawerTitle>
            <DrawerDescription>Refine active, archived, or template jobs on mobile.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-ink-2">Stage</label>
              <Select value={stageFilter} onValueChange={setStageFilter}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="Stage" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="ALL">All Stages</SelectItem>
                  {ROOFING_STAGE_ORDER.map((stageKey) => (
                    <SelectItem key={stageKey} value={stageKey}>
                      {getRoofingStageMeta(stageKey).label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-ink-2">Job Type</label>
              <Select value={jobTypeFilter} onValueChange={setJobTypeFilter}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="Job Type" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {jobTypeOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option === "ALL" ? "All Job Types" : option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-ink-2">Priority</label>
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option === "ALL" ? "All Priorities" : option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DrawerFooter className="border-t bg-card">
            <Button
              variant="outline"
              className="rounded-md"
              onClick={() => {
                setSearch("");
                setStageFilter("ALL");
                setPriorityFilter("ALL");
                setJobTypeFilter("ALL");
              }}
            >
              Clear Filters
            </Button>
            <Button className="rounded-md bg-primary hover:bg-primary" onClick={() => setFiltersOpen(false)}>
              Apply Filters
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden">
          <div className="zf-split">
          <div className="zf-split-main">
          <div className="zf-header">
            <div className="zf-header-icon"><FolderKanban size={20} /></div>
            <DialogHeader className="zf-header-text">
              <DialogTitle className="zf-header-title">{editingTemplate ? "Edit Template" : "Create Template"}</DialogTitle>
              <DialogDescription className="zf-header-desc">Build a reusable job template with default tasks, timeline, and crew size.</DialogDescription>
            </DialogHeader>
          </div>

          <div className="zf-body space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-medium text-ink-2">Template Name</label>
                <Input
                  value={templateForm.name}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="Roof Replacement Standard"
                  className="rounded-md"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-ink-2">Job Type</label>
                <Select value={templateForm.projectType} onValueChange={(value) => setTemplateForm((prev) => ({ ...prev, projectType: value }))}>
                  <SelectTrigger className="rounded-md">
                    <SelectValue placeholder="Job Type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="REPLACEMENT">Replacement</SelectItem>
                    <SelectItem value="REPAIR">Repair</SelectItem>
                    <SelectItem value="INSPECTION">Inspection</SelectItem>
                    <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                    <SelectItem value="INSURANCE_CLAIM">Insurance Claim</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-ink-2">Default Timeline</label>
                <Input
                  value={templateForm.defaultTimeline}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, defaultTimeline: event.target.value }))}
                  placeholder="4-5 Days"
                  className="rounded-md"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-ink-2">Crew Size</label>
                <Input
                  type="number"
                  min={1}
                  value={templateForm.crewSize}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, crewSize: event.target.value.replace(/^-/, "") }))}
                  className="rounded-md"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Task List</h3>
                  <p className="text-xs text-muted-foreground">These tasks copy into each job created from this template.</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-md"
                  onClick={() => setTemplateForm((prev) => ({
                    ...prev,
                    tasks: [...prev.tasks, { title: "", priority: "NORMAL", offsetDays: prev.tasks.length }],
                  }))}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Task
                </Button>
              </div>

              <div className="space-y-3">
                {templateForm.tasks.map((task, index) => (
                  <div key={index} className="rounded-md border border-[rgba(15,23,42,0.08)] bg-card p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_120px_120px_auto]">
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-ink-2">Task</label>
                        <Input
                          value={task.title}
                          onChange={(event) => updateTemplateTask(index, { title: event.target.value })}
                          placeholder="Task name"
                          className="rounded-md"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-ink-2">Day</label>
                        <Input
                          type="number"
                          min={0}
                          value={task.offsetDays ?? index}
                          onChange={(event) => updateTemplateTask(index, { offsetDays: Math.max(0, Number(event.target.value) || 0) })}
                          className="rounded-md"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-ink-2">Minutes</label>
                        <Input
                          type="number"
                          min={0}
                          value={task.estimatedMinutes ?? ""}
                          onChange={(event) => {
                            const minutes = Number(event.target.value);
                            updateTemplateTask(index, { estimatedMinutes: minutes > 0 ? minutes : undefined });
                          }}
                          className="rounded-md"
                        />
                      </div>
                      <div className="flex items-end gap-1">
                        <Button type="button" variant="outline" size="sm" className="rounded-md" onClick={() => moveTemplateTask(index, -1)} disabled={index === 0}>
                          Up
                        </Button>
                        <Button type="button" variant="outline" size="sm" className="rounded-md" onClick={() => moveTemplateTask(index, 1)} disabled={index === templateForm.tasks.length - 1}>
                          Down
                        </Button>
                        <Button type="button" variant="outline" size="sm" className="rounded-md text-red-600 border-red-200 hover:bg-red-50" onClick={() => removeTemplateTask(index)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <Textarea
                      value={task.description || ""}
                      onChange={(event) => updateTemplateTask(index, { description: event.target.value })}
                      placeholder="Description optional"
                      className="mt-3 min-h-[70px] rounded-md"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="zf-footer">
            <Button type="button" variant="outline" data-zf-secondary onClick={() => setTemplateDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              data-zf-primary
              disabled={templateMutation.isPending || !templateForm.name.trim()}
              onClick={() => templateMutation.mutate({ template: templateForm, existingId: editingTemplate?.id })}
            >
              {templateMutation.isPending ? "Saving..." : "Save Template"}
            </Button>
          </div>
          </div>
          <FormAside
            variant="building"
            title="Reusable job templates"
            caption="Define default tasks, timeline, and crew size once."
          />
          </div>
        </DialogContent>
      </Dialog>

      {/* Archive Dialog */}
      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(open) => (!open ? setPendingDelete(null) : undefined)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive roofing job?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `${pendingDelete.name} will be archived, not deleted: it leaves the active board and is left out of reports, and its financials and activity are kept. You can restore it any time from the Archived tab.`
                : "This job will be archived, not deleted. You can restore it any time from the Archived tab."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-md bg-rose-600 hover:bg-rose-700"
              onClick={() => pendingDelete && archiveMutation.mutate(pendingDelete.id)}
            >
              {archiveMutation.isPending ? "Archiving..." : "Archive Job"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(pendingRestore)} onOpenChange={(open) => (!open ? setPendingRestore(null) : undefined)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Restore roofing job?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingRestore
                ? `${pendingRestore.name} will be returned to Active Jobs.`
                : "This job will be returned to Active Jobs."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-md"
              onClick={() => {
                if (pendingRestore) restoreMutation.mutate(pendingRestore);
                setPendingRestore(null);
              }}
            >
              {restoreMutation.isPending ? "Restoring..." : "Restore Job"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(pendingStageAction)} onOpenChange={(open) => (!open ? setPendingStageAction(null) : undefined)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingStageAction?.title || "Complete required step first"}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingStageAction?.description || "This stage needs a connected CRM record before the project can move forward."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-md bg-primary hover:bg-primary"
              onClick={() => {
                if (!pendingStageAction) return;
                const nextPath = pendingStageAction.path;
                setPendingStageAction(null);
                navigate(nextPath);
              }}
            >
              {pendingStageAction?.actionLabel || "Continue"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
