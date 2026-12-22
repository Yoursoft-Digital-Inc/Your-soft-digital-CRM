// src/pages/Tasks.tsx
//
// Tasks page in the Planora template's Tasks layout (summary strip, filter
// toolbar, list / board / grid views). Data, services,
// create/edit/delete/status flows, demo mode and the shell "Add Task" event are
// the roofing CRM's own; only the presentation follows the template.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getAllTasks as fetchTasksApi, createTask as createTaskApi, updateTask as updateTaskApi, deleteTask as deleteTaskApi, updateTaskStatus } from "@/features/tasks";
import api from "@/lib/axios";
import { extractApiArray } from "@/types/api";
import { getUsers } from "@/features/users";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { demoActionCompleted } from "@/features/guidance/events";
import { CoachMark } from "@/features/guidance/CoachMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FormIllustration } from "@/components/forms/FormIllustration";
import { FormAside } from "@/components/forms/FormShell";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { isDemoPath } from "@/features/demo/DemoContext";
import {
  CheckSquare,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  Clock,
  Calendar as CalendarIcon,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Check,
  X,
  Flag,
  Tag,
  MessageSquare,
  Users,
  Star,
  Repeat,
  ArrowDownRight,
  RefreshCw,
  Play,
  Flame,
  AlertTriangle,
  ListChecks,
  FolderOpen,
  Upload,
  Settings,
  Inbox,
  type LucideIcon,
} from "lucide-react";
import { format } from "date-fns";
import Icon from "@/components/planora/tpl/Icon";
import { AvatarStack, Card, Checkbox as TplCheckbox, Chip, CountUp, Empty, Menu, MenuItem, PageHead, Popover as TplPopover, Progress as TplProgress, Ring, SearchInput, Segmented, Select as TplSelect } from "@/components/planora/tpl/ui";
import { cx, dateShort, duration, hueOf, until } from "@/components/planora/tpl/format";
import { useNow } from "@/components/planora/tpl/hooks";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import "./tasks/tasks-planora.css";

// ============================================
// TYPES
// ============================================

interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

interface Task {
  id: string;
  title: string;
  description?: string;
  status: "todo" | "in_progress" | "in_review" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  dueDate?: Date;
  startDate?: Date;
  completedDate?: Date;
  projectId?: string;
  project?: string;
  projectColor?: string;
  category: string;
  tags?: string[];
  assignees?: Assignee[];
  subtasks?: SubTask[];
  attachments?: number;
  comments?: number;
  isStarred: boolean;
  isRecurring: boolean;
  recurrence?: RecurrenceRule;
  estimatedTime?: number; // in minutes
  actualTime?: number; // in minutes
  createdBy: string;
  createdAt: Date;
  updatedAt?: Date;
}

interface Assignee {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

interface RecurrenceRule {
  frequency: "daily" | "weekly" | "monthly";
  interval: number;
  endDate?: Date;
}

interface Project {
  id: string;
  name: string;
  color: string;
  taskCount: number;
}

interface TaskCategory {
  id: string;
  name: string;
  icon: LucideIcon;
  color: string;
}

// ============================================
// CONSTANTS & DATA
// ============================================

const taskStatuses = [
  { id: "todo", name: "To Do", color: "hsl(var(--muted-foreground))", bgColor: "#F1F5F9", icon: Circle },
  { id: "in_progress", name: "In Progress", color: "hsl(var(--info-ink))", bgColor: "#EFF6FF", icon: Play },
  { id: "in_review", name: "In Review", color: "hsl(var(--warning-ink))", bgColor: "#FFFBEB", icon: Eye },
  { id: "completed", name: "Completed", color: "hsl(var(--success-ink))", bgColor: "#ECFDF5", icon: CheckCircle2 },
  { id: "cancelled", name: "Cancelled", color: "hsl(var(--destructive-ink))", bgColor: "#FEF2F2", icon: X },
];

const taskPriorities = [
  { id: "low", name: "Low", color: "hsl(var(--muted-foreground))", bgColor: "#F1F5F9", icon: Flag },
  { id: "medium", name: "Medium", color: "hsl(var(--info-ink))", bgColor: "#EFF6FF", icon: Flag },
  { id: "high", name: "High", color: "hsl(var(--warning-ink))", bgColor: "#FFFBEB", icon: Flag },
  { id: "urgent", name: "Urgent", color: "hsl(var(--destructive-ink))", bgColor: "#FEF2F2", icon: Flame },
];

const taskCategories: TaskCategory[] = [
  { id: "roof_inspection", name: "Roof Inspection", icon: ClipboardCheck, color: "hsl(var(--info-ink))" },
  { id: "roof_repair", name: "Roof Repair", icon: Settings, color: "hsl(var(--destructive-ink))" },
  { id: "roof_replacement", name: "Roof Replacement", icon: Upload, color: "hsl(var(--success-ink))" },
  { id: "gutters_fascia", name: "Gutters & Fascia", icon: ArrowDownRight, color: "hsl(var(--primary))" },
  { id: "insurance_claim", name: "Insurance Claim", icon: AlertTriangle, color: "hsl(var(--warning-ink))" },
  { id: "materials_delivery", name: "Materials & Delivery", icon: Inbox, color: "hsl(var(--primary))" },
  { id: "permits_paperwork", name: "Permits & Paperwork", icon: FolderOpen, color: "hsl(var(--muted-foreground))" },
  { id: "customer_follow_up", name: "Customer Follow-up", icon: MessageSquare, color: "hsl(var(--pink))" },
  { id: "other", name: "Other", icon: FolderOpen, color: "hsl(var(--primary))" },
];

const PROJECT_COLORS = ["#3B82F6", "#10B981", "#8B5CF6", "#F59E0B", "#EC4899", "#EF4444", "#5b4bd5", "#F97316"];
// Uncategorised tasks are "Other"; they used to all show "#roof inspection".
const DEFAULT_TASK_CATEGORY = "other";










// ============================================

// UTILITY FUNCTIONS
// ============================================

const formatDate = (date: Date): string => {
  return format(date, "MMM d, yyyy");
};

const formatShortDate = (date: Date): string => {
  return format(date, "MMM d");
};

const formatTime = (rawMinutes: number): string => {
  // Old records may hold a negative estimate; never show "-1h -30m".
  const minutes = Math.max(0, Math.round(rawMinutes || 0));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
};

const getStatusInfo = (statusId: string) => {
  return taskStatuses.find((s) => s.id === statusId) || taskStatuses[0];
};

const getPriorityInfo = (priorityId: string) => {
  return taskPriorities.find((p) => p.id === priorityId) || taskPriorities[0];
};

const getCategoryInfo = (categoryId: string) => {
  return taskCategories.find((c) => c.id === categoryId) || taskCategories[taskCategories.length - 1];
};

const isUuid = (value?: string) => (
  typeof value === "string"
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
);

const getProjectColor = (key?: string): string => {
  if (!key) {
    return "#8B5CF6";
  }

  const hash = [...key].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return PROJECT_COLORS[hash % PROJECT_COLORS.length];
};

const mapApiStatusToTaskStatus = (status?: string): Task["status"] => {
  switch (String(status || "").toUpperCase()) {
    case "IN_PROGRESS":
      return "in_progress";
    case "REVIEW":
      return "in_review";
    case "DONE":
    case "COMPLETED":
      return "completed";
    case "CANCELLED":
      return "cancelled";
    default:
      return "todo";
  }
};

const mapTaskStatusToApiStatus = (status?: Task["status"]): string => {
  switch (status) {
    case "in_progress":
      return "IN_PROGRESS";
    case "in_review":
      return "REVIEW";
    case "completed":
      return "DONE";
    case "cancelled":
      return "CANCELLED";
    default:
      return "TODO";
  }
};

const mapApiPriorityToTaskPriority = (priority?: string): Task["priority"] => {
  const normalized = String(priority || "").toUpperCase();
  if (normalized === "LOW" || normalized === "MEDIUM" || normalized === "HIGH" || normalized === "URGENT") {
    return normalized.toLowerCase() as Task["priority"];
  }

  return "medium";
};

const mapApiTaskToTask = (task: any): Task => ({
  id: String(task.id),
  title: task.title,
  description: task.description || "",
  status: mapApiStatusToTaskStatus(task.status),
  priority: mapApiPriorityToTaskPriority(task.priority),
  dueDate: task.dueDate ? new Date(task.dueDate) : undefined,
  startDate: task.startDate ? new Date(task.startDate) : undefined,
  completedDate: task.completedAt ? new Date(task.completedAt) : undefined,
  projectId: task.project?.id || undefined,
  project: task.project?.name || undefined,
  projectColor: getProjectColor(task.project?.id || task.project?.name || task.id),
  category: typeof task.category === "string" && task.category ? task.category : DEFAULT_TASK_CATEGORY,
  tags: Array.isArray(task.tags) ? task.tags : [],
  assignees: task.assignedTo
    ? [{
      id: String(task.assignedTo.id),
      name: `${task.assignedTo.user?.firstName || ""} ${task.assignedTo.user?.lastName || ""}`.trim() || "Unassigned",
      email: task.assignedTo.user?.email || "",
      avatar: task.assignedTo.user?.avatar || undefined,
    }]
    : [],
  subtasks: Array.isArray(task.subtasks)
    ? task.subtasks.map((subtask: any) => ({
      id: String(subtask.id),
      title: subtask.title,
      completed: Boolean(subtask.completed),
    }))
    : [],
  attachments: Number(task.attachmentCount || 0),
  comments: Number(task.commentCount || 0),
  isStarred: task.isStarred === true,
  isRecurring: task.isRecurring === true,
  estimatedTime: typeof task.estimatedTime === "number" ? task.estimatedTime : undefined,
  actualTime: typeof task.actualTime === "number" ? task.actualTime : undefined,
  createdBy: `${task.createdBy?.user?.firstName || ""} ${task.createdBy?.user?.lastName || ""}`.trim() || "System",
  createdAt: new Date(task.createdAt),
  updatedAt: task.updatedAt ? new Date(task.updatedAt) : undefined,
});

const buildTaskPayload = (data: Partial<Task>) => ({
  title: data.title,
  description: data.description || "",
  status: mapTaskStatusToApiStatus(data.status || "todo"),
  priority: String(data.priority || "medium").toUpperCase(),
  dueDate: data.dueDate ? data.dueDate.toISOString() : null,
  startDate: data.startDate ? data.startDate.toISOString() : null,
  assignedToId: data.assignees?.[0]?.id || null,
  projectId: data.projectId || null,
  estimatedHours: typeof data.estimatedTime === "number" ? data.estimatedTime / 60 : null,
  actualMinutes: typeof data.actualTime === "number" ? data.actualTime : null,
  category: data.category || DEFAULT_TASK_CATEGORY,
  tags: data.tags || [],
  subtasks: (data.subtasks || []).map((subtask) => ({
    ...(isUuid(subtask.id) ? { id: subtask.id } : {}),
    title: subtask.title,
    completed: Boolean(subtask.completed),
  })),
  isStarred: data.isStarred === true,
  isRecurring: data.isRecurring === true,
});

const getInitials = (name: string): string => {
  return name.split(" ").map((n) => n[0]).join("").toUpperCase();
};

const isOverdue = (task: Task): boolean => {
  if (!task.dueDate || task.status === "completed" || task.status === "cancelled") return false;
  return new Date(task.dueDate) < new Date();
};

const isDueToday = (task: Task): boolean => {
  if (!task.dueDate) return false;
  const today = new Date();
  const dueDate = new Date(task.dueDate);
  return (
    dueDate.getDate() === today.getDate() &&
    dueDate.getMonth() === today.getMonth() &&
    dueDate.getFullYear() === today.getFullYear()
  );
};

const isDueSoon = (task: Task): boolean => {
  if (!task.dueDate || isDueToday(task)) return false;
  const today = new Date();
  const dueDate = new Date(task.dueDate);
  const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays > 0 && diffDays <= 3;
};

const getSubtaskProgress = (subtasks?: SubTask[]): number => {
  if (!subtasks || subtasks.length === 0) return 0;
  const completed = subtasks.filter((st) => st.completed).length;
  return Math.round((completed / subtasks.length) * 100);
};

// ============================================
// PLANORA TEMPLATE PARTS (template Tasks page, roofing statuses)
// ============================================

type TplStatus = { id: Task["status"]; label: string; color: string; icon: string; tone: string };

/** Board columns, in workflow order. Archived (cancelled) tasks stay out of the page, as before. */
const BOARD_STATUSES: TplStatus[] = [
  { id: "todo", label: getStatusInfo("todo").name, color: "var(--blue)", icon: "note", tone: "blue" },
  { id: "in_progress", label: getStatusInfo("in_progress").name, color: "var(--accent)", icon: "clock", tone: "accent" },
  { id: "in_review", label: getStatusInfo("in_review").name, color: "var(--amber)", icon: "eye", tone: "amber" },
  { id: "completed", label: getStatusInfo("completed").name, color: "var(--green)", icon: "checkCircle", tone: "green" },
];
const ARCHIVED_STATUS: TplStatus = { id: "cancelled", label: getStatusInfo("cancelled").name, color: "var(--red)", icon: "archive", tone: "red" };
const tplStatusOf = (id: Task["status"]) => [...BOARD_STATUSES, ARCHIVED_STATUS].find((s) => s.id === id) ?? BOARD_STATUSES[0];

const PRIORITY_TONE: Record<Task["priority"], string> = { urgent: "red", high: "red", medium: "amber", low: "blue" };
const TaskPriority = ({ value }: { value: Task["priority"] }) => (
  <Chip tone={PRIORITY_TONE[value] ?? "muted"} className={cx("priority", value === "urgent" && "urgent")}>
    {getPriorityInfo(value).name}
  </Chip>
);

type TaskView = "board" | "list" | "grid";
const VIEWS: { value: TaskView; label: string; icon: string }[] = [
  { value: "board", label: "Board", icon: "board" },
  { value: "list", label: "List", icon: "list" },
  { value: "grid", label: "Grid", icon: "grid" },
];

type TaskSort = "dueDate" | "priority" | "created" | "title";
const SORTS: { value: TaskSort; label: string; icon: string }[] = [
  { value: "dueDate", label: "Due Date", icon: "calendar" },
  { value: "priority", label: "Priority", icon: "flag" },
  { value: "created", label: "Created Date", icon: "clock" },
  { value: "title", label: "Title", icon: "sort" },
];

type TaskFilter = "all" | "today" | "upcoming" | "overdue" | "starred" | "done";

const taskProgress = (t: Task) =>
  t.subtasks && t.subtasks.length ? getSubtaskProgress(t.subtasks) : t.status === "completed" ? 100 : 0;
const taskPeople = (t: Task) => (t.assignees || []).map((a) => ({ id: a.id, name: a.name, hue: hueOf(a.name) }));
const taskTag = (t: Task) => (t.tags && t.tags[0])
  || (t.category && t.category !== DEFAULT_TASK_CATEGORY ? getCategoryInfo(t.category).name.toLowerCase() : "");

type MenuEntry = string | { label: string; icon: string; tone?: string; run: () => void };
type TaskActions = {
  open: (t: Task) => void;
  complete: (t: Task) => void;
  menu: (t: Task) => MenuEntry[];
};

/* ---------------- summary (five compact cards) ---------------- */
function Summary({ tasks, overdue, today }: { tasks: Task[]; overdue: number; today: number }) {
  const total = tasks.length || 1;
  const done = tasks.filter((t) => t.status === "completed").length;
  const stats = [
    ...BOARD_STATUSES.filter((s) => s.id !== "completed").map((s) => ({ id: s.id as string, label: s.label, icon: s.icon, color: s.color, value: tasks.filter((t) => t.status === s.id).length })),
    { id: "overdue", label: "Overdue", icon: "flag", color: "var(--red)", value: overdue },
  ];
  return (
    <section className="tsum tk-summary" aria-label="Task summary">
      <Card className="tsum-main tk-stat-card" d={0} data-testid="task-stat-progress">
        <Ring className="" value={done / total} size={64} stroke={7} color="var(--green)">
          <strong className="tsum-pct">
            <CountUp value={Math.round((done / total) * 100)} format={(n: number) => `${Math.round(n)}%`} />
          </strong>
        </Ring>
        <div className="tsum-text rv" style={{ "--i": 0 } as React.CSSProperties}>
          <span className="eyebrow">Total Tasks · {tasks.length}</span>
          <h3>
            {done} of {tasks.length} completed
          </h3>
          <p>
            {today ? `${today} due today` : "Nothing else due today"}
            {overdue ? ` · ${overdue} overdue` : ""}
          </p>
        </div>
      </Card>
      {stats.map((s, i) => (
        <Card
          key={s.id}
          className={cx("tstat tk-stat-card", s.id === "overdue" && s.value && "alert")}
          d={70 + i * 70}
          style={{ "--tc": s.color } as React.CSSProperties}
          data-testid={`task-stat-${s.id}`}
        >
          <span className="tstat-ic rv" style={{ "--i": 0 } as React.CSSProperties}>
            <Icon name={s.icon} size={17} stroke={2} />
          </span>
          <span className="tstat-text">
            <strong className="rv" style={{ "--i": 1 } as React.CSSProperties}>
              <CountUp value={s.value} delay={i * 80} />
            </strong>
            <small className="rv" style={{ "--i": 2 } as React.CSSProperties}>
              {s.label}
            </small>
          </span>
          <TplProgress value={(s.value / total) * 100} color={s.color} thin />
        </Card>
      ))}
    </section>
  );
}

/* ---------------- a task card (board + grid) ---------------- */
function TplTaskCard({ t, i, now, hl, isNew, dragging, draggable, onDragStart, onDragEnd, actions }: {
  t: Task; i: number; now: number; hl: boolean; isNew: boolean; dragging: boolean; draggable: boolean;
  onDragStart: (id: string) => void; onDragEnd: () => void; actions: TaskActions;
}) {
  const done = t.status === "completed";
  const due = t.dueDate ? t.dueDate.getTime() : null;
  const late = isOverdue(t);
  const progress = taskProgress(t);
  return (
    <article
      id={`task-${t.id}`}
      className={cx("tcard", done && "done", hl && "hl", isNew && "is-new", dragging && "is-drag")}
      style={{ "--i": i } as React.CSSProperties}
      draggable={draggable}
      tabIndex={0}
      aria-label={t.title}
      onClick={() => actions.open(t)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === "Enter") actions.open(t);
      }}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", t.id);
        onDragStart(t.id);
      }}
      onDragEnd={onDragEnd}
    >
      <div className="tcard-top">
        {taskTag(t) ? (
          <Chip tone="muted" className="sm">
            #{taskTag(t)}
          </Chip>
        ) : null}
        <TaskPriority value={t.priority} />
        <span className="grow" />
        {t.isRecurring ? (
          <span className="tcard-flag" aria-label="Recurring task" title="Recurring">
            <Icon name="replay" size={15} stroke={2} />
          </span>
        ) : null}
        {t.isStarred ? (
          <span className="tcard-star" aria-label="Starred" title="Starred">
            <Icon name="star" size={15} stroke={2} />
          </span>
        ) : null}
        <span onClick={(e) => e.stopPropagation()}>
          <Menu icon="dotsV" size={18} label={`More actions for ${t.title}`} items={actions.menu(t)} />
        </span>
      </div>
      <div className="tcard-title" onClick={(e) => e.stopPropagation()}>
        <TplCheckbox checked={done} onChange={() => actions.complete(t)} label={`Mark ${t.title} as ${done ? "incomplete" : "complete"}`} />
        <strong onClick={() => actions.open(t)}>{t.title}</strong>
      </div>
      {t.project ? (
        <span className="tcard-deal" title={`Job: ${t.project}`}>
          <Icon name="briefcase" size={13} /> {t.project}
        </span>
      ) : null}
      <div className={cx("tcard-due", late && "late")}>
        <Icon name={late ? "flag" : "calendar"} size={13} />
        {due == null ? "No due date" : done ? `Done · ${dateShort(due)}` : `${late ? "Overdue" : until(due, now)} · ${dateShort(due)}`}
        {typeof t.estimatedTime === "number" ? (
          <span className="tcard-est">
            <Icon name="clock" size={13} /> {formatTime(t.estimatedTime)}
          </span>
        ) : null}
      </div>
      <div className="tcard-prog">
        <TplProgress value={progress} color={done ? "var(--green)" : progress >= 60 ? "var(--accent)" : "var(--accent-2)"} thin />
        <span>{progress}%</span>
      </div>
      <div className="tcard-foot">
        <AvatarStack people={taskPeople(t)} size={26} max={3} />
        <span className="tcard-counts">
          {t.subtasks && t.subtasks.length ? (
            <span title="Subtasks">
              <Icon name="checkCircle" size={13} /> {t.subtasks.filter((st) => st.completed).length}/{t.subtasks.length}
            </span>
          ) : null}
          <span title="Comments">
            <Icon name="comment" size={13} /> {t.comments ?? 0}
          </span>
          <span title="Attachments">
            <Icon name="paperclip" size={13} /> {t.attachments ?? 0}
          </span>
        </span>
      </div>
    </article>
  );
}

function TplBoard({ rows, now, hl, initial, actions, loading, onAdd, onMove }: {
  rows: Task[]; now: number; hl: string | null; initial: Set<string> | null; actions: TaskActions; loading: boolean;
  onAdd: (status: Task["status"]) => void; onMove: (id: string, status: Task["status"]) => void;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const end = () => {
    setDrag(null);
    setOver(null);
  };
  return (
    <div className="tboard" data-testid="tasks-board">
      {BOARD_STATUSES.map((s, ci) => {
        const items = rows.filter((t) => t.status === s.id);
        return (
          <Card
            key={s.id}
            className={cx("tcol", over === s.id && "over", drag && "armed")}
            d={300 + ci * 80}
            style={{ "--sc": s.color } as React.CSSProperties}
            onDragOver={(e: React.DragEvent) => {
              if (!drag) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (over !== s.id) setOver(s.id);
            }}
            onDragLeave={(e: React.DragEvent<HTMLElement>) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === s.id ? null : o));
            }}
            onDrop={(e: React.DragEvent) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain") || drag;
              end();
              if (id) onMove(id, s.id);
            }}
          >
            <header className="tcol-head rv" style={{ "--i": 0 } as React.CSSProperties}>
              <span className="tcol-name">
                <i />
                {s.label}
                <em>{items.length}</em>
              </span>
              <button type="button" className="icon-btn sm" onClick={() => onAdd(s.id)} aria-label={`Add task to ${s.label}`} data-tip="Add task">
                <Icon name="plus" size={16} stroke={2.4} />
              </button>
            </header>
            <div className="tcol-body">
              {items.map((t, i) => (
                <TplTaskCard
                  key={t.id}
                  t={t}
                  i={i}
                  now={now}
                  hl={hl === t.id}
                  isNew={initial ? !initial.has(t.id) : false}
                  dragging={drag === t.id}
                  draggable
                  onDragStart={setDrag}
                  onDragEnd={end}
                  actions={actions}
                />
              ))}
              {!items.length ? (
                <div className="tcol-empty">
                  <Icon name={loading ? "refresh" : s.icon} size={18} />
                  {loading ? "Loading tasks..." : drag ? "Drop here" : "No tasks"}
                </div>
              ) : null}
              {drag && over === s.id && items.length ? <div className="tcol-drop">Drop to move to {s.label}</div> : null}
            </div>
            <button type="button" className="tcol-add" onClick={() => onAdd(s.id)}>
              <Icon name="plus" size={15} stroke={2.4} /> New task
            </button>
          </Card>
        );
      })}
    </div>
  );
}

const TasksEmpty = ({ loading }: { loading: boolean }) => (
  <Card className="tlist" d={300}>
    {loading ? <Empty icon="refresh" title="Loading tasks..." /> : <Empty icon="checkCircle" title="No tasks found" body="Try adjusting your filters or create a new task" />}
  </Card>
);

/** Lists render a page of tasks at a time ("Show more"), so 450+ tasks never build one 24,000px table. */
const TASK_PAGE = 50;
function usePagedTasks(rows: Task[], hl: string | null) {
  const [limit, setLimit] = useState(TASK_PAGE);
  // A new filter, tab or search starts again at the first page.
  useEffect(() => setLimit(TASK_PAGE), [rows.length]);
  // A linked task (?task=...) must be on screen to be highlighted.
  const hlIndex = hl ? rows.findIndex((t) => t.id === hl) : -1;
  const shown = Math.max(limit, hlIndex + 1);
  return { visible: rows.slice(0, shown), more: rows.length - shown, showMore: () => setLimit(shown + TASK_PAGE) };
}

function ShowMoreTasks({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="tl-more">
      <span>Showing {shown} of {total} tasks</span>
      <button type="button" className="btn outline sm" onClick={onMore}>
        Show {Math.min(TASK_PAGE, total - shown)} more
      </button>
    </div>
  );
}

function TplGrid({ rows, now, hl, initial, actions, loading }: {
  rows: Task[]; now: number; hl: string | null; initial: Set<string> | null; actions: TaskActions; loading: boolean;
}) {
  const { visible, showMore } = usePagedTasks(rows, hl);
  if (loading || !rows.length) return <TasksEmpty loading={loading} />;
  return (
    <>
    <div className="tgrid" data-testid="tasks-grid">
      {visible.map((t, i) => (
        <TplTaskCard
          key={t.id}
          t={t}
          i={i}
          now={now}
          hl={hl === t.id}
          isNew={initial ? !initial.has(t.id) : false}
          dragging={false}
          draggable={false}
          onDragStart={() => undefined}
          onDragEnd={() => undefined}
          actions={actions}
        />
      ))}
    </div>
    <ShowMoreTasks shown={visible.length} total={rows.length} onMore={showMore} />
    </>
  );
}

function TplList({ rows, now, hl, actions, loading }: { rows: Task[]; now: number; hl: string | null; actions: TaskActions; loading: boolean }) {
  const { visible, showMore } = usePagedTasks(rows, hl);
  if (loading || !rows.length) return <TasksEmpty loading={loading} />;
  return (
    <Card className="tlist" d={300}>
      <div className="table-wrap">
        <table className="table tasks-table" data-testid="tasks-table">
          <thead>
            <tr>
              <th className="col-check"><span className="sr-only">Complete</span></th>
              <th>Task</th>
              <th className="hide-sm">Status</th>
              <th className="hide-sm">Priority</th>
              <th className="hide-sm">Due</th>
              <th className="hide-md">Progress</th>
              <th className="hide-sm">Assignees</th>
              <th className="col-menu"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((t, i) => {
              const done = t.status === "completed";
              const late = isOverdue(t);
              const due = t.dueDate ? t.dueDate.getTime() : null;
              const status = tplStatusOf(t.status);
              const progress = taskProgress(t);
              return (
                <tr
                  key={t.id}
                  id={`task-${t.id}`}
                  className={cx("tl-row", done && "is-done", hl === t.id && "hl")}
                  style={{ "--i": i } as React.CSSProperties}
                  tabIndex={0}
                  onClick={() => actions.open(t)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") actions.open(t); }}
                >
                  <td className="col-check" onClick={(e) => e.stopPropagation()}>
                    <TplCheckbox checked={done} onChange={() => actions.complete(t)} label={`Mark ${t.title} as ${done ? "incomplete" : "complete"}`} />
                  </td>
                  <td>
                    <span className="tl-title">
                      <strong>
                        {t.isStarred ? <Icon name="star" size={13} stroke={2} className="tl-star" /> : null}
                        {t.title}
                      </strong>
                      <small>
                        {taskTag(t) ? `#${taskTag(t)}` : ""}
                        {typeof t.estimatedTime === "number" ? `${taskTag(t) ? " · " : ""}${formatTime(t.estimatedTime)}` : ""}
                        {t.isRecurring ? " · Recurring" : ""}
                      </small>
                      {t.project ? (
                        <span className="tl-job" title={`Job: ${t.project}`}>
                          <Icon name="briefcase" size={12} /> {t.project}
                        </span>
                      ) : null}
                      {/* Phones: the Status, Priority, Due and Assignee columns are hidden, so show them under the title. */}
                      <span className="tl-meta">
                        <Chip tone={late ? "red" : status.tone} dot>
                          {late ? "Overdue" : status.label}
                        </Chip>
                        <TaskPriority value={t.priority} />
                        {due == null ? null : <span className={cx("tl-meta-due", late && "late")}>Due {dateShort(due)}</span>}
                        {t.assignees?.length ? <span className="tl-meta-who">{t.assignees.map((a) => a.name).join(", ")}</span> : null}
                      </span>
                    </span>
                  </td>
                  <td className="hide-sm">
                    <Chip tone={late ? "red" : status.tone} dot>
                      {late ? "Overdue" : status.label}
                    </Chip>
                  </td>
                  <td className="hide-sm">
                    <TaskPriority value={t.priority} />
                  </td>
                  <td className={cx("tl-due hide-sm", late && "late")}>
                    {due == null ? "No due date" : done ? dateShort(due) : late ? "Overdue" : until(due, now)}
                    {due == null ? null : <small>{dateShort(due)}</small>}
                  </td>
                  <td className="hide-md">
                    <span className="tl-prog">
                      <TplProgress value={progress} color={done ? "var(--green)" : undefined} thin />
                      <b>{progress}%</b>
                    </span>
                  </td>
                  <td className="hide-sm">
                    <AvatarStack people={taskPeople(t)} size={26} max={3} />
                  </td>
                  <td className="col-menu" onClick={(e) => e.stopPropagation()}>
                    <Menu icon="dotsV" size={18} label={`More actions for ${t.title}`} items={actions.menu(t)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ShowMoreTasks shown={visible.length} total={rows.length} onMore={showMore} />
    </Card>
  );
}

/** "Filters" button: status, category, job, sort and the completed toggle (the old sidebar + tabs). */
function FiltersPopover({
  status, onStatus, category, onCategory, project, onProject, projects, onCreateProject, sortBy, onSortBy, sortOrder, onSortOrder, showCompleted, onShowCompleted,
}: {
  status: string; onStatus: (v: string) => void; category: string; onCategory: (v: string) => void; project: string; onProject: (v: string) => void;
  projects: Project[]; onCreateProject: () => void; sortBy: TaskSort; onSortBy: (v: TaskSort) => void; sortOrder: "asc" | "desc"; onSortOrder: (v: "asc" | "desc") => void;
  showCompleted: boolean; onShowCompleted: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = React.useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const active = [status !== "all", category !== "", project !== "", !showCompleted].filter(Boolean).length;
  return (
    <>
      <button ref={anchor} type="button" className={cx("btn", "outline", open && "on")} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} data-testid="tasks-filters">
        <Icon name="sliders" size={16} /> Filters
        {active ? <span className="badge">{active}</span> : null}
      </button>
      <TplPopover open={open} onClose={close} anchor={anchor} width={290} className="tfilters-pop">
        <p className="pop-label">Status</p>
        <MenuItem icon="layers" active={status === "all"} onClick={() => onStatus("all")}>All statuses</MenuItem>
        {BOARD_STATUSES.map((s) => (
          <MenuItem key={s.id} icon={s.icon} active={status === s.id} onClick={() => onStatus(s.id)}>
            {s.label}
          </MenuItem>
        ))}
        <hr />
        <p className="pop-label">Category</p>
        <MenuItem icon="tag" active={category === ""} onClick={() => onCategory("")}>All categories</MenuItem>
        {taskCategories.map((c) => (
          <MenuItem key={c.id} icon="tag" active={category === c.id} onClick={() => onCategory(c.id)}>
            {c.name}
          </MenuItem>
        ))}
        <hr />
        <p className="pop-label">Projects</p>
        <MenuItem icon="briefcase" active={project === ""} onClick={() => onProject("")}>All projects</MenuItem>
        {projects.map((p) => (
          <MenuItem key={p.id} icon="briefcase" active={project === p.id} onClick={() => onProject(p.id)}>
            {p.name}
            {p.taskCount ? ` (${p.taskCount})` : ""}
          </MenuItem>
        ))}
        <MenuItem icon="plus" onClick={() => { close(); onCreateProject(); }}>New project</MenuItem>
        <hr />
        <p className="pop-label">Sort by</p>
        {SORTS.map((s) => (
          <MenuItem key={s.value} icon={s.icon} active={sortBy === s.value} onClick={() => onSortBy(s.value)}>
            {s.label}
          </MenuItem>
        ))}
        <MenuItem icon={sortOrder === "asc" ? "arrowUp" : "arrowDown"} onClick={() => onSortOrder(sortOrder === "asc" ? "desc" : "asc")}>
          {sortOrder === "asc" ? "Ascending" : "Descending"}
        </MenuItem>
        <hr />
        <MenuItem icon="checkCircle" active={showCompleted} onClick={() => onShowCompleted(!showCompleted)}>
          Show Completed
        </MenuItem>
      </TplPopover>
    </>
  );
}

/** "Insights" button: the AI suggestion and weekly focus time (the old right column). */
function InsightsPopover({ suggested, focusHours, focusPercent, onAccept, onReschedule }: {
  suggested?: Task; focusHours: number; focusPercent: number; onAccept: () => void; onReschedule: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = React.useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={anchor} type="button" className={cx("btn", open && "on")} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}>
        <Icon name="sparkle" size={16} /> Insights
        {suggested ? <span className="badge">1</span> : null}
      </button>
      <TplPopover open={open} onClose={close} anchor={anchor} width={320} className="tins-pop">
        <div className="pop-head">
          <strong>AI Suggestions</strong>
          <Chip tone="accent" className="sm">AI</Chip>
        </div>
        <p className="tins-text">
          {suggested
            ? `“${suggested.title}” is overdue. Review it or choose a new due date.`
            : `You have ${focusHours.toFixed(1)}h of focus time available this week. Schedule deep work sessions.`}
        </p>
        <div className="tins-actions">
          <button type="button" className="btn accent sm" onClick={() => { close(); onAccept(); }}>Accept</button>
          <button type="button" className="btn sm" onClick={() => { close(); onReschedule(); }}>Reschedule</button>
        </div>
        <hr />
        <p className="pop-label">Focus Time</p>
        <div className="tins-focus">
          <Ring className="" value={focusPercent / 100} size={58} stroke={6} color="var(--green)">
            <strong className="tins-pct">{focusPercent}%</strong>
          </Ring>
          <div>
            <strong>{focusHours.toFixed(1)}h</strong> / 10h
            <small>available this week</small>
          </div>
        </div>
      </TplPopover>
    </>
  );
}

// ============================================
// TASK FORM DIALOG
// ============================================

const TaskFormDialog = ({
  isOpen,
  onClose,
  task,
  onSubmit,
  projects = [],
  initialStatus,
}: {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  onSubmit: (data: Partial<Task>) => boolean | Promise<boolean>;
  projects?: Project[];
  /** Board column "Add task" pre-selects that column's status. */
  initialStatus?: Task["status"];
}) => {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    status: "todo" as Task["status"],
    priority: "medium" as Task["priority"],
    category: DEFAULT_TASK_CATEGORY,
    project: "none",
    dueDate: undefined as Date | undefined,
    estimatedTime: "",
    tags: "",
    isRecurring: false,
  });
  const [selectedAssignees, setSelectedAssignees] = useState<Assignee[]>([]);
  const [subtasks, setSubtasks] = useState<SubTask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [availableUsers, setAvailableUsers] = useState<Assignee[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Fetch team members from API
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const fetchUsers = async () => {
      setLoadingUsers(true);
      try {
        const data = await getUsers();
        if (!cancelled) {
          setAvailableUsers(
            data
              .map((u: any) => ({
              id: String(u.employeeId || ""),
              name: u.fullName || `${u.firstName || ""} ${u.lastName || ""}`.trim() || "Unknown",
              email: u.email || "",
              avatar: u.avatar || "",
            }))
              .filter((user) => user.id)
          );
        }
      } catch {
        // silently fail — just no users to pick from
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    };
    fetchUsers();
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (task) {
      setFormData({
        title: task.title,
        description: task.description || "",
        status: task.status,
        priority: task.priority,
        category: task.category,
        project: task.projectId || "none",
        dueDate: task.dueDate,
        estimatedTime: task.estimatedTime?.toString() || "",
        tags: task.tags?.join(", ") || "",
        isRecurring: task.isRecurring,
      });
      setSelectedAssignees(task.assignees || []);
      setSubtasks(task.subtasks || []);
    } else {
      setFormData({
        title: "",
        description: "",
        status: initialStatus || "todo",
        priority: "medium",
        category: DEFAULT_TASK_CATEGORY,
        project: "none",
        dueDate: undefined,
        estimatedTime: "",
        tags: "",
        isRecurring: false,
      });
      setSelectedAssignees([]);
      setSubtasks([]);
    }
  }, [task, isOpen, initialStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    const selectedProject = formData.project !== "none" ? projects.find((p) => p.id === formData.project) : undefined;

    const didSave = await onSubmit({
      title: formData.title,
      description: formData.description,
      status: formData.status,
      priority: formData.priority,
      category: formData.category,
      projectId: selectedProject?.id,
      project: selectedProject?.name,
      projectColor: selectedProject?.color,
      dueDate: formData.dueDate,
      estimatedTime: formData.estimatedTime && parseInt(formData.estimatedTime, 10) > 0 ? parseInt(formData.estimatedTime, 10) : undefined,
      tags: formData.tags.split(",").map((t) => t.trim()).filter((t) => t),
      assignees: selectedAssignees,
      subtasks,
      isRecurring: formData.isRecurring,
    });

    if (didSave) {
      onClose();
    }
  };

  const addSubtask = () => {
    if (!newSubtask.trim()) return;
    setSubtasks([...subtasks, { id: `st_${Date.now()}`, title: newSubtask, completed: false }]);
    setNewSubtask("");
  };

  const removeSubtask = (id: string) => {
    setSubtasks(subtasks.filter((st) => st.id !== id));
  };

  const toggleSubtask = (id: string) => {
    setSubtasks(subtasks.map((st) => st.id === id ? { ...st, completed: !st.completed } : st));
  };

  const toggleAssignee = (assignee: Assignee) => {
    setSelectedAssignees((prev) =>
      prev.find((a) => a.id === assignee.id)
        ? prev.filter((a) => a.id !== assignee.id)
        : [assignee]
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
            <div className="zf-header">
              <div className="zf-header-icon">
                <CheckSquare size={20} />
              </div>
              <DialogHeader className="zf-header-text">
                <DialogTitle className="zf-header-title">
                  {task ? "Edit Task" : "Create Task"}
                </DialogTitle>
                <DialogDescription className="zf-header-desc">
                  {task ? "Update task details, assignment and schedule" : "Add a new task, assign teammates and track progress"}
                </DialogDescription>
              </DialogHeader>
            </div>

        <form onSubmit={handleSubmit} className="zf-body space-y-5">
          {/* Title */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Task Title <span className="text-red-500">*</span>
            </Label>
            <Input
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Enter task title"
              required
              className="h-11 rounded-md"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Description</Label>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Add task description..."
              rows={3}
              className="rounded-md resize-none"
            />
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(val) => setFormData({ ...formData, status: val as Task["status"] })}
              >
                <SelectTrigger className="h-11 rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {taskStatuses.map((status) => (
                    <SelectItem key={status.id} value={status.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <status.icon size={14} style={{ color: status.color }} />
                        {status.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Priority</Label>
              <Select
                value={formData.priority}
                onValueChange={(val) => setFormData({ ...formData, priority: val as Task["priority"] })}
              >
                <SelectTrigger className="h-11 rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {taskPriorities.map((priority) => (
                    <SelectItem key={priority.id} value={priority.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <Flag size={14} style={{ color: priority.color }} />
                        {priority.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Project & Category */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Project</Label>
              <Select
                value={formData.project}
                onValueChange={(val) => setFormData({ ...formData, project: val })}
              >
                <SelectTrigger className="h-11 rounded-md">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="none" className="rounded-md">No Project</SelectItem>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: project.color }}
                        />
                        {project.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Category</Label>
              <Select
                value={formData.category}
                onValueChange={(val) => setFormData({ ...formData, category: val })}
              >
                <SelectTrigger className="h-11 rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {taskCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <category.icon size={14} style={{ color: category.color }} />
                        {category.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Due Date & Estimated Time */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Due Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "h-11 w-full justify-start text-left font-normal rounded-md",
                      !formData.dueDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon size={16} className="mr-2" />
                    {formData.dueDate ? format(formData.dueDate, "PPP") : "Select date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-md" align="start">
                  <Calendar
                    mode="single"
                    selected={formData.dueDate}
                    onSelect={(date) => setFormData({ ...formData, dueDate: date })}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Estimated Time (minutes)</Label>
              <div className="relative">
                <Clock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={formData.estimatedTime}
                  onChange={(e) => setFormData({ ...formData, estimatedTime: e.target.value.replace(/^-/, "") })}
                  placeholder="e.g., 120"
                  className="h-11 pl-10 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Assignees */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Assignees</Label>
            <div className="border border-[rgba(15,23,42,0.06)] rounded-md p-3">
              {/* Selected Assignees */}
              {selectedAssignees.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {selectedAssignees.map((assignee) => (
                    <div
                      key={assignee.id}
                      className="flex items-center gap-2 px-2 py-1 bg-primary/10 rounded-md"
                    >
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={assignee.avatar} />
                        <AvatarFallback className="text-xs">
                          {getInitials(assignee.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm text-foreground">{assignee.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleAssignee(assignee)}
                        className="text-ink-2 hover:text-red-500"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Search input */}
              <div className="relative mb-2">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={assigneeSearch}
                  onChange={(e) => setAssigneeSearch(e.target.value)}
                  placeholder="Search team members..."
                  className="w-full h-8 pl-8 pr-3 rounded-md bg-soft border border-[rgba(15,23,42,0.06)] text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/30 transition-colors"
                />
              </div>

              {/* Available Members List */}
              <div className="max-h-[160px] overflow-y-auto space-y-0.5">
                {loadingUsers ? (
                  <div className="flex items-center justify-center py-4">
                    <RefreshCw size={14} className="animate-spin text-muted-foreground mr-2" />
                    <span className="text-xs text-muted-foreground">Loading team members...</span>
                  </div>
                ) : (() => {
                  const filtered = availableUsers.filter(
                    (u) =>
                      u.name.toLowerCase().includes(assigneeSearch.toLowerCase()) ||
                      u.email.toLowerCase().includes(assigneeSearch.toLowerCase())
                  );
                  if (filtered.length === 0) {
                    return (
                      <div className="text-xs text-muted-foreground py-3 text-center">
                        {availableUsers.length === 0 ? "No team members found" : "No matching members"}
                      </div>
                    );
                  }
                  return filtered.map((user) => {
                    const isSelected = selectedAssignees.some((a) => a.id === user.id);
                    return (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => toggleAssignee(user)}
                        className={cn(
                          "flex items-center gap-3 w-full px-2.5 py-2 rounded-md text-left transition-colors",
                          isSelected
                            ? "bg-primary/8 border border-primary/20"
                            : "hover:bg-soft border border-transparent"
                        )}
                      >
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={user.avatar} />
                          <AvatarFallback className="text-[10px] bg-slate-100">
                            {getInitials(user.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
                        </div>
                        {isSelected && (
                          <CheckCircle2 size={16} className="text-primary flex-shrink-0" />
                        )}
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>

          {/* Subtasks */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Subtasks</Label>
            <div className="border border-[rgba(15,23,42,0.06)] rounded-md p-3">
              {/* Existing Subtasks */}
              {subtasks.length > 0 && (
                <div className="space-y-2 mb-3">
                  {subtasks.map((subtask) => (
                    <div
                      key={subtask.id}
                      className="flex items-center gap-3 p-2 bg-soft rounded-md"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSubtask(subtask.id)}
                        className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-all",
                          subtask.completed
                            ? "bg-green-500 border-green-500 text-foreground"
                            : "border-slate-300"
                        )}
                      >
                        {subtask.completed && <Check size={10} />}
                      </button>
                      <span
                        className={cn(
                          "flex-1 text-sm",
                          subtask.completed && "line-through text-ink-2"
                        )}
                      >
                        {subtask.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSubtask(subtask.id)}
                        className="text-ink-2 hover:text-red-500"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add New Subtask */}
              <div className="flex items-center gap-2">
                <Input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a subtask..."
                  className="h-9 rounded-md"
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSubtask();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addSubtask}
                  className="rounded-md"
                >
                  <Plus size={14} />
                </Button>
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Tags</Label>
            <div className="relative">
              <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                placeholder="Enter tags separated by commas"
                className="h-11 pl-10 rounded-md"
              />
            </div>
          </div>

          {/* Recurring Toggle */}
          <div className="flex items-center justify-between p-3 bg-soft rounded-md">
            <div className="flex items-center gap-3">
              <Repeat size={18} className="text-muted-foreground" />
              <div>
                <span className="font-medium text-foreground">Recurring Task</span>
                <p className="text-xs text-muted-foreground">This task repeats on a schedule</p>
              </div>
            </div>
            <Switch
              checked={formData.isRecurring}
              onCheckedChange={(checked) => setFormData({ ...formData, isRecurring: checked })}
              className="data-[state=checked]:bg-primary"
            />
          </div>

          <DialogFooter className="zf-footer">
            <Button type="button" variant="outline" onClick={onClose} className="zf-btn zf-btn-secondary">
              Cancel
            </Button>
            <Button
              type="submit"
              data-testid="demo-submit-task"
              disabled={!formData.title.trim()}
              className="zf-btn zf-btn-primary"
            >
              {task ? (
                <>
                  <Check size={16} className="mr-2" /> Update Task
                </>
              ) : (
                <>
                  <Plus size={16} className="mr-2" /> Create Task
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="task" size={210} />
            <div className="zf-illus-caption">
              <strong>Organize the work</strong>
              <span>Assign teammates, set priorities and keep every task on track.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// TASK DETAILS DIALOG
// ============================================

const TaskDetailsDialog = ({
  isOpen,
  onClose,
  task,
  onEdit,
  onDelete,
  onToggleComplete,
  onToggleStar,
  onToggleSubtask,
  canUpdate = true,
  canDelete = true,
}: {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  onEdit: () => void;
  onDelete: () => void;
  onToggleComplete: () => void;
  onToggleStar: () => void;
  onToggleSubtask: (subtaskId: string) => void;
  canUpdate?: boolean;
  canDelete?: boolean;
}) => {
  if (!task) return null;

  const statusInfo = getStatusInfo(task.status);
  const priorityInfo = getPriorityInfo(task.priority);
  const categoryInfo = getCategoryInfo(task.category);
  const CategoryIcon = categoryInfo.icon;
  const StatusIcon = statusInfo.icon;
  const subtaskProgress = getSubtaskProgress(task.subtasks);
  const overdue = isOverdue(task);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog sm:max-w-[880px] p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
            <div className="zf-header">
              <button
                onClick={onToggleComplete}
                aria-label={task.status === "completed" ? "Mark task incomplete" : "Complete task"}
                disabled={!canUpdate}
                className={cn(
                  "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all",
                  task.status === "completed"
                    ? "bg-green-500 border-green-500 text-white"
                    : canUpdate
                      ? "border-slate-300 hover:border-primary"
                      : "border-slate-300 cursor-default"
                )}
              >
                {task.status === "completed" && <Check size={14} />}
              </button>
              <div className="zf-header-icon">
                <CategoryIcon size={20} />
              </div>
              <DialogHeader className="zf-header-text">
                <DialogTitle
                  className={cn(
                    "zf-header-title",
                    task.status === "completed" && "line-through opacity-60"
                  )}
                >
                  {task.title}
                </DialogTitle>
                <DialogDescription className="zf-header-desc">
                  {categoryInfo.name}
                </DialogDescription>
              </DialogHeader>
              <div className="zf-header-badges">
                <span
                  className={cn(
                    "zf-badge",
                    task.status === "completed"
                      ? "tone-green"
                      : task.status === "in_progress"
                        ? "tone-blue"
                        : "tone-amber"
                  )}
                >
                  <StatusIcon size={11} />
                  {statusInfo.name}
                </span>
                <span
                  className={cn(
                    "zf-badge",
                    task.priority === "high"
                      ? "tone-red"
                      : task.priority === "medium"
                        ? "tone-amber"
                        : "tone-cyan"
                  )}
                >
                  <Flag size={11} />
                  {priorityInfo.name}
                </span>
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={onToggleStar}
                    className="zf-star-btn"
                    aria-label={task.isStarred ? "Unstar task" : "Star task"}
                  >
                    {task.isStarred ? (
                      <Star size={18} className="text-yellow-500 fill-yellow-500" />
                    ) : (
                      <Star size={18} />
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="zf-body">
              {/* Description */}
              {task.description && (
                <div className="zf-detail-note">
                  <p className="zf-detail-title">Description</p>
                  <p className="zf-detail-sub whitespace-pre-wrap">{task.description}</p>
                </div>
              )}

              {/* Project */}
              {task.project && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <span className="zf-dot" style={{ backgroundColor: task.projectColor }} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Project</p>
                    <p className="zf-detail-sub">{task.project}</p>
                  </div>
                </div>
              )}

              {/* Category */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-cyan">
                  <CategoryIcon size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Category</p>
                  <p className="zf-detail-sub">{categoryInfo.name}</p>
                </div>
              </div>

              {/* Due Date */}
              {task.dueDate && (
                <div className="zf-detail-row">
                  <span className={cn("zf-detail-chip", overdue ? "tone-red" : "tone-amber")}>
                    <CalendarIcon size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Due Date</p>
                    <p className={cn("zf-detail-sub", overdue && "tone-red-text")}>
                      {formatDate(task.dueDate)}
                      {overdue && " (Overdue)"}
                    </p>
                  </div>
                </div>
              )}

              {/* Estimated Time */}
              {task.estimatedTime && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-blue">
                    <Clock size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Estimated Time</p>
                    <p className="zf-detail-sub">
                      {formatTime(task.estimatedTime)}
                      {task.actualTime && ` (${formatTime(task.actualTime)} spent)`}
                    </p>
                  </div>
                </div>
              )}

              {/* Assignees */}
              {task.assignees && task.assignees.length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-cyan">
                    <Users size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Assignees ({task.assignees.length})</p>
                    <div className="zf-detail-list">
                      {task.assignees.map((assignee) => (
                        <div key={assignee.id} className="zf-detail-person">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={assignee.avatar} />
                            <AvatarFallback className="text-xs bg-slate-200">
                              {getInitials(assignee.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="zf-detail-main">
                            <p className="zf-detail-title">{assignee.name}</p>
                            <p className="zf-detail-sub">{assignee.email}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Subtasks */}
              {task.subtasks && task.subtasks.length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-green">
                    <ListChecks size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <div className="flex items-center justify-between">
                      <p className="zf-detail-title">
                        Subtasks ({task.subtasks.filter((st) => st.completed).length}/{task.subtasks.length})
                      </p>
                      <span className="zf-badge">{subtaskProgress}%</span>
                    </div>
                    <Progress value={subtaskProgress} className="h-2 my-2" />
                    <div className="zf-detail-list">
                      {task.subtasks.map((subtask) => (
                        <div
                          key={subtask.id}
                          onClick={() => {
                            if (canUpdate) {
                              onToggleSubtask(subtask.id);
                            }
                          }}
                          className={cn(
                            "zf-detail-person",
                            canUpdate ? "cursor-pointer" : "cursor-default"
                          )}
                        >
                          <div
                            className={cn(
                              "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                              subtask.completed
                                ? "bg-green-500 border-green-500 text-white"
                                : "border-slate-300"
                            )}
                          >
                            {subtask.completed && <Check size={12} />}
                          </div>
                          <span
                            className={cn(
                              "flex-1 text-sm",
                              subtask.completed && "line-through text-ink-2"
                            )}
                          >
                            {subtask.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tags */}
              {task.tags && task.tags.length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <Tag size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Tags</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {task.tags.map((tag) => (
                        <span key={tag} className="zf-badge">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="zf-footer">
              <div className="zf-footer-info">
                Created by {task.createdBy} · {formatDate(task.createdAt)}
                {task.completedDate && ` · Completed ${formatDate(task.completedDate)}`}
              </div>
              {canDelete ? (
                <button type="button" className="zf-btn zf-btn-danger" onClick={onDelete}>
                  <Trash2 size={15} />
                  Delete
                </button>
              ) : null}
              {canUpdate ? (
                <button type="button" className="zf-btn zf-btn-primary" onClick={onEdit}>
                  <Pencil size={15} />
                  Edit Task
                </button>
              ) : null}
            </div>
          </div>
          <FormAside
            variant="task"
            title="Task at a glance"
            caption="Status, subtasks and assignees in one place"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN TASKS PAGE COMPONENT
// ============================================

const TasksPage = () => {
  const { toast } = useToast();
  // Only offer what the role allows (#101); the API still checks every write.
  const canCreateTasks = useCanPerformAction("tasks", "create");
  const canUpdateTasks = useCanPerformAction("tasks", "update");
  const canDeleteTasks = useCanPerformAction("tasks", "delete");
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const demoMode = isDemoPath(location.pathname);
  const now = useNow(60000);

  // State
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch projects (jobs) from API for the project filter and the task form
  const [apiProjects, setApiProjects] = useState<Project[]>([]);
  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const res = await api.get("/projects", { params: { limit: 200 } });
        // Only real, open jobs: no templates, drafts or archived jobs.
        const raw = extractApiArray<any>(res.data).filter((p: any) => {
          const status = String(p?.status || "").toUpperCase();
          const isTemplate = p?.customFields && typeof p.customFields === "object" && p.customFields.jobTemplate === true;
          return !isTemplate && !p?.archivedAt && !["DRAFT", "ARCHIVED", "CANCELLED"].includes(status);
        });
        setApiProjects(raw.map((p: any, i: number) => ({
          id: p.id,
          name: p.name,
          color: PROJECT_COLORS[i % PROJECT_COLORS.length],
          taskCount: p._count?.tasks ?? 0,
        })));
      } catch { setApiProjects([]); }
    };
    fetchProjects();
  }, []);
  const projects = useMemo(() => apiProjects.map(project => ({
    ...project,
    taskCount: tasks.filter(task => task.projectId === project.id && task.status !== "cancelled").length,
  })), [apiProjects, tasks]);
  const [view, setView] = useState<TaskView>("list");
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priority, setPriority] = useState("all");
  const [who, setWho] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProject, setSelectedProject] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [showCompleted, setShowCompleted] = useState(true);
  const [sortBy, setSortBy] = useState<TaskSort>("dueDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [initialIds, setInitialIds] = useState<Set<string> | null>(null);

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formStatus, setFormStatus] = useState<Task["status"] | undefined>(undefined);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [currentTask, setCurrentTask] = useState<Task | null>(null);

  const openCreate = useCallback((status?: Task["status"]) => {
    if (!canCreateTasks) {
      toast({ title: "Not allowed", description: "Your role can't create tasks.", variant: "destructive" });
      return;
    }
    setCurrentTask(null);
    setFormStatus(status);
    setIsFormOpen(true);
  }, [canCreateTasks, toast]);

  /* Shell top bar "Add Task" */
  useEffect(() => {
    const openCreateTask = () => openCreate();
    window.addEventListener("zodo:tasks-create", openCreateTask);
    return () => window.removeEventListener("zodo:tasks-create", openCreateTask);
  }, [openCreate]);

  /* ?create=1 (dashboard "Add task") opens the create form once */
  const createRequested = searchParams.get("create") === "1";
  useEffect(() => {
    if (!createRequested) return;
    openCreate();
    const next = new URLSearchParams(searchParams);
    next.delete("create");
    setSearchParams(next, { replace: true });
  }, [createRequested, openCreate, searchParams, setSearchParams]);

  const loadTasks = useCallback(async (showLoader = false) => {
    if (showLoader) {
      setIsLoading(true);
    }

    try {
      const response = await fetchTasksApi() as any[];
      const apiTasks = (Array.isArray(response) ? response : []).map(mapApiTaskToTask);
      setTasks(apiTasks);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
      setTasks([]);
      toast({ title: 'Error', description: 'Failed to load tasks. Please login.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadTasks(true);
  }, [loadTasks]);

  /* ?taskId=… (dashboard task rows) opens that task and highlights it */
  const linkedTaskId = searchParams.get("taskId");
  const clearLinkedTask = useCallback(() => {
    if (!searchParams.has("taskId")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("taskId");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [openedLinkedTask, setOpenedLinkedTask] = useState<string | null>(null);
  useEffect(() => {
    if (!linkedTaskId || isLoading || openedLinkedTask === linkedTaskId) return;
    setOpenedLinkedTask(linkedTaskId);
    const linked = tasks.find((task) => task.id === linkedTaskId);
    if (linked) {
      setCurrentTask(linked);
      setIsDetailsOpen(true);
      return;
    }
    toast({ title: "Task not found", description: "The linked task is unavailable or you do not have access.", variant: "destructive" });
    clearLinkedTask();
  }, [clearLinkedTask, isLoading, linkedTaskId, openedLinkedTask, tasks, toast]);
  useEffect(() => {
    if (!linkedTaskId || isLoading) return undefined;
    const timer = window.setTimeout(() => document.getElementById(`task-${linkedTaskId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 900);
    return () => window.clearTimeout(timer);
  }, [linkedTaskId, isLoading]);

  /* tasks present after the first load don't play the "new" entrance */
  useEffect(() => {
    if (!isLoading && !initialIds) setInitialIds(new Set(tasks.map((t) => t.id)));
  }, [isLoading, initialIds, tasks]);

  const syncTaskIntoState = useCallback((nextTask: Task) => {
    setTasks((prev) => prev.map((task) => (task.id === nextTask.id ? nextTask : task)));
    setCurrentTask((prev) => (prev?.id === nextTask.id ? nextTask : prev));
  }, []);

  const prependTaskIntoState = useCallback((nextTask: Task) => {
    setTasks((prev) => [nextTask, ...prev.filter((task) => task.id !== nextTask.id)]);
  }, []);

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== "cancelled"), [tasks]);
  const overdueCount = activeTasks.filter(isOverdue).length;
  const dueTodayCount = activeTasks.filter((t) => isDueToday(t) && t.status !== "completed").length;

  // Assignees that appear on tasks, for the assignee filter
  const assigneeOptions = useMemo(() => {
    const seen = new Map<string, string>();
    tasks.forEach((t) => (t.assignees || []).forEach((a) => { if (!seen.has(a.id)) seen.set(a.id, a.name); }));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [tasks]);

  // Everything but the quick filter, so its counts follow the other filters
  const baseTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => t.status !== "cancelled")
      .filter((t) => statusFilter === "all" || t.status === statusFilter)
      .filter((t) => priority === "all" || t.priority === priority)
      .filter((t) => who === "all" || (who === "none" ? !(t.assignees || []).length : (t.assignees || []).some((a) => a.id === who)))
      .filter((t) => !selectedProject || t.projectId === selectedProject)
      .filter((t) => !selectedCategory || t.category === selectedCategory)
      .filter((t) => showCompleted || t.status !== "completed")
      .filter((t) => !query
        || t.title.toLowerCase().includes(query)
        || t.description?.toLowerCase().includes(query)
        || t.project?.toLowerCase().includes(query)
        || t.tags?.some((tag) => tag.toLowerCase().includes(query)));
  }, [tasks, statusFilter, priority, who, selectedProject, selectedCategory, showCompleted, searchQuery]);

  const tests = useMemo<Record<TaskFilter, (t: Task) => boolean>>(() => ({
    all: () => true,
    today: (t) => isDueToday(t) && t.status !== "completed",
    upcoming: (t) => isDueSoon(t) && t.status !== "completed",
    overdue: (t) => isOverdue(t),
    starred: (t) => t.isStarred,
    done: (t) => t.status === "completed",
  }), []);

  // Filter and sort tasks
  const filteredTasks = useMemo(() => {
    const result = baseTasks.filter(tests[filter]);
    result.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case "dueDate":
          if (!a.dueDate && !b.dueDate) comparison = 0;
          else if (!a.dueDate) comparison = 1;
          else if (!b.dueDate) comparison = -1;
          else comparison = a.dueDate.getTime() - b.dueDate.getTime();
          break;
        case "priority": {
          const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
          comparison = priorityOrder[a.priority] - priorityOrder[b.priority];
          break;
        }
        case "created":
          comparison = a.createdAt.getTime() - b.createdAt.getTime();
          break;
        case "title":
          comparison = a.title.localeCompare(b.title);
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
    return result;
  }, [baseTasks, tests, filter, sortBy, sortOrder]);

  const count = (k: TaskFilter) => baseTasks.filter(tests[k]).length;
  const FILTERS = [
    { value: "all", label: "All", count: count("all") },
    { value: "today", label: "Today", count: count("today") },
    { value: "upcoming", label: "Upcoming", count: count("upcoming") },
    { value: "overdue", label: "Overdue", count: count("overdue") },
    { value: "starred", label: "Starred", count: count("starred") },
    { value: "done", label: "Completed", count: count("done") },
  ];

  // Kanban drag-and-drop status change (also "Move to" in a task menu)
  const handleKanbanStatusChange = async (taskId: string, newStatusId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === newStatusId) return;

    // Optimistic update
    const optimisticTask: Task = { ...task, status: newStatusId as Task["status"] };
    syncTaskIntoState(optimisticTask);

    try {
      const response = await updateTaskStatus(taskId, mapTaskStatusToApiStatus(newStatusId as Task["status"]));
      syncTaskIntoState(mapApiTaskToTask(response as any));
      toast({ title: "Status Updated", description: `Task moved to ${taskStatuses.find(s => s.id === newStatusId)?.name || newStatusId}.` });
    } catch (error) {
      console.error("Failed to update task status", error);
      syncTaskIntoState(task);
      void loadTasks();
      toast({ title: "Error", description: "Failed to update task status.", variant: "destructive" });
    }
  };

  // Handlers
  const handleAddTask = async (data: Partial<Task>) => {
    if (demoMode) {
      const now = new Date();
      const newTask: Task = {
        id: `demo-task-${Date.now()}`,
        title: data.title?.trim() || "Demo roofing follow-up",
        description: data.description,
        status: data.status || "todo",
        priority: data.priority || "medium",
        dueDate: data.dueDate || now,
        projectId: data.projectId,
        project: data.project,
        projectColor: data.projectColor,
        category: data.category || DEFAULT_TASK_CATEGORY,
        tags: data.tags || ["demo"],
        assignees: data.assignees || [],
        subtasks: data.subtasks || [],
        attachments: 0,
        comments: 0,
        isStarred: false,
        isRecurring: Boolean(data.isRecurring),
        estimatedTime: data.estimatedTime,
        createdBy: "Demo Admin",
        createdAt: now,
        updatedAt: now,
      };
      prependTaskIntoState(newTask);
      demoActionCompleted("task.created");
      toast({ title: "Demo task created", description: `"${newTask.title}" was added to local demo data only.` });
      return true;
    }

    try {
      const responseData = await createTaskApi(buildTaskPayload(data));
      const newTask = mapApiTaskToTask(responseData as any);

      prependTaskIntoState(newTask);
      toast({
        title: 'Task Created',
        description: `"${newTask.title}" has been added to your tasks.`,
      });
      return true;
    } catch (error: any) {
      console.error('Failed to create task:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to create task',
        variant: 'destructive',
      });
      return false;
    }
  };

  const handleEditTask = async (data: Partial<Task>) => {
    if (!currentTask) return false;

    try {
      const responseData = await updateTaskApi(currentTask.id, buildTaskPayload({
        ...currentTask,
        ...data,
      }));
      const updatedTask = mapApiTaskToTask(responseData as any);
      syncTaskIntoState(updatedTask);
      toast({
        title: 'Task Updated',
        description: 'The task has been updated successfully.',
      });
      return true;
    } catch (error: any) {
      console.error('Failed to update task:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to update task',
        variant: 'destructive',
      });
      return false;
    }
  };

  const handleDeleteTask = async () => {
    if (!currentTask) return;

    try {
      await deleteTaskApi(currentTask.id);

      setTasks((prev) => prev.filter((t) => t.id !== currentTask.id));
      setIsDeleteAlertOpen(false);
      setIsDetailsOpen(false);
      setCurrentTask(null);
      toast({
        title: 'Task Deleted',
        description: 'The task has been removed.',
        variant: 'destructive',
      });
    } catch (error: any) {
      console.error('Failed to delete task:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to delete task',
        variant: 'destructive',
      });
    }
  };

  const handleToggleComplete = async (task: Task) => {
    const nextStatus: Task["status"] = task.status === "completed" ? "todo" : "completed";
    try {
      const responseData = await updateTaskStatus(task.id, mapTaskStatusToApiStatus(nextStatus));
      syncTaskIntoState(mapApiTaskToTask(responseData as any));
      toast({
        title: nextStatus === "completed" ? "Task Completed" : "Task Reopened",
        description: `"${task.title}" has been ${nextStatus === "completed" ? "marked as complete" : "reopened"}.`,
      });
    } catch (error: any) {
      console.error('Failed to toggle task:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to update task',
        variant: 'destructive',
      });
    }
  };

  const handleToggleStar = async (task: Task) => {
    try {
      const responseData = await updateTaskApi(task.id, { isStarred: !task.isStarred });
      syncTaskIntoState(mapApiTaskToTask(responseData as any));
    } catch (error: any) {
      console.error('Failed to update task star:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to update task star',
        variant: 'destructive',
      });
    }
  };

  const handleToggleSubtask = async (subtaskId: string) => {
    if (!currentTask) return;

    const nextSubtasks = (currentTask.subtasks || []).map((subtask) =>
      subtask.id === subtaskId ? { ...subtask, completed: !subtask.completed } : subtask,
    );

    try {
      const responseData = await updateTaskApi(currentTask.id, { subtasks: nextSubtasks });
      syncTaskIntoState(mapApiTaskToTask(responseData as any));
    } catch (error: any) {
      console.error('Failed to update subtask:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to update subtask',
        variant: 'destructive',
      });
    }
  };

  const handleArchiveTask = async (task: Task) => {
    try {
      const responseData = await updateTaskStatus(task.id, "CANCELLED");
      syncTaskIntoState(mapApiTaskToTask(responseData as any));
      if (currentTask?.id === task.id) {
        setIsDetailsOpen(false);
        setCurrentTask(null);
      }
      toast({
        title: 'Task Archived',
        description: `"${task.title}" has been moved out of the active task list.`,
      });
    } catch (error: any) {
      console.error('Failed to archive task:', error);
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to archive task',
        variant: 'destructive',
      });
    }
  };

  const handleDuplicateTask = async (task: Task) => {
    await handleAddTask({
      ...task,
      title: `${task.title} (Copy)`,
      status: task.status === "completed" || task.status === "cancelled" ? "todo" : task.status,
      completedDate: undefined,
      isStarred: false,
      subtasks: (task.subtasks || []).map((subtask) => ({
        id: crypto.randomUUID(),
        title: subtask.title,
        completed: subtask.completed,
      })),
    });
  };


  const openDetails = (task: Task) => {
    setCurrentTask(task);
    setIsDetailsOpen(true);
  };
  const openEdit = (task: Task) => {
    setCurrentTask(task);
    setIsFormOpen(true);
  };
  const askDelete = (task: Task) => {
    setCurrentTask(task);
    setIsDeleteAlertOpen(true);
  };

  const actions: TaskActions = {
    open: openDetails,
    complete: (t) => { void handleToggleComplete(t); },
    menu: (t) => [
      { label: "View Details", icon: "eye", run: () => openDetails(t) },
      ...(canUpdateTasks ? [
        { label: "Edit Task", icon: "edit", run: () => openEdit(t) },
        { label: t.isStarred ? "Remove Star" : "Add Star", icon: "star", run: () => { void handleToggleStar(t); } },
        ...BOARD_STATUSES.filter((s) => s.id !== t.status).map((s) => ({ label: `Move to ${s.label}`, icon: s.icon, run: () => { void handleKanbanStatusChange(t.id, s.id); } })),
      ] : []),
      ...(t.projectId && !demoMode ? [{ label: "Open job", icon: "briefcase", run: () => navigate(`/projects/${encodeURIComponent(t.projectId as string)}`) }] : []),
      ...(canCreateTasks || canUpdateTasks || canDeleteTasks ? ["divider" as const] : []),
      ...(canCreateTasks ? [{ label: "Duplicate", icon: "copy", run: () => { void handleDuplicateTask(t); } }] : []),
      ...(canUpdateTasks ? [{ label: "Archive", icon: "archive", run: () => { void handleArchiveTask(t); } }] : []),
      ...(canDeleteTasks ? [{ label: "Delete", icon: "trash", tone: "danger", run: () => askDelete(t) }] : []),
    ],
  };

  // Insights (AI suggestion + weekly focus time)
  const suggestedTask = tasks.filter(isOverdue).sort((a, b) => (a.dueDate?.getTime() || 0) - (b.dueDate?.getTime() || 0))[0];
  const weekStart = new Date(now);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);
  const plannedFocusMinutes = tasks.filter((task) => task.status !== "completed" && task.status !== "cancelled" && task.dueDate && task.dueDate >= weekStart && task.dueDate < weekEnd)
    .reduce((minutes, task) => minutes + (task.estimatedTime || 0), 0);
  const availableFocusHours = Math.max(0, (600 - plannedFocusMinutes) / 60);
  const availableFocusPercent = Math.round(availableFocusHours * 10);

  return (
    <div className="pl-tpl" data-testid="tasks-page">
      <div className="tasks-page">
        <PageHead title="Tasks" eyebrow="Workspace" sub="Manage and track your tasks efficiently">
          <span className="tasks-coach">
            <CoachMark label="About follow-up tasks">Choose an owner and a due date, then save the task. A click on Add Task alone does not create a record.</CoachMark>
          </span>
          <InsightsPopover
            suggested={suggestedTask}
            focusHours={availableFocusHours}
            focusPercent={availableFocusPercent}
            onAccept={() => {
              if (suggestedTask) openDetails(suggestedTask); else openCreate();
            }}
            onReschedule={() => {
              if (suggestedTask) openEdit(suggestedTask); else navigate("/calendar");
            }}
          />
          <Segmented iconOnly items={VIEWS} value={view} onChange={setView} label="View mode" />
          {/* The workspace header owns the desktop create action; this one shows on mobile only. */}
          <button type="button" className="btn accent tasks-add-mobile" data-testid="demo-add-task" onClick={() => openCreate()} hidden={!canCreateTasks}>
            <Icon name="plus" size={17} stroke={2.4} /> Add Task
          </button>
        </PageHead>

        <Summary tasks={activeTasks} overdue={overdueCount} today={dueTodayCount} />

        <div className="toolbar tasks-toolbar rv" style={{ "--i": 6 } as React.CSSProperties}>
          <Segmented items={FILTERS} value={filter} onChange={setFilter} label="Filter tasks" className="tfilter" />
          <span className="grow" />
          <TplSelect
            value={priority}
            onChange={setPriority}
            icon="flag"
            label="Filter by priority"
            options={[
              { value: "all", label: "Any priority", icon: "flag" },
              ...taskPriorities.map((p) => ({ value: p.id, label: p.name, icon: "flag" })),
            ]}
          />
          <TplSelect
            value={who}
            onChange={setWho}
            icon="users"
            label="Filter by assignee"
            options={[
              { value: "all", label: "Everyone", icon: "users" },
              ...assigneeOptions.map(([id, name]) => ({ value: id, label: name, icon: "user" })),
              { value: "none", label: "Unassigned", icon: "user" },
            ]}
          />
          <FiltersPopover
            status={statusFilter}
            onStatus={setStatusFilter}
            category={selectedCategory}
            onCategory={setSelectedCategory}
            project={selectedProject}
            onProject={setSelectedProject}
            projects={projects}
            onCreateProject={() => navigate("/projects/add")}
            sortBy={sortBy}
            onSortBy={setSortBy}
            sortOrder={sortOrder}
            onSortOrder={setSortOrder}
            showCompleted={showCompleted}
            onShowCompleted={setShowCompleted}
          />
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search tasks..." />
        </div>

        <div key={view} className="tasks-view">
          {view === "board" ? (
            <TplBoard
              rows={filteredTasks}
              now={now}
              hl={linkedTaskId}
              initial={initialIds}
              actions={actions}
              loading={isLoading}
              onAdd={(status) => openCreate(status)}
              onMove={(id, status) => { void handleKanbanStatusChange(id, status); }}
            />
          ) : view === "grid" ? (
            <TplGrid rows={filteredTasks} now={now} hl={linkedTaskId} initial={initialIds} actions={actions} loading={isLoading} />
          ) : (
            <TplList rows={filteredTasks} now={now} hl={linkedTaskId} actions={actions} loading={isLoading} />
          )}
        </div>
      </div>

      {/* Dialogs */}
      <TaskFormDialog
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setCurrentTask(null);
          setFormStatus(undefined);
        }}
        task={currentTask}
        onSubmit={currentTask ? handleEditTask : handleAddTask}
        projects={projects}
        initialStatus={formStatus}
      />

      <TaskDetailsDialog
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setCurrentTask(null);
          clearLinkedTask();
        }}
        task={currentTask}
        onEdit={() => {
          setIsDetailsOpen(false);
          setIsFormOpen(true);
        }}
        onDelete={() => {
          setIsDeleteAlertOpen(true);
        }}
        canUpdate={canUpdateTasks}
        canDelete={canDeleteTasks}
        onToggleComplete={() => {
          if (currentTask) {
            handleToggleComplete(currentTask);
          }
        }}
        onToggleStar={() => {
          if (currentTask) {
            void handleToggleStar(currentTask);
          }
        }}
        onToggleSubtask={handleToggleSubtask}
      />

      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{currentTask?.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteTask}
              className="bg-red-500 hover:bg-red-600 rounded-md"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TasksPage;
