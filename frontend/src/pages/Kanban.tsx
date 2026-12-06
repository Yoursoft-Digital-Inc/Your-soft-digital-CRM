import { demoActionCompleted } from "@/features/guidance/events";
import { CoachMark } from "@/features/guidance/CoachMark";
import { toast } from "@/hooks/use-toast";
// src/pages/Kanban.tsx — Kanban Board on the Planora "Deals" board (lanes + deal cards).
import React, { useCallback, useEffect, useState, useRef } from "react";
import { isAxiosError } from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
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
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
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
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  MoreHorizontal,
  Trash2,
  Edit3,
  CheckCircle2,
  Circle,
  Timer,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { getKanbanTasks, createTask, updateTask, updateTaskStatus, deleteTask } from "@/features/tasks";
import { MobileCreateFab } from "@/features/clients/components/responsive-helpers";
import { useLocation } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";
import { showDemoBlockedToast } from "@/features/demo/demo-safety";
// Planora template kit
import TplIcon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Avatar as TAvatar, Card, Chip, PageHead, Ring, SearchInput, Select as TSelect } from "@/components/planora/tpl/ui";
import { hueOf } from "@/components/planora/tpl/format";
import { formatKanbanAssignee } from "./kanban-assignee";

import "./kanban-planora.css";

// ============================================
// TYPES
// ============================================

interface KanbanTask {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority?: "low" | "medium" | "high" | "urgent";
  tags: string[];
  assignee?: string;
  dueDate?: string;
  createdAt?: string;
}

interface KanbanColumn {
  id: string;
  title: string;
  tasks: KanbanTask[];
  color: "teal" | "gold" | "purple" | "green";
  /** template icon name (components/planora/tpl/Icon.tsx) */
  icon: string;
  /** roofing production stage shown under the lane name */
  caption: string;
}

// ============================================
// THEME (template tokens — work in light and dark)
// ============================================

const LANE_COLOR: Record<KanbanColumn["color"], string> = {
  teal: "var(--blue)",
  gold: "var(--amber)",
  purple: "var(--accent)",
  green: "var(--green)",
};

const priorityColors = {
  low: { tone: "muted", label: "Low" },
  medium: { tone: "blue", label: "Medium" },
  high: { tone: "amber", label: "High" },
  urgent: { tone: "red", label: "Urgent" },
};

const PRIORITY_OPTIONS = [
  { value: "all", label: "All Priorities" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const defaultColumns: KanbanColumn[] = [
  { id: "todo", title: "To Do", tasks: [], color: "teal", icon: "list", caption: "Scheduled — waiting on crew" },
  { id: "in-progress", title: "In Progress", tasks: [], color: "gold", icon: "clock", caption: "Crew on the roof" },
  { id: "review", title: "Review", tasks: [], color: "purple", icon: "eye", caption: "Quality walkthrough" },
  { id: "done", title: "Done", tasks: [], color: "green", icon: "checkCircle", caption: "Signed off by homeowner" },
];

const demoColumns: KanbanColumn[] = defaultColumns.map((column) => ({
  ...column,
  tasks: ({
    todo: [
      { id: "demo-k-1", title: "Prepare Johnson Residence proposal", description: "Confirm shingle colour and warranty options with Sarah Johnson.", status: "todo", priority: "high", tags: ["estimate", "residential"], assignee: "Maya Lee", dueDate: "2026-09-02" },
      { id: "demo-k-2", title: "Upload Northview roof photos", description: "Add inspection photos and moisture scan to the job folder.", status: "todo", priority: "medium", tags: ["files", "inspection"], assignee: "Alex Grant", dueDate: "2026-09-03" },
      { id: "demo-k-3", title: "Confirm Wilson site access", description: "Coordinate commercial roof access with the property manager.", status: "todo", priority: "low", tags: ["commercial"], assignee: "Demo Admin", dueDate: "2026-09-04" },
    ],
    "in-progress": [
      { id: "demo-k-4", title: "Generate Johnson roof estimate", description: "Review AI measurement output and finalize labour pricing.", status: "in-progress", priority: "high", tags: ["ai-estimate"], assignee: "Demo Admin", dueDate: "2026-09-01" },
    ],
    review: [
      { id: "demo-k-5", title: "Review Northview progress invoice", description: "Validate completed membrane area before approval.", status: "review", priority: "medium", tags: ["invoice", "commercial"], assignee: "Priya Shah", dueDate: "2026-09-02" },
      { id: "demo-k-6", title: "Patel inspection report approval", description: "Final quality check before sending the sample report.", status: "review", priority: "low", tags: ["inspection"], assignee: "Maya Lee", dueDate: "2026-09-01" },
    ],
    done: [
      { id: "demo-k-7", title: "Patel emergency leak repair", description: "Repair completed and homeowner sign-off recorded.", status: "done", priority: "high", tags: ["completed"], assignee: "Crew A", dueDate: "2026-08-29" },
      { id: "demo-k-8", title: "Johnson storm inspection", description: "Roof inspection and damage notes completed.", status: "done", priority: "medium", tags: ["inspection"], assignee: "Alex Grant", dueDate: "2026-08-28" },
    ],
  } as Record<string, KanbanTask[]>)[column.id] || [],
}));

const statusToColumnId: Record<string, string> = {
  TODO: "todo",
  PENDING: "todo",
  IN_PROGRESS: "in-progress",
  REVIEW: "review",
  DONE: "done",
  COMPLETED: "done",
};

const columnIdToStatus: Record<string, string> = {
  "todo": "TODO",
  "in-progress": "IN_PROGRESS",
  "review": "REVIEW",
  "done": "DONE",
};

const kanbanTaskDragType = "application/x-zodo-kanban-task";

const taskErrorMessage = (error: unknown, fallback: string) => {
  const message = isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message
    : error instanceof Error ? error.message : undefined;
  return typeof message === "string" && message.trim() ? message : fallback;
};

const dueInfo = (dueDate: string | undefined, isDone: boolean) => {
  const due = dueDate ? new Date(dueDate) : null;
  if (!due || Number.isNaN(+due)) return null;
  const days = Math.round((+new Date(due.toDateString()) - +new Date(new Date().toDateString())) / 86400000);
  return {
    label: due.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    tone: isDone ? "" : days < 0 ? "late" : days <= 2 ? "soon" : "",
  };
};

// ============================================
// TASK CARD COMPONENT — template `.dcard`
// ============================================

const TaskCard = React.forwardRef<HTMLDivElement, {
  task: KanbanTask;
  index?: number;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (newStatus: string) => void;
  columnColor: KanbanColumn["color"];
  canUpdate: boolean;
  canDelete: boolean;
  isSaving?: boolean;
}>(function TaskCard({
  task,
  index = 0,
  onEdit,
  onDelete,
  onMove,
  columnColor,
  canUpdate,
  canDelete,
  isSaving = false,
}, ref) {
  const [isDragging, setIsDragging] = useState(false);
  const { isMobile } = useIsMobile();

  const handleDragStart = (e: React.DragEvent) => {
    if (!canUpdate || isSaving) {
      e.preventDefault();
      return;
    }
    setIsDragging(true);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(kanbanTaskDragType, task.id);
    e.dataTransfer.setData("taskId", task.id);
    e.dataTransfer.setData("sourceColumn", task.status);
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  const isDone = task.status === "done";
  const due = dueInfo(task.dueDate, isDone);
  const priority = task.priority ? priorityColors[task.priority] : null;

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
    >
      <article
        data-testid={`demo-kanban-card-${task.id}`}
        draggable={canUpdate && !isSaving}
        aria-busy={isSaving}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className={cn("dcard pl-kb-card", isDragging && "is-drag", (!canUpdate || isSaving) && "is-static")}
        style={{ "--i": index, "--sc": LANE_COLOR[columnColor] } as React.CSSProperties}
      >
        <div className="dcard-top">
          <span className="dcard-title">
            <strong data-testid={`kanban-task-title-${task.id}`}>{task.title}</strong>
            {task.description ? <small>{task.description}</small> : null}
          </span>

          {(canUpdate || canDelete) && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={isSaving}
                aria-label={`Actions for ${task.title}`}
                className={cn("pl-kb-dots", isMobile ? "h-11 w-11" : "h-7 w-7")}
              >
                {isSaving ? <Loader2 size={15} className="animate-spin" /> : <MoreHorizontal size={16} />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              {canUpdate && <>
              <DropdownMenuItem onClick={onEdit} className="rounded-md">
                <Edit3 size={14} className="mr-2" />
                Edit Task
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onMove("todo")}
                className="rounded-md"
                disabled={task.status === "todo"}
              >
                <Circle size={14} className="mr-2 text-info" />
                Move to To Do
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onMove("in-progress")}
                className="rounded-md"
                disabled={task.status === "in-progress"}
              >
                <Timer size={14} className="mr-2 text-warning-ink" />
                Move to In Progress
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onMove("review")}
                className="rounded-md"
                disabled={task.status === "review"}
              >
                <AlertCircle size={14} className="mr-2 text-primary" />
                Move to Review
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onMove("done")}
                className="rounded-md"
                disabled={task.status === "done"}
              >
                <CheckCircle2 size={14} className="mr-2 text-success" />
                Move to Done
              </DropdownMenuItem>
              </>}
              {canUpdate && canDelete && <DropdownMenuSeparator />}
              {canDelete && <DropdownMenuItem
                onClick={onDelete}
                className="rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <Trash2 size={14} className="mr-2" />
                Delete Task
              </DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>}
        </div>

        {priority || task.tags.length > 0 ? (
          <div className="pl-kb-chips">
            {priority ? <Chip tone={priority.tone} dot className="sm">{priority.label}</Chip> : null}
            {task.tags.slice(0, 3).map((tag) => (
              <Chip key={tag} tone="muted" className="sm">#{tag}</Chip>
            ))}
            {task.tags.length > 3 ? <Chip tone="muted" className="sm">+{task.tags.length - 3}</Chip> : null}
          </div>
        ) : null}

        <div className="dcard-foot">
          <span className={cn("dcard-close", due?.tone)}>
            <TplIcon name={isDone ? "checkCircle" : "calendar"} size={13} />
            {due ? due.label : "No due date"}
          </span>
          {task.assignee ? (
            <span className="pl-kb-owner" data-tip={task.assignee}>
              <TAvatar name={task.assignee} hue={hueOf(task.assignee)} size={26} />
              <em>{task.assignee}</em>
            </span>
          ) : (
            <span className="pl-kb-owner is-empty">
              <TplIcon name="user" size={13} />
              <em>Unassigned</em>
            </span>
          )}
        </div>
      </article>
    </motion.div>
  );
});

// ============================================
// KANBAN COLUMN COMPONENT — template `.lane`
// ============================================

const KanbanColumnComponent = ({
  column,
  index = 0,
  onAddTask,
  onEditTask,
  onDeleteTask,
  onMoveTask,
  onDrop,
  canCreate,
  canUpdate,
  canDelete,
  savingTaskIds,
}: {
  column: KanbanColumn;
  index?: number;
  onAddTask: () => void;
  onEditTask: (task: KanbanTask) => void;
  onDeleteTask: (taskId: string) => void;
  onMoveTask: (taskId: string, newStatus: string) => void;
  onDrop: (taskId: string, targetColumn: string) => void;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  savingTaskIds: Set<string>;
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef<number | null>(null);

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRef.current !== null) {
      cancelAnimationFrame(autoScrollRef.current);
      autoScrollRef.current = null;
    }
  }, []);

  const resetDragState = useCallback(() => {
    setIsDragOver(false);
    stopAutoScroll();
  }, [stopAutoScroll]);

  useEffect(() => {
    window.addEventListener("dragend", resetDragState);
    return () => {
      window.removeEventListener("dragend", resetDragState);
      stopAutoScroll();
    };
  }, [resetDragState, stopAutoScroll]);

  useEffect(() => {
    if (!canUpdate) resetDragState();
  }, [canUpdate, resetDragState]);

  // Auto-scroll when dragging near edges
  const handleDragOver = (e: React.DragEvent) => {
    if (!canUpdate || !Array.from(e.dataTransfer.types).includes(kanbanTaskDragType)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setIsDragOver(true);

    const container = scrollContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const edgeThreshold = 60; // px from edge to trigger scroll
    const scrollSpeed = 8;

    stopAutoScroll();

    if (y < edgeThreshold) {
      // Near top — scroll up
      const doScroll = () => {
        if (container.scrollTop > 0) {
          container.scrollTop -= scrollSpeed;
          autoScrollRef.current = requestAnimationFrame(doScroll);
        }
      };
      autoScrollRef.current = requestAnimationFrame(doScroll);
    } else if (y > rect.height - edgeThreshold) {
      // Near bottom — scroll down
      const doScroll = () => {
        if (container.scrollTop < container.scrollHeight - container.clientHeight) {
          container.scrollTop += scrollSpeed;
          autoScrollRef.current = requestAnimationFrame(doScroll);
        }
      };
      autoScrollRef.current = requestAnimationFrame(doScroll);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    resetDragState();
  };

  const handleDrop = (e: React.DragEvent) => {
    resetDragState();
    if (!canUpdate || !Array.from(e.dataTransfer.types).includes(kanbanTaskDragType)) return;
    e.preventDefault();
    e.stopPropagation();
    const taskId = e.dataTransfer.getData(kanbanTaskDragType);
    const sourceColumn = e.dataTransfer.getData("sourceColumn");
    if (taskId && sourceColumn !== column.id) {
      onDrop(taskId, column.id);
    }
  };

  const count = column.tasks.length;

  return (
    <Card
      data-testid={`demo-kanban-column-${column.id}`}
      role="region"
      aria-label={`${column.title} tasks`}
      className={cn("lane pl-kb-lane", isDragOver && "over", canUpdate && "armed")}
      d={260 + index * 70}
      style={{ "--sc": LANE_COLOR[column.color] }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="lane-head rv" style={{ "--i": 0 } as React.CSSProperties}>
        <span className="lane-name">
          <i />
          <span className="pl-kb-lane-title">{column.title}</span>
          <em>{count}</em>
        </span>
        <b>{count} {count === 1 ? "task" : "tasks"}</b>
      </header>
      <p className="pl-kb-caption rv" style={{ "--i": 1 } as React.CSSProperties}>{column.caption}</p>

      {/* Cards — the lane body scrolls; dragging near its edges auto-scrolls */}
      <div
        ref={scrollContainerRef}
        data-testid={`kanban-dropzone-${column.id}`}
        className="lane-body pl-kb-body"
      >
        <AnimatePresence mode="popLayout">
          {column.tasks.map((task, i) => (
            <TaskCard
              key={task.id}
              task={task}
              index={i}
              columnColor={column.color}
              onEdit={() => onEditTask(task)}
              onDelete={() => onDeleteTask(task.id)}
              onMove={(newStatus) => onMoveTask(task.id, newStatus)}
              canUpdate={canUpdate}
              canDelete={canDelete}
              isSaving={savingTaskIds.has(task.id)}
            />
          ))}
        </AnimatePresence>

        {isDragOver && count > 0 ? <div className="lane-drop">Drop here to move to {column.title}</div> : null}

        {count === 0 ? (
          <div className="lane-empty pl-kb-lane-empty">
            {isDragOver ? (
              <>
                <TplIcon name="arrowDown" size={18} />
                Drop here to add to {column.title}
              </>
            ) : (
              <>
                <Illustration name="crewLadder" />
                <span>No work cards in this stage</span>
              </>
            )}
          </div>
        ) : null}
      </div>

      {canCreate ? (
        <button type="button" className="lane-add" onClick={onAddTask} aria-label={`Add task to ${column.title}`}>
          <TplIcon name="plus" size={15} stroke={2.4} /> New card
        </button>
      ) : null}
    </Card>
  );
};

// ============================================
// PAGE FRAME — `.pl-tpl` scope + the template's `<main>` entrance staging
// (same markup as Leads/tpl-kit TplPage, kept local so the page has no extra `@/` imports)
// ============================================

const KanbanFrame = ({ children, testId }: { children: React.ReactNode; testId?: string }) => {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 1700);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="pl-tpl" data-testid={testId}>
      <div className={cn("main quick", settled && "settled")} style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as React.CSSProperties}>
        <div className="deals-page pl-kb-page">{children}</div>
      </div>
    </div>
  );
};

// ============================================
// ADD/EDIT TASK DIALOG
// ============================================

const TaskDialog = ({
  isOpen,
  onClose,
  onSubmit,
  task,
  defaultStatus,
  demoMode = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (task: Partial<KanbanTask>) => Promise<boolean>;
  task?: KanbanTask | null;
  defaultStatus?: string;
  demoMode?: boolean;
}) => {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    status: defaultStatus || "todo",
    priority: "medium" as KanbanTask["priority"],
    tags: "",
    assignee: "",
    dueDate: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [saveError, setSaveError] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    setSaveError("");
    if (task) {
      setFormData({
        title: task.title || "",
        description: task.description || "",
        status: task.status || "todo",
        priority: task.priority || "medium",
        tags: task.tags?.join(", ") || "",
        assignee: task.assignee || "",
        dueDate: task.dueDate?.slice(0, 10) || "",
      });
    } else {
      setFormData({
        title: "",
        description: "",
        status: defaultStatus || "todo",
        priority: "medium",
        tags: "",
        assignee: "",
        dueDate: "",
      });
    }
  }, [task, defaultStatus, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || !formData.title.trim()) return;
    submitting.current = true;
    setIsLoading(true);
    setSaveError("");

    const taskData: Partial<KanbanTask> = {
      ...formData,
      tags: formData.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };

    if (task) {
      taskData.id = task.id;
    }

    try {
      if (await onSubmit(taskData)) onClose();
      else setSaveError("The task was not saved. Your changes are still here; please try again.");
    } catch (error) {
      setSaveError(taskErrorMessage(error, "The task was not saved. Please try again."));
    } finally {
      submitting.current = false;
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !submitting.current) onClose(); }}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
        <div className="zf-split-main">
        {/* Header */}
        <div className="zf-header">
          <div className="zf-header-icon"><CheckCircle2 size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {task ? "Edit Task" : "Create New Task"}
            </DialogTitle>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} aria-busy={isLoading} className="zf-body space-y-5">
          <fieldset disabled={isLoading} className="space-y-5">
          {/* Title */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Task Title <span className="text-destructive">*</span>
            </Label>
            <Input
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              placeholder="Enter task title..."
              required
              className="h-11 rounded-md border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Description
            </Label>
            <Textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Add a description..."
              className="min-h-[100px] rounded-md border-border focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(val) =>
                  setFormData({ ...formData, status: val })
                }
              >
                <SelectTrigger className="h-11 rounded-md border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="todo" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <Circle size={12} className="text-primary" />
                      To Do
                    </div>
                  </SelectItem>
                  <SelectItem value="in-progress" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <Timer size={12} className="text-warning-ink" />
                      In Progress
                    </div>
                  </SelectItem>
                  <SelectItem value="review" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={12} className="text-primary" />
                      Review
                    </div>
                  </SelectItem>
                  <SelectItem value="done" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={12} className="text-success" />
                      Done
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Priority</Label>
              <Select
                value={formData.priority}
                onValueChange={(val) =>
                  setFormData({
                    ...formData,
                    priority: val as KanbanTask["priority"],
                  })
                }
              >
                <SelectTrigger className="h-11 rounded-md border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="low" className="rounded-md">
                    <span className="text-ink-2">Low</span>
                  </SelectItem>
                  <SelectItem value="medium" className="rounded-md">
                    <span className="text-primary">Medium</span>
                  </SelectItem>
                  <SelectItem value="high" className="rounded-md">
                    <span className="text-warning-ink">High</span>
                  </SelectItem>
                  <SelectItem value="urgent" className="rounded-md">
                    <span className="text-destructive">Urgent</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Assignee & Due Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">{demoMode ? "Assignee" : "Assignee (read-only)"}</Label>
              <Input
                value={formData.assignee}
                readOnly={!demoMode}
                onChange={(e) =>
                  setFormData({ ...formData, assignee: e.target.value })
                }
                placeholder={demoMode ? "Enter name..." : "Unassigned"}
                className="h-11 rounded-md border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Due Date</Label>
              <Input
                type="date"
                value={formData.dueDate}
                onChange={(e) =>
                  setFormData({ ...formData, dueDate: e.target.value })
                }
                className="h-11 rounded-md border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Tags <span className="text-xs text-ink-2">(comma separated)</span>
            </Label>
            <Input
              value={formData.tags}
              onChange={(e) =>
                setFormData({ ...formData, tags: e.target.value })
              }
              placeholder="design, frontend, urgent..."
              className="h-11 rounded-md border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Actions */}
          </fieldset>
          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          <div className="zf-footer">
            <Button
              type="button"
              variant="outline"
              data-zf-secondary
              disabled={isLoading}
              onClick={() => { if (!submitting.current) onClose(); }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !formData.title.trim()}
              data-zf-primary
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin mr-2" />
              ) : null}
              {task ? "Update Task" : "Create Task"}
            </Button>
          </div>
        </form>
        </div>
        <FormAside
          variant="task"
          title="Move work forward"
          caption="Create tasks, set priority, and track them across the board."
        />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN COMPONENT
// ============================================

const KanbanPage: React.FC = () => {
  const { isMobile } = useIsMobile();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const canCreate = useCanPerformAction("tasks", "create") || demoMode;
  const canUpdate = useCanPerformAction("tasks", "update") || demoMode;
  const canDelete = useCanPerformAction("tasks", "delete") || demoMode;
  // State
  const [columns, setColumns] = useState<KanbanColumn[]>(defaultColumns);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPriority, setFilterPriority] = useState<string>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Dialog State
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<KanbanTask | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<string>("todo");
  const [taskToDelete, setTaskToDelete] = useState<KanbanTask | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteInFlight = useRef(false);
  const taskMutations = useRef(new Set<string>());
  const [savingTaskIds, setSavingTaskIds] = useState(new Set<string>());

  const setTaskSaving = (taskId: string, saving: boolean) => {
    if (saving) taskMutations.current.add(taskId);
    else taskMutations.current.delete(taskId);
    setSavingTaskIds(new Set(taskMutations.current));
  };

  // Load kanban data
  const loadKanban = async () => {
    setLoading(true);
    setLoadError("");
    if (demoMode) {
      setColumns(demoColumns.map((column) => ({ ...column, tasks: column.tasks.map((task) => ({ ...task, tags: [...task.tags] })) })));
      setLoading(false);
      return;
    }
    try {
      const data = await getKanbanTasks() as any[];

      const columnsMap = new Map<string, KanbanTask[]>();
      defaultColumns.forEach((col) => columnsMap.set(col.id, []));

      (data || []).forEach((col: any) => {
        const columnId = statusToColumnId[col.status] || "todo";
        const tasks = (col.tasks || []).map((task: any) => ({
          id: task.id,
          title: task.title || task.taskTitle || "",
          description: task.description || "",
          status: columnId,
          priority: (task.priority || "MEDIUM").toLowerCase(),
          tags: task.tags || [],
          assignee: formatKanbanAssignee(task.assignedTo),
          dueDate: task.dueDate,
          createdAt: task.createdAt,
        }));
        columnsMap.set(columnId, tasks);
      });

      const mergedColumns = defaultColumns.map((defaultCol) => ({
        ...defaultCol,
        tasks: columnsMap.get(defaultCol.id) || [],
      }));
      setColumns(mergedColumns);
    } catch (err) {
      console.error("Failed to load kanban", err);
      setLoadError(taskErrorMessage(err, "Unable to load tasks. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKanban();
  }, [demoMode]);

  useEffect(() => {
    const create = () => {
      if (!canCreate) return;
      setEditingTask(null);
      setDefaultStatus("todo");
      setIsDialogOpen(true);
    };
    const filter = (event: Event) => {
      const value = (event as CustomEvent<string>).detail;
      if (["all", "low", "medium", "high", "urgent"].includes(value)) setFilterPriority(value);
    };
    window.addEventListener("zodo:kanban-create", create);
    window.addEventListener("zodo:kanban-priority", filter);
    return () => {
      window.removeEventListener("zodo:kanban-create", create);
      window.removeEventListener("zodo:kanban-priority", filter);
    };
  }, [canCreate]);

  // Handlers
  const handleAddTask = async (task: Partial<KanbanTask>) => {
    if (!canCreate) return false;
    if (demoMode) {
      const created: KanbanTask = { id: `demo-${Date.now()}`, title: task.title || "Untitled task", description: task.description, status: task.status || "todo", priority: task.priority || "medium", tags: task.tags || [], assignee: task.assignee, dueDate: task.dueDate, createdAt: new Date().toISOString() };
      setColumns((previous) => previous.map((column) => column.id === created.status ? { ...column, tasks: [created, ...column.tasks] } : column));
      return true;
    }
    try {
      const createdPayload = await createTask({
        title: task.title?.trim() || "",
        description: task.description || "",
        status: columnIdToStatus[task.status || "todo"] || "TODO",
        priority: (task.priority || "medium").toUpperCase(),
        dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : undefined,
        tags: task.tags || [],
      }) as any;
      const created: KanbanTask = {
        id: createdPayload.id,
        title: createdPayload.title || createdPayload.taskTitle || task.title || "",
        description: createdPayload.description || task.description || "",
        status: statusToColumnId[createdPayload.status] || task.status || "todo",
        priority: (createdPayload.priority || task.priority || "medium").toLowerCase(),
        tags: createdPayload.tags || task.tags || [],
        assignee: createdPayload.assignee || task.assignee || "",
        dueDate: createdPayload.dueDate || task.dueDate,
        createdAt: createdPayload.createdAt || new Date().toISOString(),
      };
      setColumns((prev) =>
        prev.map((col) =>
          col.id === created.status
            ? { ...col, tasks: [created, ...col.tasks] }
            : col
        )
      );
      return true;
    } catch (err) {
      console.error("Failed to create task", err);
      toast({ title: "Task was not saved", description: taskErrorMessage(err, "Please try again. No card was created."), variant: "destructive" });
      return false;
    }
  };

  const handleUpdateTask = async (task: Partial<KanbanTask>) => {
    if (!canUpdate || !task.id || taskMutations.current.has(task.id)) return false;

    if (demoMode) {
      setColumns((previous) => previous.map((column) => ({ ...column, tasks: column.id === task.status ? [{ ...column.tasks.find((item) => item.id === task.id), ...task } as KanbanTask, ...column.tasks.filter((item) => item.id !== task.id)] : column.tasks.filter((item) => item.id !== task.id) })));
      return true;
    }

    setTaskSaving(task.id, true);
    try {
      const updatedPayload = await updateTask(task.id, {
        title: task.title?.trim(),
        description: task.description,
        status: task.status ? columnIdToStatus[task.status] : undefined,
        priority: task.priority ? task.priority.toUpperCase() : undefined,
        dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
        tags: task.tags,
      }) as any;
      const updated: KanbanTask = {
        id: updatedPayload.id,
        title: updatedPayload.title || updatedPayload.taskTitle || task.title || "",
        description: updatedPayload.description || task.description || "",
        status: statusToColumnId[updatedPayload.status] || task.status || "todo",
        priority: (updatedPayload.priority || task.priority || "medium").toLowerCase(),
        tags: updatedPayload.tags || task.tags || [],
        assignee: updatedPayload.assignee || task.assignee || "",
        dueDate: updatedPayload.dueDate || task.dueDate,
        createdAt: updatedPayload.createdAt || task.createdAt,
      };
      setColumns((prev) =>
        prev.map((col) => ({
          ...col,
          tasks:
            col.id === updated.status
              ? [updated, ...col.tasks.filter((t) => t.id !== updated.id)]
              : col.tasks.filter((t) => t.id !== updated.id),
        }))
      );
      return true;
    } catch (err) {
      console.error("Failed to update task", err);
      toast({ title: "Task was not saved", description: taskErrorMessage(err, "Your task has not changed. Please try again."), variant: "destructive" });
      return false;
    } finally {
      setTaskSaving(task.id, false);
    }
  };

  const demoActionGuard = () => {
    if (!demoMode) return false;
    showDemoBlockedToast("Task deletion disabled");
    return true;
  };

  const requestDeleteTask = (taskId: string) => {
    if (demoActionGuard() || !canDelete || deleteInFlight.current || taskMutations.current.has(taskId)) return;
    const task = columns.flatMap((column) => column.tasks).find((item) => item.id === taskId);
    if (!task) return;
    setDeleteError("");
    setTaskToDelete(task);
  };

  const handleDeleteTask = async () => {
    if (!taskToDelete || deleteInFlight.current || taskMutations.current.has(taskToDelete.id) || demoActionGuard()) return;
    if (!canDelete) {
      setDeleteError("You no longer have permission to delete tasks.");
      return;
    }
    const taskId = taskToDelete.id;
    deleteInFlight.current = true;
    setTaskSaving(taskId, true);
    setIsDeleting(true);
    setDeleteError("");
    try {
      await deleteTask(taskId);
      setColumns((prev) => prev.map((col) => ({
        ...col,
        tasks: col.tasks.filter((task) => task.id !== taskId),
      })));
      setTaskToDelete(null);
      toast({ title: "Task deleted" });
    } catch (err) {
      setDeleteError(taskErrorMessage(err, "The task was not deleted. Please try again."));
    } finally {
      deleteInFlight.current = false;
      setIsDeleting(false);
      setTaskSaving(taskId, false);
    }
  };

  const handleMoveTask = async (taskId: string, newStatus: string) => {
    if (!canUpdate || taskMutations.current.has(taskId)) return;
    const task = columns.flatMap((column) => column.tasks).find((item) => item.id === taskId);
    if (!task || task.status === newStatus || !columns.some((column) => column.id === newStatus)) return;
    if (!demoMode) {
      setTaskSaving(taskId, true);
      try {
        const saved = await updateTaskStatus(taskId, columnIdToStatus[newStatus]);
        const savedStatus = typeof saved.status === "string" ? statusToColumnId[saved.status] || newStatus : newStatus;
        setColumns((previous) => {
          const current = previous.flatMap((column) => column.tasks).find((item) => item.id === taskId);
          if (!current) return previous;
          return previous.map((column) => ({
            ...column,
            tasks: column.id === savedStatus
              ? [{ ...current, status: savedStatus }, ...column.tasks.filter((item) => item.id !== taskId)]
              : column.tasks.filter((item) => item.id !== taskId),
          }));
        });
      } catch (error) {
        toast({ title: "Card was not moved", description: taskErrorMessage(error, "Your card remains in its previous stage. Please try again."), variant: "destructive" });
      } finally {
        setTaskSaving(taskId, false);
      }
      return;
    }
    setColumns((prev) => {
      let taskToMove: KanbanTask | undefined;

      const columnsWithoutTask = prev.map((col) => {
        const task = col.tasks.find((t) => t.id === taskId);
        if (task) {
          taskToMove = { ...task, status: newStatus };
        }
        return {
          ...col,
          tasks: col.tasks.filter((t) => t.id !== taskId),
        };
      });

      if (!taskToMove) return prev;

      return columnsWithoutTask.map((col) =>
        col.id === newStatus
          ? { ...col, tasks: [taskToMove!, ...col.tasks] }
          : col
      );
    });

    demoActionCompleted("kanban.moved");
  };

  const openAddDialog = (status: string = "todo") => {
    if (!canCreate) return;
    setEditingTask(null);
    setDefaultStatus(status);
    setIsDialogOpen(true);
  };

  const openEditDialog = (task: KanbanTask) => {
    if (!canUpdate || taskMutations.current.has(task.id)) return;
    setEditingTask(task);
    setDefaultStatus(task.status);
    setIsDialogOpen(true);
  };

  // Filter tasks
  const getFilteredColumns = () => {
    return columns.map((col) => ({
      ...col,
      tasks: col.tasks.filter((task) => {
        const matchesSearch =
          !searchQuery ||
          task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          task.description?.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesPriority =
          filterPriority === "all" || task.priority === filterPriority;
        return matchesSearch && matchesPriority;
      }),
    }));
  };


  const totalTasks = columns.reduce((acc, col) => acc + col.tasks.length, 0);

  // Loading State
  if (loading) {
    return (
      <KanbanFrame>
        <PageHead eyebrow="Production" title="Kanban Board" sub="Move work cards through each production stage." />
        <Card className="pl-kb-state" d={120} aria-busy="true">
          <Loader2 size={22} className="animate-spin" />
          <span>Loading Kanban Board...</span>
        </Card>
      </KanbanFrame>
    );
  }

  if (loadError) return (
    <KanbanFrame>
      <Card className="pl-kb-state pl-kb-error" d={80} role="alert">
        <Illustration name="crewLadder" />
        <div>
          <h1>Kanban Board</h1>
          <p>{loadError}</p>
          <button type="button" className="btn accent" onClick={() => void loadKanban()}>
            <TplIcon name="refresh" size={16} /> Retry
          </button>
        </div>
      </Card>
    </KanbanFrame>
  );

  const filteredColumns = getFilteredColumns();
  const shownTasks = filteredColumns.reduce((acc, col) => acc + col.tasks.length, 0);
  const filtersActive = Boolean(searchQuery) || filterPriority !== "all";
  const doneCount = columns.find((column) => column.id === "done")?.tasks.length ?? 0;
  const priorityLabel = PRIORITY_OPTIONS.find((option) => option.value === filterPriority)?.label;

  return (
    <KanbanFrame testId="demo-kanban">
      <PageHead
        eyebrow="Production"
        title="Kanban Board"
        sub="Move work cards through each production stage — from crew scheduling to homeowner sign-off."
      >
        <CoachMark label="About moving work cards">Drag a card, or use its action menu to choose a stage. The move is complete only after it has been saved.</CoachMark>
      </PageHead>

      {/* KPI strip — template Deals `.dk-row` */}
      <div className="dk-row pl-kb-kpis">
        {[{ id: "total", title: "Total Tasks", icon: "layers", color: "var(--accent)", count: totalTasks }, ...columns.map((column) => ({
          id: column.id, title: column.title, icon: column.icon, color: LANE_COLOR[column.color], count: column.tasks.length,
        }))].map((item, index) => {
          const share = totalTasks ? item.count / totalTasks : 0;
          return (
            <Card key={item.id} className="dk" d={80 + index * 60} style={{ "--kc": item.color }}>
              <div className="dk-main">
                <span className="dk-label">
                  <span className="dk-ic"><TplIcon name={item.icon} size={16} /></span>
                  {item.title}
                </span>
                <strong className="dk-val">{item.count}</strong>
                <span className="dk-note">
                  {item.id === "total" ? `${doneCount} signed off · ${totalTasks - doneCount} open` : `${Math.round(share * 100)}% of the board`}
                </span>
              </div>
              <div className="dk-graph">
                <Ring value={item.id === "total" ? (totalTasks ? doneCount / totalTasks : 0) : share} size={52} stroke={6} color={item.color} delay={200 + index * 60}>
                  <span className="dk-ring">{Math.round((item.id === "total" ? (totalTasks ? doneCount / totalTasks : 0) : share) * 100)}%</span>
                </Ring>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Toolbar — search + priority filter */}
      <Card className="pl-kb-toolbar" d={200}>
        <div className="toolbar">
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search tasks..." />
          <span className="grow" />
          {isMobile ? (
            <button type="button" className="btn outline" onClick={() => setFiltersOpen(true)} aria-label="Filter board">
              <TplIcon name="filter" size={16} />
              {filterPriority !== "all" ? <Chip tone="accent" className="sm">1</Chip> : null}
            </button>
          ) : (
            <TSelect
              value={filterPriority}
              onChange={setFilterPriority}
              icon="filter"
              label="Priority"
              align="end"
              options={PRIORITY_OPTIONS}
            />
          )}
          <span className="deals-count">
            <b>{shownTasks}</b> of {totalTasks} {totalTasks === 1 ? "card" : "cards"} · <b>{doneCount}</b> done
          </span>
        </div>
        {filterPriority !== "all" ? (
          <div className="pl-kb-filters">
            <button type="button" className="filter-chip" onClick={() => setFilterPriority("all")} aria-label="Clear priority filter">
              Priority: {priorityLabel}
              <TplIcon name="close" size={12} stroke={2.4} />
            </button>
          </div>
        ) : null}
      </Card>

      {totalTasks > 0 && shownTasks === 0 && filtersActive ? (
        <Card className="pl-kb-empty" d={240}>
          <Illustration name="crewLadder" />
          <div>
            <strong>No work cards match these filters</strong>
            <p>Try another search or priority — every card is still on the board.</p>
          </div>
        </Card>
      ) : null}

      {/* Board — template Deals `.lanes` */}
      <div className="lanes pl-kb-lanes">
        {filteredColumns.map((column, index) => (
          <KanbanColumnComponent
            key={column.id}
            column={column}
            index={index}
            onAddTask={() => openAddDialog(column.id)}
            onEditTask={openEditDialog}
            onDeleteTask={requestDeleteTask}
            onMoveTask={handleMoveTask}
            onDrop={handleMoveTask}
            canCreate={canCreate}
            canUpdate={canUpdate}
            canDelete={canDelete}
            savingTaskIds={savingTaskIds}
          />
        ))}
      </div>

      {isMobile && canCreate && (
        <MobileCreateFab
          onClick={() => openAddDialog()}
          ariaLabel="Add Task"
          className="bg-primary shadow-lg hover:bg-primary/90"
        >
          <Plus size={22} />
        </MobileCreateFab>
      )}

      {/* Task Dialog */}
      <TaskDialog
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setEditingTask(null);
        }}
        onSubmit={editingTask ? handleUpdateTask : handleAddTask}
        task={editingTask}
        defaultStatus={defaultStatus}
        demoMode={demoMode}
      />

      <AlertDialog open={!!taskToDelete} onOpenChange={(open) => {
        if (!open && !deleteInFlight.current) {
          setTaskToDelete(null);
          setDeleteError("");
        }
      }}>
        <AlertDialogContent aria-busy={isDeleting}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task</AlertDialogTitle>
            <AlertDialogDescription>
              Delete "{taskToDelete?.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {(deleteError || !canDelete) && <p role="alert" className="text-sm text-destructive">
            {deleteError || "You no longer have permission to delete tasks."}
          </p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting || !canDelete || demoMode}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleDeleteTask();
              }}
            >
              {isDeleting ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Trash2 size={16} className="mr-2" />}
              {isDeleting ? "Deleting..." : "Delete Task"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Drawer open={isMobile && filtersOpen} onOpenChange={setFiltersOpen}>
        <DrawerContent className="max-h-[80dvh]">
          <DrawerHeader>
            <DrawerTitle>Filter Board</DrawerTitle>
            <DrawerDescription>Show only tasks for a selected priority.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-4">
            <Label className="text-xs font-medium text-muted-foreground">Priority</Label>
            <Select value={filterPriority} onValueChange={setFilterPriority}>
              <SelectTrigger className="rounded-md">
                <SelectValue placeholder="All Priorities" />
              </SelectTrigger>
              <SelectContent className="rounded-md">
                {PRIORITY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="rounded-md">{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DrawerFooter className="border-t bg-card">
            <Button variant="outline" className="rounded-md" onClick={() => setFilterPriority("all")}>
              Clear Filter
            </Button>
            <Button className="rounded-md" onClick={() => setFiltersOpen(false)}>
              Apply Filter
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </KanbanFrame>
  );
};

export default KanbanPage;
