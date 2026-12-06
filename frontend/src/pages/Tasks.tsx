import { demoActionCompleted } from "@/features/guidance/events";
import { CoachMark } from "@/features/guidance/CoachMark";
// src/pages/Tasks.tsx

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getTasks as fetchTasksApi, createTask as createTaskApi, updateTask as updateTaskApi, deleteTask as deleteTaskApi, updateTaskStatus } from "@/features/tasks";
import api from "@/lib/axios";
import { extractApiArray } from "@/types/api";
import { getUsers } from "@/features/users";
import { useLocation, useNavigate } from "react-router-dom";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { AiInsightBadge, getTaskInsights } from "@/components/ai/AiInsightBadge";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { isDemoPath } from "@/features/demo/DemoContext";
import {
  CheckSquare,
  ClipboardCheck,
  Square,
  CheckCircle2,
  Circle,
  Clock,
  Calendar as CalendarIcon,
  CalendarDays,
  CalendarClock,
  Plus,
  Search,
  Filter,
  SortAsc,
  SortDesc,
  MoreHorizontal,
  MoreVertical,
  Eye,
  Pencil,
  Trash2,
  Copy,
  Check,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List,
  Columns,
  Flag,
  Tag,
  Paperclip,
  MessageSquare,
  Users,
  User,
  UserPlus,
  Star,
  StarOff,
  Bell,
  BellOff,
  Repeat,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Play,
  Pause,
  RotateCcw,
  Target,
  Zap,
  Sparkles,
  Flame,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCheck,
  ListTodo,
  ListChecks,
  KanbanSquare,
  GripVertical,
  Briefcase,
  FolderOpen,
  Hash,
  AtSign,
  Link as LinkIcon,
  ExternalLink,
  Download,
  Upload,
  Settings,
  Inbox,
  Send,
  Archive,
  type LucideIcon,
} from "lucide-react";
import { format } from "date-fns";
import "./tasks-reference.css";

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
const DEFAULT_TASK_CATEGORY = "roof_inspection";










// ============================================

// UTILITY FUNCTIONS
// ============================================

const formatDate = (date: Date): string => {
  return format(date, "MMM d, yyyy");
};

const formatShortDate = (date: Date): string => {
  return format(date, "MMM d");
};

const formatTime = (minutes: number): string => {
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
// STAT CARD COMPONENT
// ============================================

const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  trend,
  delay = 0,
}: {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  color: string;
  trend?: { value: number; label: string };
  delay?: number;
}) => {
  const tone = title === "Total Tasks" ? "purple" : title === "To Do" || title === "Completed" ? "green" : title === "In Progress" ? "blue" : "red";
  const ring = title === "To Do" || title === "In Progress";
  const line = title === "To Do" || title === "In Progress" || title === "Overdue";
  const squiggle = title === "Total Tasks" || title === "Completed";
  return (
    <motion.article initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="tk-stat-card">
      <div className="tk-stat-top">
        <span className={`tk-stat-icon ${tone}`}><Icon size={16} strokeWidth={2.2} /></span>
        <div className="tk-stat-text">
          <span className="tk-stat-title">{title}</span>
          <strong className="tk-stat-value">{value}</strong>
          {subtitle && <span className="tk-stat-sub">{subtitle}</span>}
          {trend && <span className="tk-stat-trend"><ArrowUpRight size={11} />{Math.abs(trend.value)}% {trend.label}</span>}
        </div>
        {ring && <svg className="tk-ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="none" stroke="#e9e9f2" strokeWidth="3.5"/><circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={title === "To Do" ? "75 100" : "28 100"} transform="rotate(-90 20 20)"/></svg>}
      </div>
      {line && <span className={`tk-line ${tone}`} />}
      {squiggle && <svg className="tk-squiggle" viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8 Q 10 2 20 8 T 40 8 T 60 8 T 80 8 T 100 8 T 120 8 T 140 8 T 160 8 T 180 8 T 200 8" fill="none" stroke={color} strokeWidth="2"/></svg>}
    </motion.article>
  );
};

const TaskOverview = ({
  tasks,
  total,
  todo,
  inProgress,
  overdue,
  completed,
}: {
  tasks: Task[];
  total: number;
  todo: number;
  inProgress: number;
  overdue: number;
  completed: number;
}) => {
  const safeTotal = Math.max(total, 1);
  const stops = [
    { label: "To Do", value: todo, color: "hsl(var(--info-ink))" },
    { label: "In Progress", value: inProgress, color: "hsl(var(--primary))" },
    { label: "Overdue", value: overdue, color: "hsl(var(--destructive-ink))" },
    { label: "Completed", value: completed, color: "hsl(var(--success-ink))" },
  ];
  // Overdue overlaps status totals in the legend, so the chart uses exclusive slices.
  const chartStops = [
    { value: tasks.filter(isOverdue).length, color: "hsl(var(--destructive-ink))" },
    { value: tasks.filter((task) => task.status === "todo" && !isOverdue(task)).length, color: "hsl(var(--info-ink))" },
    { value: tasks.filter((task) => task.status === "in_progress" && !isOverdue(task)).length, color: "hsl(var(--primary))" },
    { value: tasks.filter((task) => task.status === "in_review" && !isOverdue(task)).length, color: "hsl(var(--primary))" },
    { value: completed, color: "hsl(var(--success-ink))" },
  ];
  const chartTotal = Math.max(1, chartStops.reduce((sum, item) => sum + item.value, 0));
  let cursor = 0;
  const gradient = total === 0 ? "#e8e8f0 0deg 360deg" : chartStops.map((item) => {
    const start = cursor;
    cursor += (item.value / chartTotal) * 360;
    return `${item.color} ${start}deg ${cursor}deg`;
  }).join(", ");

  return (
    <section className="tk-side-card tk-overview">
      <div className="tk-side-head tk-overview-head">
        <h2>Task Overview</h2>
        <span className="tk-mini-select">All Tasks</span>
      </div>
      <div className="tk-overview-body">
        <div className="tk-donut" style={{ "--tk-donut": `conic-gradient(${gradient || "#e8e8f0 0deg 360deg"})` } as React.CSSProperties} role="img" aria-label={`Task overview chart: ${total} tasks`}>
          <strong className="tk-donut-value">{total}</strong><span className="tk-donut-label">Tasks</span>
        </div>
        <ul className="tk-legend">{stops.map((item) => <li key={item.label}><i className="tk-dot" style={{backgroundColor:item.color}}/><span>{item.label}</span><strong className="tk-legend-val">{item.value} ({Math.round((item.value / safeTotal) * 100)}%)</strong></li>)}</ul>
      </div>
    </section>
  );
};

// ============================================
// TASK LIST ITEM COMPONENT
// ============================================

const TaskListItem = ({
  task, onToggleComplete, onToggleStar, onDuplicate, onArchive, onClick, onEdit, onDelete,
  canCreate = true, canUpdate = true, canDelete = true,
}: {
  task: Task;
  onToggleComplete: () => void;
  onToggleStar: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
}) => {
  const priorityInfo = getPriorityInfo(task.priority);
  const categoryInfo = getCategoryInfo(task.category);
  const CategoryIcon = categoryInfo.icon;
  const overdue = isOverdue(task);
  const statusLabel = overdue ? "Overdue" : getStatusInfo(task.status).name;
  const statusTone = overdue ? "overdue" : task.status === "in_progress" ? "progress" : task.status === "in_review" ? "review" : task.status === "completed" ? "completed" : "todo";
  const priorityTone = task.priority === "urgent" ? "high" : task.priority;
  const assignee = task.assignees?.[0];
  return (
    <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className={cn("tk-row", task.status === "completed" && "done")}
      onClick={onClick} role="group" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onClick(); }}>
      <span className="tk-check" onClick={(event) => event.stopPropagation()}>
        <input type="checkbox" className="tk-row-check" checked={task.status === "completed"}
          disabled={!canUpdate} onChange={onToggleComplete} aria-label={`Mark ${task.title} as ${task.status === "completed" ? "incomplete" : "complete"}`} />
      </span>
      <span className="tk-row-icon" style={{ backgroundColor: `${categoryInfo.color}1c`, color: categoryInfo.color }}>
        <CategoryIcon size={16} />
      </span>
      <div className="tk-row-main">
        <div className="tk-row-titleline">
          <span className="tk-row-title">{task.title}</span>
          {canUpdate && <button type="button" className={cn("tk-star", task.isStarred && "starred show")} aria-label={task.isStarred ? "Remove star" : "Star task"} aria-pressed={task.isStarred}
            onClick={(event) => { event.stopPropagation(); onToggleStar(); }}><Star size={14} fill={task.isStarred ? "currentColor" : "none"}/></button>}
          {task.isRecurring && <Repeat size={12} className="text-muted-foreground" aria-label="Recurring task" />}
        </div>
        <div className="tk-row-badges">
          {task.project && <span className="tk-badge project"><Hash size={10}/>{task.project}</span>}
          <span className={`tk-badge ${priorityTone}`}><Flag size={10}/>{priorityInfo.name}</span>
          <span className={`tk-badge ${statusTone}`}><Circle size={10}/>{statusLabel}</span>
          {task.subtasks?.length ? <span className="tk-badge todo"><ListChecks size={10}/>{task.subtasks.filter(item => item.completed).length}/{task.subtasks.length}</span> : null}
          {task.attachments ? <span className="tk-badge todo"><Paperclip size={10}/>{task.attachments}</span> : null}
          {task.comments ? <span className="tk-badge todo"><MessageSquare size={10}/>{task.comments}</span> : null}
        </div>
      </div>
      <div className={cn("tk-row-due", overdue && "red")}>{task.dueDate ? <><span>{overdue ? "Overdue" : "Due"}: {format(task.dueDate, "d MMM yyyy")}</span><span className="tk-due-sub">{task.estimatedTime ? formatTime(task.estimatedTime) : ""}</span></> : <span>No due date</span>}</div>
      <span className="tk-row-avatar" title={assignee?.name || task.createdBy}>{getInitials(assignee?.name || task.createdBy)}</span>
      <div onClick={(event) => event.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="tk-row-more" aria-label={`More actions for ${task.title}`}><MoreVertical size={16}/></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl">
            <DropdownMenuItem onClick={onClick}><Eye size={14} className="mr-2"/>View Details</DropdownMenuItem>
            {canUpdate && <DropdownMenuItem onClick={onEdit}><Pencil size={14} className="mr-2"/>Edit Task</DropdownMenuItem>}
            {canUpdate && <DropdownMenuItem onClick={onToggleStar}><Star size={14} className="mr-2"/>{task.isStarred ? "Remove Star" : "Add Star"}</DropdownMenuItem>}
            {(canUpdate || canCreate) && <DropdownMenuSeparator/>}
            {canCreate && <DropdownMenuItem onClick={onDuplicate}><Copy size={14} className="mr-2"/>Duplicate</DropdownMenuItem>}
            {canUpdate && <DropdownMenuItem onClick={onArchive}><Archive size={14} className="mr-2"/>Archive</DropdownMenuItem>}
            {canDelete && <DropdownMenuItem onClick={onDelete} className="text-red-600"><Trash2 size={14} className="mr-2"/>Delete</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </motion.article>
  );
};

// ============================================
// TASK CARD COMPONENT (GRID VIEW)
// ============================================

const TaskCard = ({
  task,
  onToggleComplete,
  onToggleStar,
  onClick,
  onEdit,
  onDelete,
  canUpdate = true,
  canDelete = true,
  delay = 0,
}: {
  task: Task;
  onToggleComplete: () => void;
  onToggleStar: () => void;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canUpdate?: boolean;
  canDelete?: boolean;
  delay?: number;
}) => {
  const statusInfo = getStatusInfo(task.status);
  const priorityInfo = getPriorityInfo(task.priority);
  const categoryInfo = getCategoryInfo(task.category);
  const CategoryIcon = categoryInfo.icon;
  const subtaskProgress = getSubtaskProgress(task.subtasks);
  const overdue = isOverdue(task);
  const dueToday = isDueToday(task);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ y: -4 }}
      className={cn(
        "relative bg-card rounded-md border overflow-hidden transition-all group cursor-pointer",
        task.status === "completed"
          ? "border-[rgba(15,23,42,0.06)] opacity-70"
          : "border-[rgba(15,23,42,0.06)] hover:border-primary/30 hover:shadow-lg "
      )}
      onClick={onClick}
    >
      {/* Priority Indicator */}
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{ backgroundColor: priorityInfo.color }}
      />

      {/* Actions */}
      <div
        className="absolute top-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        {canUpdate ? (
          <button
            onClick={onToggleStar}
            className="p-1.5 rounded-md bg-white/80 backdrop-blur-sm hover:bg-card"
          >
            {task.isStarred ? (
              <Star size={14} className="text-yellow-500 fill-yellow-500" />
            ) : (
              <Star size={14} className="text-ink-2" />
            )}
          </button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md bg-white/80 backdrop-blur-sm hover:bg-card">
              <MoreHorizontal size={14} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 rounded-md">
            <DropdownMenuItem onClick={onClick} className="rounded-md text-sm">
              <Eye size={14} className="mr-2" /> View
            </DropdownMenuItem>
            {canUpdate ? (
              <DropdownMenuItem onClick={onEdit} className="rounded-md text-sm">
                <Pencil size={14} className="mr-2" /> Edit
              </DropdownMenuItem>
            ) : null}
            {canDelete ? <DropdownMenuSeparator /> : null}
            {canDelete ? (
              <DropdownMenuItem onClick={onDelete} className="rounded-md text-sm text-red-600">
                <Trash2 size={14} className="mr-2" /> Delete
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="p-4 pt-5">
        {/* Project & Category */}
        <div className="flex items-center gap-2 mb-3">
          {task.project && (
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-md"
              style={{
                backgroundColor: `${task.projectColor}15`,
                color: task.projectColor,
              }}
            >
              {task.project}
            </span>
          )}
          <span
            className="text-xs font-medium px-2 py-0.5 rounded-md"
            style={{
              backgroundColor: `${categoryInfo.color}15`,
              color: categoryInfo.color,
            }}
          >
            <CategoryIcon size={10} className="inline mr-1" />
            {categoryInfo.name}
          </span>
        </div>

        {/* Title */}
        <div className="flex items-start gap-3 mb-3">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleComplete();
            }}
            className={cn(
              "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0 mt-0.5",
              task.status === "completed"
                ? "bg-green-500 border-green-500 text-foreground"
                : "border-slate-300 hover:border-primary"
            )}
          >
            {task.status === "completed" && <Check size={12} />}
          </button>
          <h3
            className={cn(
              "font-semibold text-foreground line-clamp-2",
              task.status === "completed" && "line-through text-ink-2"
            )}
          >
            {task.title}
          </h3>
        </div>

        {/* Description */}
        {task.description && (
          <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
            {task.description}
          </p>
        )}

        {/* Subtasks Progress */}
        {task.subtasks && task.subtasks.length > 0 && (
          <div className="mb-3">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-muted-foreground">Subtasks</span>
              <span className="font-medium text-foreground">
                {task.subtasks.filter((st) => st.completed).length}/{task.subtasks.length}
              </span>
            </div>
            <Progress value={subtaskProgress} className="h-1.5" />
          </div>
        )}

        {/* Due Date & Priority */}
        <div className="flex items-center gap-2 mb-3">
          {task.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium",
                overdue && "bg-red-100 text-red-600",
                dueToday && !overdue && "bg-yellow-100 text-yellow-600",
                !overdue && !dueToday && "bg-white/5 text-ink-2"
              )}
            >
              <CalendarIcon size={12} />
              {overdue ? "Overdue" : dueToday ? "Today" : formatShortDate(task.dueDate)}
            </span>
          )}
          <span
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium"
            style={{
              backgroundColor: priorityInfo.bgColor,
              color: priorityInfo.color,
            }}
          >
            <Flag size={12} />
            {priorityInfo.name}
          </span>
        </div>

        {/* AI Insight Badges */}
        {(() => {
          const insights = getTaskInsights(task);
          return insights.length > 0 ? (
            <div className="flex flex-wrap gap-1 mb-3">
              {insights.map((type) => (
                <AiInsightBadge key={type} type={type} />
              ))}
            </div>
          ) : null;
        })()}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-[rgba(15,23,42,0.06)]">
          {/* Assignees */}
          <div className="flex -space-x-2">
            {task.assignees?.slice(0, 4).map((assignee) => (
              <Avatar key={assignee.id} className="h-6 w-6 border-2 border-white">
                <AvatarImage src={assignee.avatar} />
                <AvatarFallback className="text-[10px] bg-slate-200">
                  {getInitials(assignee.name)}
                </AvatarFallback>
              </Avatar>
            ))}
            {task.assignees && task.assignees.length > 4 && (
              <div className="h-6 w-6 rounded-full bg-white/5 border-2 border-white flex items-center justify-center text-[10px] font-medium text-ink-2">
                +{task.assignees.length - 4}
              </div>
            )}
          </div>

          {/* Meta */}
          <div className="flex items-center gap-3 text-ink-2">
            {task.attachments && task.attachments > 0 && (
              <span className="flex items-center gap-1 text-xs">
                <Paperclip size={12} />
                {task.attachments}
              </span>
            )}
            {task.comments && task.comments > 0 && (
              <span className="flex items-center gap-1 text-xs">
                <MessageSquare size={12} />
                {task.comments}
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

// ============================================
// KANBAN COLUMN COMPONENT
// ============================================

const KanbanColumn = ({
  status,
  tasks,
  onTaskClick,
  onToggleComplete,
  onToggleStar,
  onEdit,
  onDelete,
  onStatusChange,
  canUpdate = true,
  canDelete = true,
}: {
  status: typeof taskStatuses[0];
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onToggleStar: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStatusChange: (taskId: string, newStatus: string) => void;
  canUpdate?: boolean;
  canDelete?: boolean;
}) => {
  const StatusIcon = status.icon;
  const [isDragOver, setIsDragOver] = useState(false);

  return (
    <div className="flex-shrink-0 w-[320px]">
      {/* Column Header */}
      <div
        className="rounded-t-xl p-4 border border-b-0"
        style={{ backgroundColor: status.bgColor, borderColor: `${status.color}30` }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center"
              style={{ backgroundColor: `${status.color}20` }}
            >
              <StatusIcon size={16} style={{ color: status.color }} />
            </div>
            <div>
              <h3 className="font-semibold text-foreground text-sm">{status.name}</h3>
              <p className="text-xs text-muted-foreground">{tasks.length} tasks</p>
            </div>
          </div>
          <span
            className="px-2 py-1 rounded-md text-xs font-bold"
            style={{ backgroundColor: `${status.color}20`, color: status.color }}
          >
            {tasks.length}
          </span>
        </div>
      </div>

      {/* Column Body */}
      <div
        className={cn(
          "min-h-[400px] max-h-[calc(100vh-350px)] overflow-y-auto p-3 space-y-3 rounded-b-xl border border-t-0 transition-all duration-200",
          isDragOver ? "bg-primary/5 ring-2 ring-primary ring-inset" : "bg-soft/50"
        )}
        style={{ borderColor: `${status.color}20` }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setIsDragOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragOver(false); }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const taskId = e.dataTransfer.getData("text/plain");
          if (taskId) onStatusChange(taskId, status.id);
        }}
      >
        <AnimatePresence>
          {tasks.map((task, index) => {
            const priorityInfo = getPriorityInfo(task.priority);
            const overdue = isOverdue(task);
            const dueToday = isDueToday(task);

            return (
              <div
                key={task.id}
                draggable={canUpdate}
                onDragStart={(e) => {
                  if (!canUpdate) return;
                  e.dataTransfer.setData("text/plain", task.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ delay: index * 0.05 }}
                  whileHover={{ y: -2 }}
                  onClick={() => onTaskClick(task)}
                  className="bg-card rounded-md border border-[rgba(15,23,42,0.06)] p-3 hover:shadow-md hover:border-slate-300 transition-all group"
                >
                  {/* Priority Bar */}
                  <div
                    className="w-full h-1 rounded-full mb-3"
                    style={{ backgroundColor: priorityInfo.color }}
                  />

                  {/* Title */}
                  <div className="flex items-start gap-2 mb-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleComplete(task);
                      }}
                      className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0 mt-0.5",
                        task.status === "completed"
                          ? "bg-green-500 border-green-500 text-foreground"
                          : canUpdate
                            ? "border-slate-300 hover:border-primary"
                            : "border-slate-300 cursor-default"
                      )}
                    >
                      {task.status === "completed" && <Check size={10} />}
                    </button>
                    <h4
                      className={cn(
                        "font-medium text-foreground text-sm line-clamp-2",
                        task.status === "completed" && "line-through text-ink-2"
                      )}
                    >
                      {task.title}
                    </h4>
                  </div>

                  {/* Project */}
                  {task.project && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium mb-2"
                      style={{
                        backgroundColor: `${task.projectColor}15`,
                        color: task.projectColor,
                      }}
                    >
                      <Hash size={10} />
                      {task.project}
                    </span>
                  )}

                  {/* Due Date */}
                  {task.dueDate && (
                    <div className="mb-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium",
                          overdue && "bg-red-100 text-red-600",
                          dueToday && !overdue && "bg-yellow-100 text-yellow-600",
                          !overdue && !dueToday && "bg-white/5 text-muted-foreground"
                        )}
                      >
                        <CalendarIcon size={10} />
                        {overdue ? "Overdue" : dueToday ? "Today" : formatShortDate(task.dueDate)}
                      </span>
                    </div>
                  )}

                  {/* Subtasks */}
                  {task.subtasks && task.subtasks.length > 0 && (
                    <div className="mb-2">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <ListChecks size={12} />
                        <span>
                          {task.subtasks.filter((st) => st.completed).length}/{task.subtasks.length}
                        </span>
                        <Progress
                          value={getSubtaskProgress(task.subtasks)}
                          className="h-1 flex-1"
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-[rgba(15,23,42,0.06)]">
                    {/* Assignees */}
                    <div className="flex -space-x-1">
                      {task.assignees?.slice(0, 3).map((assignee) => (
                        <Avatar key={assignee.id} className="h-5 w-5 border border-white">
                          <AvatarImage src={assignee.avatar} />
                          <AvatarFallback className="text-[8px] bg-slate-200">
                            {getInitials(assignee.name)}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canUpdate ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStar(task);
                          }}
                          className="p-1 rounded hover:bg-white/10"
                        >
                          {task.isStarred ? (
                            <Star size={12} className="text-yellow-500 fill-yellow-500" />
                          ) : (
                            <Star size={12} className="text-ink-2" />
                          )}
                        </button>
                      ) : null}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <button className="p-1 rounded hover:bg-white/10">
                            <MoreHorizontal size={12} className="text-ink-2" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 rounded-md">
                          {canUpdate ? (
                            <DropdownMenuItem onClick={() => onEdit(task)} className="rounded-md text-sm">
                              <Pencil size={12} className="mr-2" /> Edit
                            </DropdownMenuItem>
                          ) : null}
                          {canDelete ? (
                            <DropdownMenuItem onClick={() => onDelete(task)} className="rounded-md text-sm text-red-600">
                              <Trash2 size={12} className="mr-2" /> Delete
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </AnimatePresence>

        {tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <StatusIcon size={24} className="text-ink-2 mb-2" />
            <p className="text-sm text-muted-foreground">No tasks</p>
            <p className="text-xs text-faint mt-0.5">Drag tasks here</p>
          </div>
        )}

        {/* Drop indicator */}
        {isDragOver && (
          <div className="border-2 border-dashed border-primary rounded-lg p-3 flex items-center justify-center">
            <p className="text-xs text-primary font-medium">Drop to move to {status.name}</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================
// TASK FORM DIALOG
// ============================================

const TaskFormDialog = ({
  isOpen,
  onClose,
  task,
  onSubmit,
  projects = [],
}: {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  onSubmit: (data: Partial<Task>) => boolean | Promise<boolean>;
  projects?: Project[];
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
        status: "todo",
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
  }, [task, isOpen]);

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
      estimatedTime: formData.estimatedTime ? parseInt(formData.estimatedTime) : undefined,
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
                  value={formData.estimatedTime}
                  onChange={(e) => setFormData({ ...formData, estimatedTime: e.target.value })}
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
// SIDEBAR FILTERS COMPONENT
// ============================================

const TaskSidebar = ({
  selectedProject,
  onSelectProject,
  selectedCategory,
  onSelectCategory,
  showCompleted,
  onToggleShowCompleted,
  showStarredOnly,
  onToggleStarredOnly,
  taskCounts,
  quickFilter,
  onSelectQuickFilter,
  projects,
  onCreateProject,
}: {
  selectedProject: string;
  onSelectProject: (projectId: string) => void;
  selectedCategory: string;
  onSelectCategory: (categoryId: string) => void;
  showCompleted: boolean;
  onToggleShowCompleted: () => void;
  showStarredOnly: boolean;
  onToggleStarredOnly: () => void;
  taskCounts: {
    all: number;
    today: number;
    upcoming: number;
    overdue: number;
    starred: number;
    completed: number;
  };
  quickFilter: "" | "today" | "upcoming" | "overdue";
  onSelectQuickFilter: (filter: "" | "today" | "upcoming" | "overdue") => void;
  projects: Project[];
  onCreateProject: () => void;
}) => {
  return (
    <div className="tk-left-col-inner">
      {/* Quick Filters */}
      <div className="tk-side-card">
        <h3 className="tk-side-head"><Filter size={14}/> Quick Filters</h3>
        <div className="tk-qf-list">
          <button
            onClick={() => {
              onSelectProject("");
              onSelectCategory("");
              onSelectQuickFilter("");
            }}
            className={cn(
              "tk-qf-item",
              !selectedProject && !selectedCategory && !quickFilter && !showStarredOnly
                ? "active"
                : "hover:bg-soft text-ink-2"
            )}
          >
            <div className="flex items-center gap-2">
              <Inbox size={16} />
              <span className="font-medium">All Tasks</span>
            </div>
            <span className="tk-qf-count">{taskCounts.all}</span>
          </button>
          <button
            onClick={onToggleStarredOnly}
            className={cn(
              "tk-qf-item",
              showStarredOnly
                ? "active"
                : "hover:bg-soft text-ink-2"
            )}
          >
            <div className="flex items-center gap-2">
              <Star size={16} />
              <span className="font-medium">Starred</span>
            </div>
            <span className="tk-qf-count">{taskCounts.starred}</span>
          </button>
          <button
            onClick={() => onSelectQuickFilter("today")}
            className={cn(
              "tk-qf-item",
              quickFilter === "today"
                ? "active"
                : "hover:bg-soft text-ink-2"
            )}
          >
            <div className="flex items-center gap-2">
              <CalendarIcon size={16} />
              <span className="font-medium">Today</span>
            </div>
            <span className="tk-qf-count">{taskCounts.today}</span>
          </button>
          <button
            onClick={() => onSelectQuickFilter("upcoming")}
            className={cn(
              "tk-qf-item",
              quickFilter === "upcoming"
                ? "active"
                : "hover:bg-soft text-ink-2"
            )}
          >
            <div className="flex items-center gap-2">
              <CalendarDays size={16} />
              <span className="font-medium">Upcoming</span>
            </div>
            <span className="tk-qf-count">{taskCounts.upcoming}</span>
          </button>
          <button
            onClick={() => onSelectQuickFilter("overdue")}
            className={cn(
              "tk-qf-item",
              quickFilter === "overdue"
                ? "active tk-qf-red"
                : "tk-qf-red"
            )}
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span className="font-medium">Overdue</span>
            </div>
            <span className="tk-qf-count">{taskCounts.overdue}</span>
          </button>
        </div>
      </div>

      {/* Projects */}
      <div className="tk-side-card">
        <div className="tk-side-head tk-projects-head">
          <h3>Projects</h3>
          <Button variant="ghost" size="icon" className="tk-proj-add" onClick={onCreateProject}>
            <Plus size={14} />
          </Button>
        </div>
        <div className="tk-proj-list">
          {projects.map((project) => (
            <button
              key={project.id}
              onClick={() => onSelectProject(project.id === selectedProject ? "" : project.id)}
              className={cn(
                "tk-proj-item",
                selectedProject === project.id
                  ? "active"
                  : "hover:bg-soft text-ink-2"
              )}
            >
              <div className="flex items-center gap-2">
                <div
                  className="tk-dot"
                  style={{ backgroundColor: project.color }}
                />
                <span className="font-medium text-sm truncate">{project.name}</span>
              </div>
              <span className="tk-proj-count">{project.taskCount}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Categories */}
      <div className="tk-side-card tk-advanced-card">
        <h3 className="font-semibold text-foreground mb-3">Categories</h3>
        <div className="space-y-1">
          {taskCategories.map((category) => (
            <button
              key={category.id}
              onClick={() => onSelectCategory(category.id === selectedCategory ? "" : category.id)}
              className={cn(
                "w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors",
                selectedCategory === category.id
                  ? "active"
                  : "hover:bg-soft text-ink-2"
              )}
            >
              <category.icon size={16} style={{ color: category.color }} />
              <span className="font-medium text-sm">{category.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Options */}
      <div className="tk-side-card tk-advanced-card">
        <h3 className="font-semibold text-foreground mb-3">Options</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">Show Completed</span>
            <Switch
              checked={showCompleted}
              onCheckedChange={onToggleShowCompleted}
              className="data-[state=checked]:bg-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================
// MAIN TASKS PAGE COMPONENT
// ============================================

const TasksPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);

  // State
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch projects from API for sidebar
  const [apiProjects, setApiProjects] = useState<Project[]>([]);
  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const res = await api.get("/projects");
        const raw = extractApiArray<any>(res.data);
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
  const [viewMode, setViewMode] = useState<"list" | "grid" | "kanban">("list");
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProject, setSelectedProject] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [showCompleted, setShowCompleted] = useState(true);
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [quickFilter, setQuickFilter] = useState<"" | "today" | "upcoming" | "overdue">("");
  const [sortBy, setSortBy] = useState<"dueDate" | "priority" | "created" | "title">("dueDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);

  useEffect(() => {
    const openCreateTask = () => {
      setCurrentTask(null);
      setIsFormOpen(true);
    };
    window.addEventListener("zodo:tasks-create", openCreateTask);
    return () => window.removeEventListener("zodo:tasks-create", openCreateTask);
  }, []);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [currentTask, setCurrentTask] = useState<Task | null>(null);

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

  const syncTaskIntoState = useCallback((nextTask: Task) => {
    setTasks((prev) => prev.map((task) => (task.id === nextTask.id ? nextTask : task)));
    setCurrentTask((prev) => (prev?.id === nextTask.id ? nextTask : prev));
  }, []);

  const prependTaskIntoState = useCallback((nextTask: Task) => {
    setTasks((prev) => [nextTask, ...prev.filter((task) => task.id !== nextTask.id)]);
  }, []);

  // Calculate task counts
  const taskCounts = useMemo(() => {
    return {
      all: tasks.filter((t) => t.status !== "cancelled").length,
      today: tasks.filter((t) => t.dueDate && isDueToday(t) && t.status !== "completed").length,
      upcoming: tasks.filter((t) => t.dueDate && isDueSoon(t) && t.status !== "completed").length,
      overdue: tasks.filter((t) => isOverdue(t)).length,
      starred: tasks.filter((t) => t.isStarred && t.status !== "completed").length,
      completed: tasks.filter((t) => t.status === "completed").length,
    };
  }, [tasks]);

  // Filter and sort tasks
  const filteredTasks = useMemo(() => {
    let result = tasks.filter((task) => task.status !== "cancelled");

    // Filter by tab
    if (activeTab === "todo") {
      result = result.filter((t) => t.status === "todo");
    } else if (activeTab === "in_progress") {
      result = result.filter((t) => t.status === "in_progress");
    } else if (activeTab === "in_review") {
      result = result.filter((t) => t.status === "in_review");
    } else if (activeTab === "completed") {
      result = result.filter((t) => t.status === "completed");
    }

    // Quick filter (sidebar)
    if (quickFilter === "today") {
      result = result.filter((t) => isDueToday(t) && t.status !== "completed");
    } else if (quickFilter === "upcoming") {
      result = result.filter((t) => isDueSoon(t) && t.status !== "completed");
    } else if (quickFilter === "overdue") {
      result = result.filter((t) => isOverdue(t));
    }

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          t.description?.toLowerCase().includes(query) ||
          t.project?.toLowerCase().includes(query) ||
          t.tags?.some((tag) => tag.toLowerCase().includes(query))
      );
    }

    // Filter by project
    if (selectedProject) {
      result = result.filter((t) => t.projectId === selectedProject);
    }

    // Filter by category
    if (selectedCategory) {
      result = result.filter((t) => t.category === selectedCategory);
    }

    // Filter completed
    if (!showCompleted) {
      result = result.filter((t) => t.status !== "completed");
    }

    // Filter starred
    if (showStarredOnly) {
      result = result.filter((t) => t.isStarred);
    }

    // Sort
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
  }, [tasks, activeTab, searchQuery, selectedProject, selectedCategory, showCompleted, showStarredOnly, quickFilter, sortBy, sortOrder]);

  // Group tasks by status for Kanban view
  const tasksByStatus = useMemo(() => {
    return taskStatuses.reduce((acc, status) => {
      acc[status.id] = filteredTasks.filter((t) => t.status === status.id);
      return acc;
    }, {} as Record<string, Task[]>);
  }, [filteredTasks]);

  // Kanban drag-and-drop status change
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

  // Stats
  const todoCount = tasks.filter((t) => t.status === "todo").length;
  const inProgressCount = tasks.filter((t) => t.status === "in_progress").length;
  const inReviewCount = tasks.filter((t) => t.status === "in_review").length;
  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const suggestedTask = tasks.filter(isOverdue).sort((a, b) => (a.dueDate?.getTime() || 0) - (b.dueDate?.getTime() || 0))[0];
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);
  const plannedFocusMinutes = tasks.filter((task) => task.status !== "completed" && task.status !== "cancelled" && task.dueDate && task.dueDate >= weekStart && task.dueDate < weekEnd)
    .reduce((minutes, task) => minutes + (task.estimatedTime || 0), 0);
  const availableFocusHours = Math.max(0, (600 - plannedFocusMinutes) / 60);
  const availableFocusPercent = Math.round(availableFocusHours * 10);

  return (
    <div className="tasks-reference min-h-screen bg-[#f0f2f8]">

      <main className="tk-page">
        <div className="tk-page-content">
          <div className="tk-head">
            <div><h1 className="tk-title">Tasks</h1><p className="tk-subtitle">Manage and track your tasks efficiently</p></div>
            <div className="tk-head-actions">
              <div className="tk-view-switch" role="group" aria-label="View mode">
                <button type="button" className={cn("tk-view-btn", viewMode === "list" && "active")} aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}><List size={14}/> List</button>
                <button type="button" className={cn("tk-view-btn", viewMode === "grid" && "active")} aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")}><LayoutGrid size={14}/> Grid</button>
                <button type="button" className={cn("tk-view-btn", viewMode === "kanban" && "active")} aria-pressed={viewMode === "kanban"} onClick={() => setViewMode("kanban")}><KanbanSquare size={14}/> Kanban</button>
              </div>
              <button type="button" className="tk-mobile-filter" onClick={() => setShowMobileSidebar(!showMobileSidebar)}><Filter size={15}/> Filters</button>
              <span className="tk-coachmark"><CoachMark label="About follow-up tasks">Choose an owner and a due date, then save the task. A click on Add Task alone does not create a record.</CoachMark></span>
              <button type="button" data-testid="demo-add-task" className="tk-addtask-btn md:hidden" onClick={() => { setCurrentTask(null); setIsFormOpen(true); }}><Plus size={15}/> Add Task <ChevronDown size={12}/></button>
            </div>
          </div>
          {/* Stats Cards */}
          <div className="tk-stats">
            <StatCard
              title="Total Tasks"
              value={taskCounts.all}
              subtitle={`${taskCounts.completed} completed`}
              icon={ListTodo}
              color="#6637F4"
            />
            <StatCard
              title="To Do"
              value={todoCount}
              icon={Circle}
              color="#28c76f"
              delay={0.1}
            />
            <StatCard
              title="In Progress"
              value={inProgressCount}
              icon={Play}
              color="#3B82F6"
              delay={0.2}
            />
            <StatCard
              title="Overdue"
              value={taskCounts.overdue}
              icon={AlertCircle}
              color="#EF4444"
              delay={0.3}
            />
            <StatCard
              title="Completed"
              value={completedCount}
              icon={CheckCircle2}
              color="#10B981"
              delay={0.4}
            />
          </div>

          <div className="tk-layout">
            {/* Sidebar — hidden on mobile unless toggled */}
            <div className={cn(
              "tk-left-col",
              showMobileSidebar && "tk-mobile-open"
            )}>
              <TaskSidebar
                selectedProject={selectedProject}
                onSelectProject={setSelectedProject}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                showCompleted={showCompleted}
                onToggleShowCompleted={() => setShowCompleted(!showCompleted)}
                showStarredOnly={showStarredOnly}
                onToggleStarredOnly={() => setShowStarredOnly(!showStarredOnly)}
                taskCounts={taskCounts}
                quickFilter={quickFilter}
                onSelectQuickFilter={(f) => setQuickFilter(f === quickFilter ? "" : f)}
                projects={projects}
                onCreateProject={() => navigate("/projects/add")}
              />
            </div>

            {/* Main Content */}
            <div className="tk-center-col">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn("tk-list-card", viewMode === "grid" && "tk-view-grid")}
              >
                {/* Tabs & Filters */}
                <div className="tk-list-header">
                  <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <div className="tk-tabs-wrap">
                      <TabsList className="tk-tabs">
                        <TabsTrigger value="all" className="tk-tab">
                          All ({taskCounts.all})
                        </TabsTrigger>
                        <TabsTrigger value="todo" className="tk-tab">
                          To Do ({todoCount})
                        </TabsTrigger>
                        <TabsTrigger value="in_progress" className="tk-tab">
                          In Progress ({inProgressCount})
                        </TabsTrigger>
                        <TabsTrigger value="in_review" className="tk-tab">
                          In Review ({inReviewCount})
                        </TabsTrigger>
                        <TabsTrigger value="completed" className="tk-tab">
                          Completed ({completedCount})
                        </TabsTrigger>
                      </TabsList>
                    </div>

                    {/* Search & Sort */}
                    <div className="tk-list-tools">
                      <div className="tk-list-search">
                        <Search size={15} />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search tasks..."
                          className="tk-list-search-input"
                        />
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" className="tk-sort-btn">
                            {sortOrder === "asc" ? <SortAsc size={16} /> : <SortDesc size={16} />}
                            Sort
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 rounded-md">
                          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuCheckboxItem
                            checked={sortBy === "dueDate"}
                            onCheckedChange={() => setSortBy("dueDate")}
                            className="rounded-md"
                          >
                            Due Date
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuCheckboxItem
                            checked={sortBy === "priority"}
                            onCheckedChange={() => setSortBy("priority")}
                            className="rounded-md"
                          >
                            Priority
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuCheckboxItem
                            checked={sortBy === "created"}
                            onCheckedChange={() => setSortBy("created")}
                            className="rounded-md"
                          >
                            Created Date
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuCheckboxItem
                            checked={sortBy === "title"}
                            onCheckedChange={() => setSortBy("title")}
                            className="rounded-md"
                          >
                            Title
                          </DropdownMenuCheckboxItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                            className="rounded-md"
                          >
                            {sortOrder === "asc" ? "Descending" : "Ascending"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </Tabs>
                </div>

                {/* Content */}
                <AnimatePresence mode="wait">
                  {viewMode === "list" && (
                    <motion.div
                      key="list"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      {isLoading ? (
                        <div className="p-12 text-center">
                          <RefreshCw size={32} className="text-muted-foreground mx-auto mb-3 animate-spin" />
                          <p className="text-muted-foreground font-medium">Loading tasks...</p>
                        </div>
                      ) : filteredTasks.length === 0 ? (
                        <div className="p-12 text-center">
                          <ListTodo size={48} className="text-ink-2 mx-auto mb-3" />
                          <p className="text-muted-foreground font-medium">No tasks found</p>
                          <p className="text-ink-2 text-sm">Try adjusting your filters or create a new task</p>
                        </div>
                      ) : (
                        <div>
                          {filteredTasks.map((task) => (
                            <TaskListItem
                              key={task.id}
                              task={task}
                              onToggleComplete={() => handleToggleComplete(task)}
                              onToggleStar={() => handleToggleStar(task)}
                              onDuplicate={() => handleDuplicateTask(task)}
                              onArchive={() => handleArchiveTask(task)}
                              onClick={() => {
                                setCurrentTask(task);
                                setIsDetailsOpen(true);
                              }}
                              onEdit={() => {
                                setCurrentTask(task);
                                setIsFormOpen(true);
                              }}
                              onDelete={() => {
                                setCurrentTask(task);
                                setIsDeleteAlertOpen(true);
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {viewMode === "grid" && (
                    <motion.div
                      key="grid"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="p-6"
                    >
                      {isLoading ? (
                        <div className="text-center py-12">
                          <RefreshCw size={32} className="text-muted-foreground mx-auto mb-3 animate-spin" />
                          <p className="text-muted-foreground font-medium">Loading tasks...</p>
                        </div>
                      ) : filteredTasks.length === 0 ? (
                        <div className="text-center py-12">
                          <ListTodo size={48} className="text-ink-2 mx-auto mb-3" />
                          <p className="text-muted-foreground font-medium">No tasks found</p>
                          <p className="text-ink-2 text-sm">Try adjusting your filters</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                          {filteredTasks.map((task, index) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              onToggleComplete={() => handleToggleComplete(task)}
                              onToggleStar={() => handleToggleStar(task)}
                              onClick={() => {
                                setCurrentTask(task);
                                setIsDetailsOpen(true);
                              }}
                              onEdit={() => {
                                setCurrentTask(task);
                                setIsFormOpen(true);
                              }}
                              onDelete={() => {
                                setCurrentTask(task);
                                setIsDeleteAlertOpen(true);
                              }}
                              delay={index * 0.05}
                            />
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {viewMode === "kanban" && (
                    <motion.div
                      key="kanban"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="p-6 overflow-x-auto"
                    >
                      <div className="flex gap-6 min-w-max">
                        {taskStatuses.slice(0, -1).map((status) => (
                          <KanbanColumn
                            key={status.id}
                            status={status}
                            tasks={tasksByStatus[status.id] || []}
                            onTaskClick={(task) => {
                              setCurrentTask(task);
                              setIsDetailsOpen(true);
                            }}
                            onToggleComplete={handleToggleComplete}
                            onToggleStar={handleToggleStar}
                            onEdit={(task) => {
                              setCurrentTask(task);
                              setIsFormOpen(true);
                            }}
                            onDelete={(task) => {
                              setCurrentTask(task);
                              setIsDeleteAlertOpen(true);
                            }}
                            onStatusChange={handleKanbanStatusChange}
                          />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>

            <div className="tk-right-col">
              <TaskOverview
                tasks={tasks.filter((task) => task.status !== "cancelled")}
                total={taskCounts.all}
                todo={todoCount}
                inProgress={inProgressCount}
                overdue={taskCounts.overdue}
                completed={completedCount}
              />
              <section className="tk-ai-card">
                <div className="tk-ai-head"><Sparkles size={17}/> AI Suggestions <span className="tk-ai-badge">AI</span></div>
                <p>{suggestedTask ? `“${suggestedTask.title}” is overdue. Review it or choose a new due date.` : `You have ${availableFocusHours.toFixed(1)}h of focus time available this week. Schedule deep work sessions.`}</p>
                <div className="tk-ai-actions">
                  <button type="button" className="tk-ai-accept" onClick={() => { if (suggestedTask) { setCurrentTask(suggestedTask); setIsDetailsOpen(true); } else { setCurrentTask(null); setIsFormOpen(true); } }}>Accept</button>
                  <button type="button" className="tk-ai-resched" onClick={() => { if (suggestedTask) { setCurrentTask(suggestedTask); setIsFormOpen(true); } else navigate("/calendar"); }}>Reschedule</button>
                </div>
              </section>
              <section className="tk-side-card tk-focus-card">
                <h2 className="tk-side-head">Focus Time</h2>
                <div className="tk-focus-body">
                  <div><div className="tk-focus-value"><strong>{availableFocusHours.toFixed(1)}h</strong> / 10h</div><span className="tk-focus-sub">available this week</span></div>
                  <svg className="tk-ring big" viewBox="0 0 60 60" role="img" aria-label={`${availableFocusPercent}% focus time available`}><circle cx="30" cy="30" r="26" fill="none" stroke="#e9e9f2" strokeWidth="5"/><circle cx="30" cy="30" r="26" fill="none" stroke="#28c76f" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${availableFocusPercent * 1.634} 163.4`} transform="rotate(-90 30 30)"/><text x="30" y="34" textAnchor="middle" fontSize="12" fontWeight="700" fill="#141428">{availableFocusPercent}%</text></svg>
                </div>
                <div className="tk-focus-bar"><span style={{ width: `${availableFocusPercent}%` }}/></div>
                <div className="tk-focus-quote"><span>“Focus on progress, not perfection.”</span></div>
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Dialogs */}
      <TaskFormDialog
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setCurrentTask(null);
        }}
        task={currentTask}
        onSubmit={currentTask ? handleEditTask : handleAddTask}
        projects={projects}
      />

      <TaskDetailsDialog
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setCurrentTask(null);
        }}
        task={currentTask}
        onEdit={() => {
          setIsDetailsOpen(false);
          setIsFormOpen(true);
        }}
        onDelete={() => {
          setIsDeleteAlertOpen(true);
        }}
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
