import { demoActionCompleted } from "@/features/guidance/events";
import { CoachMark } from "@/features/guidance/CoachMark";
import { toast } from "@/hooks/use-toast";
// src/pages/KanbanPage.tsx
import React, { useCallback, useEffect, useState, useRef } from "react";
import { isAxiosError } from "axios";
import { motion, AnimatePresence, Reorder } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/NotificationBell";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
  Bell,
  Search,
  Plus,
  MoreHorizontal,
  Calendar,
  Clock,
  Tag,
  User,
  Trash2,
  Edit3,
  ArrowRight,
  CheckCircle2,
  Circle,
  Timer,
  AlertCircle,
  Sparkles,
  Filter,
  SlidersHorizontal,
  LayoutGrid,
  List,
  GripVertical,
  ChevronDown,
  X,
  Loader2,
  FolderKanban,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./kanban-reference.css";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { getKanbanTasks, createTask, updateTask, updateTaskStatus, deleteTask } from "@/features/tasks";
import { MobileCreateFab } from "@/features/clients/components/responsive-helpers";
import { useLocation } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";
import { showDemoBlockedToast } from "@/features/demo/demo-safety";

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
  icon: React.ElementType;
}

// ============================================
// THEME COLORS
// ============================================

const columnColors = {
  teal: {
    bg: "bg-violet-500/10",
    border: "border-violet-500/20",
    text: "text-violet-600",
    dot: "bg-violet-500",
    header: "from-violet-500/20/5",
  },
  gold: {
    bg: "bg-[#D97706]/10",
    border: "border-[#FBBF24]/20",
    text: "text-[#D97706]",
    dot: "bg-[#D97706]",
    header: "from-[#FBBF24]/20/5",
  },
  purple: {
    bg: "bg-indigo-500/10",
    border: "border-indigo-500/20",
    text: "text-indigo-600",
    dot: "bg-indigo-500",
    header: "from-indigo-500/20 to-indigo-500/5",
  },
  green: {
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    text: "text-emerald-500",
    dot: "bg-emerald-500",
    header: "from-emerald-500/20 to-emerald-500/5",
  },
};

const priorityColors = {
  low: { bg: "bg-slate-100", text: "text-slate-600", label: "Low" },
  medium: { bg: "bg-violet-100", text: "text-violet-700", label: "Medium" },
  high: { bg: "bg-indigo-100", text: "text-indigo-700", label: "High" },
  urgent: { bg: "bg-red-100", text: "text-red-600", label: "Urgent" },
};

const defaultColumns: KanbanColumn[] = [
  { id: "todo", title: "To Do", tasks: [], color: "teal", icon: Circle },
  { id: "in-progress", title: "In Progress", tasks: [], color: "gold", icon: Timer },
  { id: "review", title: "Review", tasks: [], color: "purple", icon: AlertCircle },
  { id: "done", title: "Done", tasks: [], color: "green", icon: CheckCircle2 },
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

// ============================================
// TASK CARD COMPONENT
// ============================================

const TaskCard = React.forwardRef<HTMLDivElement, {
  task: KanbanTask;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (newStatus: string) => void;
  columnColor: keyof typeof columnColors;
  canUpdate: boolean;
  canDelete: boolean;
  isSaving?: boolean;
}>(function TaskCard({
  task,
  onEdit,
  onDelete,
  onMove,
  columnColor,
  canUpdate,
  canDelete,
  isSaving = false,
}, ref) {
  const [isDragging, setIsDragging] = useState(false);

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

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: isDragging ? 0.5 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -2 }}
    >
      <div
        data-testid={`demo-kanban-card-${task.id}`}
        draggable={canUpdate && !isSaving}
        aria-busy={isSaving}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className={cn(
          "group bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-4",
          canUpdate && !isSaving && "cursor-grab active:cursor-grabbing select-none",
          "hover:border-violet-500/30 hover:shadow-lg transition-all",
          isDragging && "shadow-lg rotate-2"
        )}
      >
      {/* Drag Handle */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {canUpdate && <GripVertical
            size={14}
            className="text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity"
          />}
          {task.priority && (
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase",
                priorityColors[task.priority].bg,
                priorityColors[task.priority].text
              )}
            >
              {priorityColors[task.priority].label}
            </span>
          )}
        </div>

        {(canUpdate || canDelete) && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" disabled={isSaving} aria-label={`Actions for ${task.title}`}             className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <MoreHorizontal size={14} className="text-[#475569]" />}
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
              <Circle size={14} className="mr-2 text-violet-600" />
              Move to To Do
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onMove("in-progress")}
              className="rounded-md"
              disabled={task.status === "in-progress"}
            >
              <Timer size={14} className="mr-2 text-[#D97706]" />
              Move to In Progress
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onMove("review")}
              className="rounded-md"
              disabled={task.status === "review"}
            >
              <AlertCircle size={14} className="mr-2 text-purple-500" />
              Move to Review
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onMove("done")}
              className="rounded-md"
              disabled={task.status === "done"}
            >
              <CheckCircle2 size={14} className="mr-2 text-emerald-500" />
              Move to Done
            </DropdownMenuItem>
            </>}
            {canUpdate && canDelete && <DropdownMenuSeparator />}
            {canDelete && <DropdownMenuItem
              onClick={onDelete}
              className="rounded-md text-red-600 focus:text-red-600 focus:bg-red-50"
            >
              <Trash2 size={14} className="mr-2" />
              Delete Task
            </DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>

      {/* Task Title */}
      <h4 data-testid={`kanban-task-title-${task.id}`} className="font-semibold text-[#0F172A] mb-2 line-clamp-2">
        {task.title}
      </h4>

      {/* Description */}
      {task.description && (
        <p className="text-sm text-[#94A3B8] mb-3 line-clamp-2">
          {task.description}
        </p>
      )}

      {/* Tags */}
      {task.tags && task.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {task.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-medium",
                columnColors[columnColor].bg,
                columnColors[columnColor].text
              )}
            >
              #{tag}
            </span>
          ))}
          {task.tags.length > 3 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/5 text-[#94A3B8]">
              +{task.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 border-t border-[rgba(15,23,42,0.06)]">
        {/* Assignee */}
        {task.assignee ? (
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#0F172A] text-[10px] font-bold">
              {task.assignee
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()}
            </div>
            <span className="text-xs text-[#94A3B8]">{task.assignee}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 text-xs text-[#475569]">
            <User size={12} />
            <span>Unassigned</span>
          </div>
        )}

        {/* Due Date */}
        {task.dueDate && (
          <div className="flex items-center gap-1 text-xs text-[#475569]">
            <Calendar size={12} />
            <span>
              {new Date(task.dueDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        )}
      </div>
      </div>
    </motion.div>
  );
});

// ============================================
// KANBAN COLUMN COMPONENT
// ============================================

const KanbanColumnComponent = ({
  column,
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
  const colors = columnColors[column.color];
  const Icon = column.icon;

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

  return (
    <motion.div
      data-testid={`demo-kanban-column-${column.id}`}
      role="region"
      aria-label={`${column.title} tasks`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex flex-col bg-[#F8FAFC]/50 rounded-md border-2 border-dashed transition-all h-full",
        isDragOver
          ? `${colors.border} ${colors.bg} scale-[1.01] shadow-lg`
          : "border-transparent"
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Column Header — sticky so it stays visible while scrolling */}
      <div
        className={cn(
          "p-4 rounded-t-2xl sticky top-0 z-10 bg-[#F8FAFC] backdrop-blur-sm",
          colors.header
        )}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-10 h-10 rounded-md flex items-center justify-center",
                colors.bg
              )}
            >
              <Icon size={18} className={colors.text} />
            </div>
            <div>
              <h3 className="font-semibold text-[#0F172A]">{column.title}</h3>
              <p className="text-xs text-[#475569]">
                {column.tasks.length} {column.tasks.length === 1 ? "task" : "tasks"}
              </p>
            </div>
          </div>

          {canCreate && <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={onAddTask}
            aria-label={`Add task to ${column.title}`}
            className={cn(
              "p-2 rounded-md transition-colors",
              colors.bg,
              "hover:opacity-80"
            )}
          >
            <Plus size={16} className={colors.text} />
          </motion.button>}
        </div>
      </div>

      {/* Tasks Container — scrollable within fixed column height */}
      <div
        ref={scrollContainerRef}
        data-testid={`kanban-dropzone-${column.id}`}
        className="min-h-0 flex-1 p-3 space-y-3 overflow-y-auto custom-scrollbar"
      >
        <AnimatePresence mode="popLayout">
          {column.tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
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

        {/* Drop zone hint when dragging */}
        {isDragOver && column.tasks.length > 0 && (
          <div className={cn(
            "border-2 border-dashed rounded-lg p-4 text-center text-sm font-medium transition-all",
            colors.border, colors.text
          )}>
            Drop here to move to {column.title}
          </div>
        )}

        {/* Empty State */}
        {column.tasks.length === 0 && !isDragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-12 text-center"
          >
            <div
              className={cn(
                "w-16 h-16 rounded-md flex items-center justify-center mb-4",
                colors.bg
              )}
            >
              <Icon size={24} className={cn(colors.text, "opacity-50")} />
            </div>
            <p className="text-[#475569] text-sm mb-3">No tasks yet</p>
            {canCreate && <button
              onClick={onAddTask}
              className={cn(
                "text-sm font-medium flex items-center gap-1 transition-colors",
                colors.text,
                "hover:opacity-80"
              )}
            >
              <Plus size={14} />
              Add a task
            </button>}
          </motion.div>
        )}

        {/* Empty drop zone */}
        {column.tasks.length === 0 && isDragOver && (
          <div className={cn(
            "border-2 border-dashed rounded-lg p-8 text-center text-sm font-medium",
            colors.border, colors.text
          )}>
            Drop here to add to {column.title}
          </div>
        )}
      </div>
    </motion.div>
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
      <DialogContent className="sm:max-w-[500px] rounded-md p-0 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-[rgba(15,23,42,0.06)] bg-[#F0FDFA]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#0F172A]">
              {task ? "Edit Task" : "Create New Task"}
            </DialogTitle>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} aria-busy={isLoading} className="p-6 space-y-5">
          <fieldset disabled={isLoading} className="space-y-5">
          {/* Title */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-[#475569]">
              Task Title <span className="text-red-500">*</span>
            </Label>
            <Input
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              placeholder="Enter task title..."
              required
              className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/20"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-[#475569]">
              Description
            </Label>
            <Textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Add a description..."
              className="min-h-[100px] rounded-md border-[rgba(15,23,42,0.06)] focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/20 resize-none"
            />
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-[#475569]">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(val) =>
                  setFormData({ ...formData, status: val })
                }
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="todo" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <Circle size={12} className="text-violet-600" />
                      To Do
                    </div>
                  </SelectItem>
                  <SelectItem value="in-progress" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <Timer size={12} className="text-[#D97706]" />
                      In Progress
                    </div>
                  </SelectItem>
                  <SelectItem value="review" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={12} className="text-purple-500" />
                      Review
                    </div>
                  </SelectItem>
                  <SelectItem value="done" className="rounded-md">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={12} className="text-emerald-500" />
                      Done
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-[#475569]">Priority</Label>
              <Select
                value={formData.priority}
                onValueChange={(val) =>
                  setFormData({
                    ...formData,
                    priority: val as KanbanTask["priority"],
                  })
                }
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="low" className="rounded-md">
                    <span className="text-[#475569]">Low</span>
                  </SelectItem>
                  <SelectItem value="medium" className="rounded-md">
                    <span className="text-violet-600">Medium</span>
                  </SelectItem>
                  <SelectItem value="high" className="rounded-md">
                    <span className="text-orange-600">High</span>
                  </SelectItem>
                  <SelectItem value="urgent" className="rounded-md">
                    <span className="text-red-600">Urgent</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Assignee & Due Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-[#475569]">{demoMode ? "Assignee" : "Assignee (read-only)"}</Label>
              <Input
                value={formData.assignee}
                readOnly={!demoMode}
                onChange={(e) =>
                  setFormData({ ...formData, assignee: e.target.value })
                }
                placeholder={demoMode ? "Enter name..." : "Unassigned"}
                className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/20"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-[#475569]">Due Date</Label>
              <Input
                type="date"
                value={formData.dueDate}
                onChange={(e) =>
                  setFormData({ ...formData, dueDate: e.target.value })
                }
                className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/20"
              />
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-[#475569]">
              Tags <span className="text-xs text-[#475569]">(comma separated)</span>
            </Label>
            <Input
              value={formData.tags}
              onChange={(e) =>
                setFormData({ ...formData, tags: e.target.value })
              }
              placeholder="design, frontend, urgent..."
              className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-[#6C5CE7] focus:ring-2 focus:ring-[#6C5CE7]/20"
            />
          </div>

          {/* Actions */}
          </fieldset>
          {saveError && <p role="alert" className="text-sm text-red-600">{saveError}</p>}
          <DialogFooter className="gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={isLoading}
              onClick={() => { if (!submitting.current) onClose(); }}
              className="rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !formData.title.trim()}
              className="bg-violet-600 hover:bg-violet-700 text-white rounded-md "
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin mr-2" />
              ) : null}
              {task ? "Update Task" : "Create Task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN COMPONENT
// ============================================

const KanbanPage: React.FC = () => {
  const profile = useWorkspaceProfile();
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
          assignee: task.assignedTo
            ? `${task.assignedTo.user?.firstName || ""} ${task.assignedTo.user?.lastName || ""}`.trim()
            : "",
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
      <div className="min-h-screen bg-[#F8FAFC]">
        <main
          className={cn(
            "flex-1 transition-all duration-300 flex items-center justify-center"
          )}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center"
          >
            <div className="w-16 h-16 rounded-md bg-violet-500/10 flex items-center justify-center mx-auto mb-4">
              <Loader2 className="w-8 h-8 text-violet-600 animate-spin" />
            </div>
            <p className="text-[#94A3B8] font-medium">Loading Kanban Board...</p>
          </motion.div>
        </main>
      </div>
    );
  }

  if (loadError) return (
    <main className="flex flex-1 flex-col items-start gap-4 p-6" role="alert">
      <h1 className="text-xl font-semibold">Kanban Board</h1>
      <p>{loadError}</p>
      <Button onClick={() => void loadKanban()}>Retry</Button>
    </main>
  );

  return (
    <div className="kanban-reference-board flex min-h-screen flex-col bg-[#F8FAFC]" data-testid="demo-kanban">

      <main
        className={cn(
          "flex flex-1 flex-col transition-all duration-300"
        )}
      >
        {/* ============================================ */}
        {/* HEADER */}
        {/* ============================================ */}
        <header className="crm-module-header sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-[rgba(15,23,42,0.06)]/50">
          <div className="crm-toolbar-row px-6">
            {/* Left Section - Search */}
            <div className="crm-toolbar-actions gap-4">
              <div className="crm-toolbar-search">
                <Search className="crm-toolbar-search-icon" />
                <input
                  type="text"
                  placeholder="Search tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(
                    "crm-toolbar-search-input pr-4",
                    isMobile ? "w-[180px]" : "w-64"
                  )}
                />
              </div>

              {/* Priority Filter */}
              {isMobile ? (
                <Button variant="outline" className="crm-toolbar-button crm-toolbar-button-secondary" onClick={() => setFiltersOpen(true)}>
                  <Filter size={16} />
                </Button>
              ) : (
                <Select value={filterPriority} onValueChange={setFilterPriority}>
                  <SelectTrigger className="w-40 h-11 rounded-xl border-[rgba(15,23,42,0.08)] bg-white text-[#0F172A] shadow-sm">
                    <div className="flex items-center gap-2">
                      <Filter size={14} className="text-[#475569]" />
                      <SelectValue placeholder="All Priorities" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="all" className="rounded-md">
                      All Priorities
                    </SelectItem>
                    <SelectItem value="urgent" className="rounded-md">
                      Urgent
                    </SelectItem>
                    <SelectItem value="high" className="rounded-md">
                      High
                    </SelectItem>
                    <SelectItem value="medium" className="rounded-md">
                      Medium
                    </SelectItem>
                    <SelectItem value="low" className="rounded-md">
                      Low
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Right Section */}
            <div className="crm-toolbar-actions">
              <CoachMark label="About moving work cards">Drag a card, or use its action menu to choose a stage. The move is complete only after it has been saved.</CoachMark>
              {canCreate && <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => openAddDialog()}
                className={cn(
                  "crm-toolbar-button crm-toolbar-button-primary",
                  isMobile && "hidden"
                )}
              >
                <Plus size={16} />
                <span>Add Task</span>
              </motion.button>}

              <NotificationBell
                buttonClassName="border-0 bg-white/5 p-2.5 text-[#475569] hover:bg-slate-200"
                iconSize={18}
              />

              {/* User Avatar */}
              <div className="flex items-center gap-3 pl-3 ml-3 border-l border-[rgba(15,23,42,0.06)]">
                <div className="text-right hidden sm:block">
                  <p className="max-w-40 truncate text-sm font-semibold text-[#0F172A]" title={profile.name}>
                    {profile.name}
                  </p>
                  <p className="max-w-40 truncate text-xs text-[#475569]" title={profile.role}>{profile.role}</p>
                </div>
                <div className="h-11 w-11 rounded-md bg-violet-600 flex items-center justify-center text-white font-bold card-shadow">
                  {profile.initials}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ============================================ */}
        {/* MAIN CONTENT */}
        {/* ============================================ */}
        <div className="flex-1 p-4 md:p-6 space-y-4 md:space-y-6">
          {/* Page Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="kanban-reference-hero relative overflow-hidden rounded-3xl bg-[#F1F5F9] p-8"
          >
            {/* Background Decorations */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-violet-500/10 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-1/2 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl" />

            <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div>
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                  className="kanban-reference-eyebrow flex items-center gap-2 mb-3"
                >
                  <Sparkles size={20} className="text-violet-600" />
                  <span className="text-violet-600 text-sm font-medium">
                    Project Management
                  </span>
                </motion.div>
                <div className="kanban-reference-title-row">
                  <Sparkles size={22} aria-hidden />
                  <h1 className="text-3xl lg:text-4xl font-bold text-[#0F172A] mb-2">
                    <span className="text-violet-600">Kanban</span> Board
                  </h1>
                </div>
                <p className="text-[#475569] text-lg max-w-xl">Visualize, manage and move tasks effortlessly across your workflow.</p>
              </div>

            </div>
          </motion.div>

          <div className="kb-stat-grid kanban-reference-stats grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {[{ id: "total", title: "Total Tasks", tasks: columns.flatMap((column) => column.tasks), color: "purple", icon: Sparkles }, ...columns].map((item, index) => {
              const Icon = item.icon;
              const count = item.tasks.length;
              return <motion.div key={item.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .04 }} className="kanban-reference-stat-card rounded-md border border-[rgba(15,23,42,0.06)] bg-white p-4">
                <div className="flex items-center justify-between gap-3"><div><p className="text-xs text-[#85859e]">{item.title}</p><strong className="mt-1 block text-2xl text-[#1a1a2e]">{count}</strong><span className="text-[10px] text-[#aaaabd]">{item.id === "total" ? "Across all columns" : `${totalTasks ? Math.round(count / totalTasks * 100) : 0}% of total`}</span></div><div className={cn("grid h-10 w-10 place-items-center rounded-full", columnColors[item.color as keyof typeof columnColors]?.bg || "bg-[#f1efff]")}><Icon size={17} className={columnColors[item.color as keyof typeof columnColors]?.text || "text-[#6c5ce7]"}/></div></div>
              </motion.div>;
            })}
          </div>

          {/* Kanban Columns — viewport-height constrained so all columns are equal */}
          {isMobile ? (
            <div className="kanban-mobile-columns flex gap-4 overflow-x-auto pb-4">
              {getFilteredColumns().map((column, index) => (
                <motion.div
                  key={column.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * index }}
                  className="kanban-mobile-column min-w-[300px] max-w-[300px] flex-shrink-0"
                >
                  <KanbanColumnComponent
                    column={column}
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
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="kanban-desktop-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" style={{ height: 'calc(100vh - 320px)', minHeight: '400px' }}>
              {getFilteredColumns().map((column, index) => (
                <motion.div
                  key={column.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * index }}
                  className="kanban-desktop-column h-full"
                >
                  <KanbanColumnComponent
                    column={column}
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
                </motion.div>
              ))}
            </div>
          )}
        </div>

      </main>

      <footer className="shrink-0 border-t border-[rgba(15,23,42,0.06)] bg-white px-6 py-4">
        <div className="flex flex-col items-center justify-between gap-4 text-sm text-[#475569] sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center sm:justify-start sm:text-left">
            <span>© {new Date().getFullYear()}</span>
            <span className="font-semibold text-[#0F172A]">Yoursoft</span>
            <span className="font-semibold text-violet-600">Digital</span>
            <span>• All rights reserved</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:justify-end">
            <a href="/privacy-policy" className="transition-colors hover:text-violet-600">
              Privacy
            </a>
            <a href="https://www.zodo.ca/terms-of-service" className="transition-colors hover:text-violet-600">
              Terms
            </a>
            <a href="https://www.zodo.ca/contact" className="transition-colors hover:text-violet-600">
              Support
            </a>
          </div>
        </div>
      </footer>

      {isMobile && canCreate && (
        <MobileCreateFab
          onClick={() => openAddDialog()}
          ariaLabel="Add Task"
          className="bg-violet-600 shadow-[0_16px_36px_rgba(108,92,231,0.35)] hover:bg-violet-700"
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
          {(deleteError || !canDelete) && <p role="alert" className="text-sm text-red-600">
            {deleteError || "You no longer have permission to delete tasks."}
          </p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting || !canDelete || demoMode}
              className="bg-red-600 hover:bg-red-700"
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
            <Label className="text-xs font-medium text-[#475569]">Priority</Label>
            <Select value={filterPriority} onValueChange={setFilterPriority}>
              <SelectTrigger className="rounded-md">
                <SelectValue placeholder="All Priorities" />
              </SelectTrigger>
              <SelectContent className="rounded-md">
                <SelectItem value="all" className="rounded-md">All Priorities</SelectItem>
                <SelectItem value="urgent" className="rounded-md">Urgent</SelectItem>
                <SelectItem value="high" className="rounded-md">High</SelectItem>
                <SelectItem value="medium" className="rounded-md">Medium</SelectItem>
                <SelectItem value="low" className="rounded-md">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DrawerFooter className="border-t bg-white">
            <Button variant="outline" className="rounded-md" onClick={() => setFilterPriority("all")}>
              Clear Filter
            </Button>
            <Button className="rounded-md bg-violet-600 hover:bg-violet-700" onClick={() => setFiltersOpen(false)}>
              Apply Filter
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Custom Scrollbar Styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(23, 195, 178, 0.3);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(23, 195, 178, 0.5);
        }
      `}</style>
    </div>
  );
};

export default KanbanPage;
