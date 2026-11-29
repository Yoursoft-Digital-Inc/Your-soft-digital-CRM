import { type ElementType, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Eye,
  Filter,
  HardHat,
  FolderKanban,
  FolderOpen,
  LayoutGrid,
  List,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Truck,
  MapPin,
  Calendar,
  DollarSign,
  Users,
  Building2,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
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
  getGrossProfit,
  getNextAction,
  getProjectClientName,
  getProjectCode,
  getProjectJobType,
  getProjectPriorityLabel,
  getProjectProgress,
  getProjectSite,
  getRoofingStage,
  getRoofingStageMeta,
} from "@/features/projects/roofing-operations";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { MobileCreateFab, SwipeActionCard } from "@/features/clients/components/responsive-helpers";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import "./roofing-projects-reference.css";

function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

// ============================================
// STAT CARD (matches Client List pattern)
// ============================================

const StatCard = ({
  title,
  value,
  subtitle,
  trend,
  icon: Icon,
  artwork,
  color,
  delay = 0,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  trend?: number;
  icon: React.ElementType;
  artwork?: string;
  color: "teal" | "gold" | "navy" | "green" | "red" | "purple";
  delay?: number;
}) => {
  const colorClasses = {
    teal: { bg: "bg-[#6c5ce7]", light: "bg-[#6c5ce7]/10", text: "text-[#6c5ce7]" },
    gold: { bg: "bg-[#D97706]", light: "bg-[#D97706]/10", text: "text-[#D97706]" },
    navy: { bg: "bg-[#F8FAFC]", light: "bg-[#F8FAFC]/10", text: "text-[#0F172A]" },
    purple: { bg: "bg-purple-500", light: "bg-purple-500/10", text: "text-purple-500" },
    green: { bg: "bg-emerald-500", light: "bg-emerald-500/10", text: "text-emerald-500" },
    red: { bg: "bg-red-500", light: "bg-red-500/10", text: "text-red-500" },
  };

  const colors = colorClasses[color];
  const sparkColor = { teal: "#0284c7", gold: "#ff9f43", navy: "#6c5ce7", green: "#28c76f", red: "#ea5455", purple: "#6c5ce7" }[color];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ y: -4 }}
      className="rp-stat-card relative bg-white rounded-2xl p-5 border border-[#ececf4] hover:border-[#d9d4f8] hover:shadow-lg transition-all overflow-hidden group md:min-w-0"
    >
      {/* Icon + Title row */}
      <div className="relative flex items-center gap-3">
        <div className={cn("grid h-10 w-10 flex-none place-items-center rounded-xl", colors.light)}>
          {artwork ? <img src={artwork} alt="" className="h-10 w-10 object-contain" /> : <Icon size={18} className={colors.text} />}
        </div>
        <p className="text-sm font-semibold text-[#3e3e3e]">{title}</p>
      </div>
      {/* Value + Growth */}
      <div className="mt-4 flex items-center justify-between gap-1">
        <p className="min-w-0 truncate text-2xl font-bold text-[#1e1e3f]">{value}</p>
        {trend !== undefined && (
          <span className={cn("shrink-0 text-[11px] font-semibold", trend >= 0 ? "text-[#009e47]" : "text-[#ea5455]")}>
            {trend >= 0 ? "↑" : "↓"} {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-[#555]">{subtitle}</p>
      {/* Sparkline */}
      <svg className="mt-3 h-9 w-full" viewBox="0 0 220 32" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 25 C32 10, 55 26, 83 17 S130 5, 154 17 S194 25, 220 7" fill="none" stroke="currentColor" strokeWidth="1.6" className={colors.text} opacity=".75" />
        <path d="M0 25 C32 10, 55 26, 83 17 S130 5, 154 17 S194 25, 220 7 L220 32 L0 32 Z" fill="currentColor" className={colors.text} opacity=".06" />
      </svg>
    </motion.div>
  );
};

// ============================================
// PROJECT ROW COMPONENT (Table view — matches Client List row)
// ============================================

const ProjectRow = ({
  project,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  canUpdate,
  canDelete,
}: {
  project: ProjectEntity;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canUpdate: boolean;
  canDelete: boolean;
}) => {
  const stage = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stage);
  const progress = getProjectProgress(project);
  const clientName = getProjectClientName(project);
  const site = getProjectSite(project);
  const contractVal = getContractValue(project);
  const profit = getGrossProfit(project);
  const dueDate = project.estimatedEndDate ?? project.dueDate ?? project.endDate;
  const priorityLabel = getProjectPriorityLabel(project);

  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={cn(
        "group hover:bg-[#F8FAFC]/80 transition-colors cursor-pointer border-b border-[rgba(15,23,42,0.06)] last:border-0",
        isSelected && "bg-[#6c5ce7]/5"
      )}
      onClick={onView}
    >
      {/* Checkbox */}
      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
        <Checkbox
          checked={isSelected}
          onCheckedChange={onSelect}
          className="border-slate-300 data-[state=checked]:bg-[#6c5ce7] data-[state=checked]:border-[#8b5cf6]"
        />
      </td>

      {/* Project Name & Client */}
      <td className="py-4 px-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-md bg-[#F1F5F9]/70 flex items-center justify-center text-[#0F172A] font-semibold text-sm">
              {getInitials(project.name || "P")}
            </div>
            <div
              className={cn(
                "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white",
                project.status?.toUpperCase() === "ON_HOLD" ? "bg-[#D97706]" :
                stage === "completed" || stage === "invoiced" ? "bg-emerald-500" :
                stage === "production" ? "bg-[#6c5ce7]" : "bg-slate-400"
              )}
            />
          </div>
          <div>
            <div className="font-semibold text-[#0F172A] group-hover:text-[#6c5ce7] transition-colors">
              {project.name}
            </div>
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              {clientName && (
                <>
                  <Building2 size={12} className="text-[#6c5ce7]" />
                  <span className="font-medium text-[#0F172A]">{clientName}</span>
                  <span>•</span>
                </>
              )}
              <span>{getProjectCode(project)}</span>
            </div>
          </div>
        </div>
      </td>

      {/* Stage */}
      <td className="py-4 px-4">
        <span className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold",
          stageMeta.softBg, stageMeta.accentText
        )}>
          <span className={cn("w-1.5 h-1.5 rounded-full", stageMeta.accentText.replace("text-", "bg-"))} />
          {stageMeta.label}
        </span>
      </td>

      {/* Priority */}
      <td className="py-4 px-4">
        <span className={cn(
          "px-2 py-0.5 rounded-full text-[10px] font-medium",
          priorityLabel === "High"
            ? "bg-red-100 text-red-700"
            : priorityLabel === "Medium"
            ? "bg-[#D97706]/10 text-[#D97706]"
            : "bg-[#F1F5F9] text-[#475569]"
        )}>
          {priorityLabel}
        </span>
      </td>

      {/* Contract Value */}
      <td className="py-4 px-4">
        <span className="font-medium text-[#0F172A]">{formatCurrency(contractVal)}</span>
      </td>

      {/* Profit */}
      <td className="py-4 px-4">
        <span className={cn("font-semibold", profit > 0 ? "text-emerald-600" : profit < 0 ? "text-red-600" : "text-[#475569]")}>
          {formatCurrency(profit)}
        </span>
      </td>

      {/* Site */}
      <td className="py-4 px-4">
        <div className="flex items-center gap-2 text-sm text-[#475569]">
          <MapPin size={14} className="text-[#475569] shrink-0" />
          <span className="truncate max-w-[140px]">{site || "-"}</span>
        </div>
      </td>

      {/* Due Date */}
      <td className="py-4 px-4">
        <div className="flex items-center gap-2 text-sm text-[#475569]">
          <Calendar size={14} className="text-[#475569]" />
          <span>{formatTimelineDate(dueDate)}</span>
        </div>
      </td>

      {/* Progress */}
      <td className="py-4 px-4">
        <div className="flex items-center gap-2">
          <div className="w-16 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full", progress >= 100 ? "bg-emerald-500" : "bg-[#6c5ce7]")}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <span className="text-xs text-[#475569] font-medium">{progress}%</span>
        </div>
      </td>

      {/* Actions */}
      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={onView}
            className="p-2 rounded-md hover:bg-[#6c5ce7]/10 text-[#6c5ce7] transition-colors"
            title="View"
          >
            <Eye size={16} />
          </motion.button>
          {canUpdate ? (
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onEdit}
              className="p-2 rounded-md hover:bg-[#D97706]/10 text-[#D97706] transition-colors"
              title="Edit"
            >
              <Pencil size={16} />
            </motion.button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-2 rounded-md hover:bg-white/10 text-[#475569] transition-colors">
                <MoreVertical size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem className="rounded-md" onClick={onView}>
                <Eye size={14} className="mr-2" /> View Details
              </DropdownMenuItem>
              {canUpdate ? (
                <DropdownMenuItem className="rounded-md" onClick={onEdit}>
                  <Pencil size={14} className="mr-2" /> Edit
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="rounded-md text-red-600 focus:text-red-600 focus:bg-red-50" onClick={onDelete}>
                    <Trash2 size={14} className="mr-2" /> Archive
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </motion.tr>
  );
};

// ============================================
// PROJECT CARD (Grid view — matches Client List card)
// ============================================

const ProjectCard = ({
  project,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  canUpdate,
  canDelete,
}: {
  project: ProjectEntity;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canUpdate: boolean;
  canDelete: boolean;
}) => {
  const stage = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stage);
  const progress = getProjectProgress(project);
  const clientName = getProjectClientName(project);
  const site = getProjectSite(project);
  const contractVal = getContractValue(project);
  const profit = getGrossProfit(project);
  const dueDate = project.estimatedEndDate ?? project.dueDate ?? project.endDate;
  const priorityLabel = getProjectPriorityLabel(project);

  const getInitials = (name: string) =>
    name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -4 }}
      className={cn(
        "bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-5 cursor-pointer group",
        "hover:border-[#8b5cf6]/30 hover:shadow-lg transition-all",
        isSelected && "border-[#8b5cf6] bg-[#6c5ce7]/5"
      )}
      onClick={onView}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={isSelected}
            onCheckedChange={onSelect}
            onClick={(e) => e.stopPropagation()}
            className="border-slate-300 data-[state=checked]:bg-[#6c5ce7] data-[state=checked]:border-[#8b5cf6]"
          />
          <div className="relative">
            <div className="w-12 h-12 rounded-md bg-[#F1F5F9]/70 flex items-center justify-center text-[#0F172A] font-semibold">
              {getInitials(project.name || "P")}
            </div>
            <div
              className={cn(
                "absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white",
                project.status?.toUpperCase() === "ON_HOLD" ? "bg-[#D97706]" :
                stage === "completed" || stage === "invoiced" ? "bg-emerald-500" :
                stage === "production" ? "bg-[#6c5ce7]" : "bg-slate-400"
              )}
            />
          </div>
        </div>

        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="p-1.5 rounded-md hover:bg-white/10 text-[#475569]">
                <MoreHorizontal size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem className="rounded-md" onClick={onView}>
                <Eye size={14} className="mr-2" /> View Details
              </DropdownMenuItem>
              {canUpdate ? (
                <DropdownMenuItem className="rounded-md" onClick={onEdit}>
                  <Pencil size={14} className="mr-2" /> Edit
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="rounded-md text-red-600 focus:text-red-600" onClick={onDelete}>
                    <Trash2 size={14} className="mr-2" /> Archive
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Project Info */}
      <div className="mb-4">
        <h3 className="font-semibold text-[#0F172A] group-hover:text-[#6c5ce7] transition-colors mb-1">
          {project.name}
        </h3>
        <div className="flex items-center gap-2 text-xs text-[#475569]">
          {clientName && (
            <>
              <Building2 size={12} className="text-[#6c5ce7]" />
              <span className="font-medium text-[#0F172A]">{clientName}</span>
              <span>•</span>
            </>
          )}
          <span>{getProjectCode(project)}</span>
        </div>
      </div>

      {/* Stage & Priority */}
      <div className="flex items-center gap-2 mb-4">
        <span className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold",
          stageMeta.softBg, stageMeta.accentText
        )}>
          <span className={cn("w-1.5 h-1.5 rounded-full", stageMeta.accentText.replace("text-", "bg-"))} />
          {stageMeta.label}
        </span>
        <span className={cn(
          "px-2 py-0.5 rounded-full text-[10px] font-medium",
          priorityLabel === "High"
            ? "bg-red-100 text-red-700"
            : priorityLabel === "Medium"
            ? "bg-[#D97706]/10 text-[#D97706]"
            : "bg-[#F1F5F9] text-[#475569]"
        )}>
          {priorityLabel}
        </span>
      </div>

      {/* Details Grid */}
      <div className="space-y-2 mb-4">
        <div className="flex items-center gap-2 text-sm text-[#475569]">
          <MapPin size={14} className="text-[#475569] shrink-0" />
          <span className="truncate">{site || "-"}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-[#475569]">
          <Calendar size={14} className="text-[#475569]" />
          <span>{formatTimelineDate(dueDate)} ({formatRelativeTimeline(dueDate)})</span>
        </div>
      </div>

      {/* Bottom Section: Financial & Progress */}
      <div className="pt-3 border-t border-[rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <p className="text-xs text-[#94A3B8]">Contract</p>
            <p className="text-sm font-semibold text-[#0F172A]">{formatCurrency(contractVal)}</p>
          </div>
          <div>
            <p className="text-xs text-[#94A3B8]">Gross Profit</p>
            <p className={cn("text-sm font-semibold", profit > 0 ? "text-emerald-600" : profit < 0 ? "text-red-600" : "text-[#475569]")}>
              {formatCurrency(profit)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all", progress >= 100 ? "bg-emerald-500" : "bg-[#6c5ce7]")}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <span className="text-xs text-[#475569] font-medium">{progress}%</span>
        </div>
      </div>
    </motion.div>
  );
};

const MobileJobCard = ({
  project,
  onView,
  onArchive,
  canArchive,
}: {
  project: ProjectEntity;
  onView: () => void;
  onArchive: () => void;
  canArchive: boolean;
}) => {
  const stage = getRoofingStage(project);
  const stageMeta = getRoofingStageMeta(stage);
  const clientName = getProjectClientName(project);
  const dueDate = project.estimatedEndDate ?? project.dueDate ?? project.endDate;
  const contractVal = getContractValue(project);
  const progress = getProjectProgress(project);
  const priorityLabel = getProjectPriorityLabel(project);

  const content = (
      <div
        className="rounded-2xl border border-[#ececf4] bg-white p-4 shadow-[0_2px_10px_rgba(30,30,63,.04)]"
        onClick={onView}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-[#1e1e3f]">{project.name}</p>
            <p className="mt-1 truncate text-sm text-[#64748b]">{clientName || "No client assigned"}</p>
          </div>
          <Badge className={cn("shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold", stageMeta.border, stageMeta.softBg, stageMeta.accentText)}>
            {stageMeta.label}
          </Badge>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#f7f7fb] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Priority</p>
            <p className="mt-0.5 text-xs font-semibold text-[#1e1e3f]">{priorityLabel}</p>
          </div>
          <div className="rounded-xl bg-[#f7f7fb] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Value</p>
            <p className="mt-0.5 text-xs font-semibold text-[#009e47]">{formatCurrency(contractVal)}</p>
          </div>
          <div className="rounded-xl bg-[#f7f7fb] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Due</p>
            <p className="mt-0.5 text-xs font-semibold text-[#1e1e3f]">{formatTimelineDate(dueDate)}</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3 flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-[#f1f5f9] rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all", progress >= 100 ? "bg-emerald-500" : "bg-[#6c5ce7]")}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <span className="text-[10px] font-semibold text-[#64748b]">{progress}%</span>
        </div>
      </div>
  );

  return canArchive ? (
    <SwipeActionCard
      onView={onView}
      onDelete={onArchive}
      primaryLabel="View"
      secondaryLabel="Archive"
    >
      {content}
    </SwipeActionCard>
  ) : (
    content
  );
};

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

  return (
    <div className="overflow-x-auto py-1">
      <div className="flex min-w-max gap-4">
        {ROOFING_STAGE_ORDER.map((stageKey) => {
          const stageMeta = getRoofingStageMeta(stageKey);
          const stageProjects = projects.filter((project) => getRoofingStage(project) === stageKey);
          const stageValue = stageProjects.reduce((sum, project) => sum + getContractValue(project), 0);
          const stageStats = stageBreakdown.find((item) => item.key === stageKey);

          return (
            <section
              key={stageKey}
              className="flex h-[calc(100vh-360px)] min-h-[520px] w-[282px] flex-col rounded-md border border-[rgba(15,23,42,0.08)] bg-[#F8FAFC]"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const projectId = event.dataTransfer.getData("text/plain");
                const droppedProject = projects.find((project) => String(project.id) === projectId);
                if (droppedProject) {
                  onStageDrop(droppedProject, stageKey);
                }
              }}
            >
              <div className="border-b border-[rgba(15,23,42,0.06)] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2.5 w-2.5 rounded-full", stageMeta.accentText.replace("text-", "bg-"))} />
                      <h3 className="truncate text-sm font-bold text-[#0F172A]">{stageMeta.label}</h3>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">{formatCurrency(stageValue)} in this stage</p>
                  </div>
                  <Badge className={cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", stageMeta.border, stageMeta.softBg, stageMeta.accentText)}>
                    {stageStats?.count ?? stageProjects.length}
                  </Badge>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {stageProjects.length > 0 ? (
                  <AnimatePresence>
                    {stageProjects.map((project) => (
                      <div
                        key={project.id}
                        draggable={canUpdate}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", String(project.id));
                          onDragStart(project);
                        }}
                        onDragEnd={onDragEnd}
                        className={cn(
                          "transition-opacity",
                          draggingProjectId === project.id && "opacity-40"
                        )}
                      >
                        <ProjectCard
                          project={project}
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
                  </AnimatePresence>
                ) : (
                  <div className="flex h-32 items-center justify-center rounded-md border border-dashed border-slate-200 bg-white text-center text-xs text-[#94A3B8]">
                    No jobs in {stageMeta.label}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

// ============================================
// LOADING SKELETONS
// ============================================

function ProjectsLoadingGrid() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-5">
          <Skeleton className="h-12 w-12 rounded-md" />
          <Skeleton className="h-5 w-3/5 rounded-md mt-3" />
          <Skeleton className="h-4 w-1/2 rounded-md mt-2" />
          <Skeleton className="h-8 w-full rounded-md mt-4" />
          <Skeleton className="h-8 w-full rounded-md mt-2" />
          <Skeleton className="h-2 w-full rounded-full mt-3" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ onCreate, canCreate, isTemplate = false }: { onCreate: () => void; canCreate: boolean; isTemplate?: boolean }) {
  return (
    <div className="bg-white rounded-md border border-dashed border-[rgba(15,23,42,0.18)] p-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-md bg-[#6c5ce7]/10 text-[#6c5ce7]">
        <HardHat className="h-6 w-6" />
      </div>
      <h3 className="mt-5 text-lg font-semibold text-[#0F172A]">{isTemplate ? "No templates match this view" : "No roofing jobs match this view"}</h3>
      <p className="mx-auto mt-2 max-w-xl text-sm text-[#64748B]">
        {isTemplate ? "No job templates found." : "No jobs found for the current filters."}
      </p>
      {canCreate ? (
        <Button onClick={onCreate} className="mt-5 rounded-md bg-[#6c5ce7] hover:bg-[#5b4bd5]">
          <Plus className="mr-2 h-4 w-4" />
          {isTemplate ? "Create Template" : "Create Roofing Job"}
        </Button>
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
          offsetDays: Number.isFinite(Number(task.offsetDays)) ? Number(task.offsetDays) : index,
          estimatedMinutes: Number.isFinite(Number(task.estimatedMinutes)) ? Number(task.estimatedMinutes) : undefined,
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
          crewSize: Number.parseInt(template.crewSize, 10) || null,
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
    mutationFn: (id: string | number) => updateProjectStatus(id, "ACTIVE" as never),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: "Job restored", description: "The job was returned to Active Jobs." });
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

  const metricsProjects = hasActiveFilters ? filteredProjects : allProjects;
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
        title: "Stage not ready",
        description: "Project stages are still loading. Try again in a moment.",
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
    if (jobsTab === "archived") {
      restoreMutation.mutate(project.id);
      return;
    }
    setPendingDelete(project);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-0">
      <main className="flex-1 transition-all duration-300">
        {/* ============================================ */}
        {/* HEADER — matches Client List header */}
        {/* ============================================ */}
        <header className="crm-module-header sticky top-0 z-30 backdrop-blur-xl bg-white/80 border-b border-[rgba(15,23,42,0.06)]/50">
          <div className="crm-toolbar-row px-6">
            <div className="flex items-center gap-4">
              <div className="crm-toolbar-breadcrumb">
                <span className="text-[#475569]">CRM</span>
                <ChevronRight size={16} className="text-[#475569]" />
                <span className="crm-toolbar-breadcrumb-current">Roofing Projects</span>
              </div>
            </div>
            <div className="crm-toolbar-actions">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => queryClient.invalidateQueries({ queryKey: ["projects"] })}
                className="crm-toolbar-button crm-toolbar-button-secondary crm-toolbar-icon-button text-[#475569]"
                title="Refresh"
              >
                <RefreshCw size={18} />
              </motion.button>
              {canCreateProjects ? (
                <Button
                  onClick={() => jobsTab === "templates" ? openTemplateDialog() : navigate("/projects/add")}
                  className={cn("crm-toolbar-button crm-toolbar-button-primary", isMobile && "hidden")}
                >
                  <Plus size={18} className="mr-2" />
                  {jobsTab === "templates" ? "Create Template" : "Create Roofing Job"}
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        <div className="px-4 pt-4 pb-6 md:px-0 md:pt-0 max-w-[1600px] mx-auto">
          {/* ============================================ */}
          {/*  TITLE SECTION */}
          {/* ============================================ */}
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-2">
              <img src="/assets/zodo-reference/roofing-project/bluehouse-roofingp.svg" alt="" className="h-12 w-12 object-contain" />
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">Roofing Projects</h1>
                <p className="text-sm text-[#94A3B8]">Manage roofing jobs, track progress and deliver exceptional results</p>
              </div>
            </div>
          </div>

          <div className="mb-4 overflow-x-auto">
            <Tabs value={jobsTab} onValueChange={(value) => {
              setJobsTab(value as JobsTab);
              setSelectedProjects(new Set());
            }}>
              <TabsList className={cn(
                "inline-flex w-max bg-white p-1",
                isMobile ? "rounded-2xl" : "rounded-md border border-[rgba(15,23,42,0.06)]"
              )}>
                <TabsTrigger value="active" className={cn(isMobile ? "rounded-xl px-4" : "rounded-md px-4")}>
                  Active ({tabCounts.active})
                </TabsTrigger>
                <TabsTrigger value="archived" className={cn(isMobile ? "rounded-xl px-4" : "rounded-md px-4")}>
                  Archived ({tabCounts.archived})
                </TabsTrigger>
                <TabsTrigger value="templates" className={cn(isMobile ? "rounded-xl px-4" : "rounded-md px-4")}>
                  Templates ({tabCounts.templates})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* ============================================ */}
          {/* STAT CARDS — matches Client List */}
          {/* ============================================ */}
          <div className={cn(
            "rp-kpi-grid mb-6",
            isMobile ? "!grid !grid-cols-2 !gap-3" : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          )}>
            {[
              { title: "Total Jobs", value: metricsProjects.length, subtitle: "Across portfolio", icon: FolderOpen, color: "teal" as const, delay: 0 },
              { title: "In Production", value: productionCount, subtitle: "In field execution", icon: Truck, color: "gold" as const, delay: 0.05 },
              { title: "Completed", value: completedCount, subtitle: "Finished / invoiced", icon: CheckCircle2, color: "green" as const, delay: 0.1 },
              { title: "Contract Value", value: formatCurrency(totalContractValue), subtitle: "Total booked revenue", icon: CircleDollarSign, color: "purple" as const, delay: 0.15 },
              { title: "Actual Cost", value: formatCurrency(totalActualCost), subtitle: "Materials & labor", icon: AlertCircle, artwork: "/assets/zodo-reference/roofing-project/annual-cost-zodo.svg", color: "red" as const, delay: 0.2 },
              { title: "Gross Profit", value: formatCurrency(totalGrossProfit), subtitle: "Contract minus cost", icon: TrendingUp, artwork: "/assets/zodo-reference/roofing-project/green-growth.svg", color: "green" as const, delay: 0.25 },
            ].map((card) => (
              <StatCard key={card.title} {...card} />
            ))}
          </div>

          {/* ============================================ */}
          {/* TOOLBAR — matches Client List toolbar */}
          {/* ============================================ */}
          <div className="mb-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

              {/* Left side: Search + Filters */}
              <div className="flex flex-1 flex-col gap-3 md:flex-row md:items-center">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search jobs, clients, codes..."
                    className="pl-9 rounded-md border-[rgba(15,23,42,0.1)]"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isMobile ? (
                    <Button variant="outline" className="rounded-md" onClick={() => setFiltersOpen(true)}>
                      <Filter size={16} className="mr-2" />
                      Filters
                    </Button>
                  ) : (
                    <>
                      <Select value={stageFilter} onValueChange={setStageFilter}>
                        <SelectTrigger className="w-[140px] rounded-md border-[rgba(15,23,42,0.1)]">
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

                      <Select value={jobTypeFilter} onValueChange={setJobTypeFilter}>
                        <SelectTrigger className="w-[140px] rounded-md border-[rgba(15,23,42,0.1)]">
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

                      <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                        <SelectTrigger className="w-[140px] rounded-md border-[rgba(15,23,42,0.1)]">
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
                    </>
                  )}

                  {hasActiveFilters && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-md text-[#6c5ce7] border-[#6c5ce7]/30 hover:bg-[#6c5ce7]/5"
                      onClick={() => {
                        setSearch("");
                        setStageFilter("ALL");
                        setPriorityFilter("ALL");
                        setJobTypeFilter("ALL");
                      }}
                    >
                      Clear Filters
                    </Button>
                  )}
                </div>
              </div>

              {/* Right side: View toggle */}
              <div className="flex items-center gap-2">
                <div className="flex items-center border border-[rgba(15,23,42,0.1)] rounded-md overflow-hidden">
                  <button
                    onClick={() => setViewMode("kanban")}
                    className={cn(
                      "p-2 transition-colors",
                      viewMode === "kanban"
                        ? "bg-[#6c5ce7] text-white"
                        : "bg-white text-[#475569] hover:bg-[#F1F5F9]"
                    )}
                    title="Kanban"
                  >
                    <FolderKanban size={16} />
                  </button>
                  <button
                    onClick={() => setViewMode("grid")}
                    className={cn(
                      "p-2 transition-colors",
                      viewMode === "grid"
                        ? "bg-[#6c5ce7] text-white"
                        : "bg-white text-[#475569] hover:bg-[#F1F5F9]"
                    )}
                    title="Grid"
                  >
                    <LayoutGrid size={16} />
                  </button>
                  <button
                    onClick={() => setViewMode("table")}
                    className={cn(
                      "p-2 transition-colors",
                      viewMode === "table"
                        ? "bg-[#6c5ce7] text-white"
                        : "bg-white text-[#475569] hover:bg-[#F1F5F9]"
                    )}
                    title="List"
                  >
                    <List size={16} />
                  </button>
                </div>
              </div>
            </div>

            {/* Bulk Actions (when selected) */}
            <AnimatePresence>
              {selectedProjects.size > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 pt-3 border-t border-[rgba(15,23,42,0.06)] flex items-center gap-3"
                >
                  <span className="text-sm font-medium text-[#6c5ce7]">
                    {selectedProjects.size} selected
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-md text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => {
                      // Could add bulk delete
                      setSelectedProjects(new Set());
                    }}
                  >
                    <Trash2 size={14} className="mr-1" /> Clear Selection
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ============================================ */}
          {/* PROJECT LIST / GRID */}
          {/* ============================================ */}
          <div className={cn("overflow-hidden", viewMode === "kanban" && jobsTab !== "templates" ? "bg-transparent" : "bg-white rounded-md border border-[rgba(15,23,42,0.06)]")}>
            {projectsQuery.isLoading ? (
              <div className="p-6">
                <ProjectsLoadingGrid />
              </div>
            ) : orderedProjects.length === 0 ? (
              <div className="p-6">
                <EmptyState isTemplate={jobsTab === "templates"} onCreate={() => jobsTab === "templates" ? openTemplateDialog() : navigate("/projects/add")} canCreate={canCreateProjects} />
              </div>
            ) : jobsTab === "templates" ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[rgba(15,23,42,0.06)] bg-[#F8FAFC]/60">
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Name</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Job Type</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Tasks Count</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Created By</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Last Updated</th>
                      <th className="py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedProjects.map((template) => {
                      const customFields = getProjectCustomFields(template);
                      return (
                        <tr key={template.id} className="border-b border-[rgba(15,23,42,0.06)] last:border-0 hover:bg-[#F8FAFC]/80">
                          <td className="px-4 py-4">
                            <div className="font-semibold text-[#0F172A]">{String(customFields.templateName || template.name)}</div>
                            <div className="text-xs text-[#64748B]">{String(customFields.defaultTimeline || "4-5 Days")} timeline</div>
                          </td>
                          <td className="px-4 py-4">
                            <Badge className="rounded-full bg-[#6c5ce7]/10 text-[#6c5ce7]">{getProjectJobType(template)}</Badge>
                          </td>
                          <td className="px-4 py-4 text-sm text-[#475569]">{getTemplateTasks(template).length}</td>
                          <td className="px-4 py-4 text-sm text-[#475569]">{String(template.createdById || "Workspace")}</td>
                          <td className="px-4 py-4 text-sm text-[#475569]">{formatTimelineDate(template.updatedAt)}</td>
                          <td className="px-4 py-4 text-right">
                            <div className="flex justify-end gap-2">
                              <Button variant="outline" size="sm" className="rounded-md" onClick={() => navigate(`/projects/${template.id}`)}>
                                View
                              </Button>
                              {canUpdateProjects ? (
                                <Button variant="outline" size="sm" className="rounded-md" onClick={() => openTemplateDialog(template)}>
                                  Edit
                                </Button>
                              ) : null}
                              {canCreateProjects ? (
                                <Button size="sm" className="rounded-md bg-[#6c5ce7] text-white hover:bg-[#5b4bd5]" onClick={() => handleUseTemplate(template)}>
                                  Use Template
                                </Button>
                              ) : null}
                              {canDeleteProjects ? (
                                <Button variant="outline" size="sm" className="rounded-md text-red-600 border-red-200 hover:bg-red-50" onClick={() => setPendingDelete(template)}>
                                  Delete
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : viewMode === "kanban" ? (
              <ProjectKanbanBoard
                projects={orderedProjects}
                selectedProjects={selectedProjects}
                draggingProjectId={draggingProjectId}
                onSelect={toggleSelect}
                onView={(project) => navigate(`/projects/${project.id}`)}
                onEdit={(project) => navigate(`/projects/${project.id}/edit`)}
                onDelete={handleArchiveOrRestore}
                onDragStart={(project) => setDraggingProjectId(project.id)}
                onDragEnd={() => setDraggingProjectId(null)}
                onStageDrop={handleStageDrop}
                canUpdate={canUpdateProjects}
                canDelete={canDeleteProjects}
              />
            ) : isMobile ? (
              <div className="p-4 space-y-3">
                {orderedProjects.map((project) => (
                  <MobileJobCard
                    key={project.id}
                    project={project}
                    onView={() => navigate(`/projects/${project.id}`)}
                    onArchive={() => handleArchiveOrRestore(project)}
                    canArchive={canDeleteProjects}
                  />
                ))}
              </div>
            ) : viewMode === "table" ? (
              /* TABLE VIEW */
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[rgba(15,23,42,0.06)] bg-[#F8FAFC]/60">
                      <th className="py-3 px-4 text-left">
                        <Checkbox
                          checked={allSelected}
                          onCheckedChange={toggleSelectAll}
                          className="border-slate-300 data-[state=checked]:bg-[#6c5ce7] data-[state=checked]:border-[#8b5cf6]"
                        />
                      </th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Project</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Stage</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Priority</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Contract</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Profit</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Site</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Due</th>
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-[#64748B]">Progress</th>
                      <th className="py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {orderedProjects.map((project) => (
                        <ProjectRow
                          key={project.id}
                          project={project}
                          isSelected={selectedProjects.has(project.id)}
                          onSelect={() => toggleSelect(project.id)}
                          onView={() => navigate(`/projects/${project.id}`)}
                          onEdit={() => navigate(`/projects/${project.id}/edit`)}
                          onDelete={() => handleArchiveOrRestore(project)}
                          canUpdate={canUpdateProjects}
                          canDelete={canDeleteProjects}
                        />
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            ) : (
              /* GRID VIEW */
              <div className="p-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <AnimatePresence>
                    {orderedProjects.map((project) => (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        isSelected={selectedProjects.has(project.id)}
                        onSelect={() => toggleSelect(project.id)}
                        onView={() => navigate(`/projects/${project.id}`)}
                        onEdit={() => navigate(`/projects/${project.id}/edit`)}
                        onDelete={() => handleArchiveOrRestore(project)}
                        canUpdate={canUpdateProjects}
                        canDelete={canDeleteProjects}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {/* Footer / Results count */}
            <div className="px-4 py-3 border-t border-[rgba(15,23,42,0.06)] bg-[#F8FAFC]/60 flex items-center justify-between text-sm text-[#64748B]">
              <span>Showing {orderedProjects.length} of {allProjects.length} projects</span>
              <span>{selectedProjects.size > 0 ? `${selectedProjects.size} selected` : ""}</span>
            </div>
          </div>
        </div>
      </main>

      {isMobile && canCreateProjects && (
        <MobileCreateFab
          onClick={() => jobsTab === "templates" ? openTemplateDialog() : navigate("/projects/add")}
          ariaLabel="Add Job"
          className="bg-[#6c5ce7] shadow-[0_16px_36px_rgba(108, 92, 231,0.35)] hover:bg-[#5b4bd5]"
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
              <label className="text-xs font-medium text-[#475569]">Stage</label>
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
              <label className="text-xs font-medium text-[#475569]">Job Type</label>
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
              <label className="text-xs font-medium text-[#475569]">Priority</label>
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
          <DrawerFooter className="border-t bg-white">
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
            <Button className="rounded-md bg-[#6c5ce7] hover:bg-[#5b4bd5]" onClick={() => setFiltersOpen(false)}>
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
                <label className="text-xs font-medium text-[#475569]">Template Name</label>
                <Input
                  value={templateForm.name}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="Roof Replacement Standard"
                  className="rounded-md"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#475569]">Job Type</label>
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
                <label className="text-xs font-medium text-[#475569]">Default Timeline</label>
                <Input
                  value={templateForm.defaultTimeline}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, defaultTimeline: event.target.value }))}
                  placeholder="4-5 Days"
                  className="rounded-md"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#475569]">Crew Size</label>
                <Input
                  type="number"
                  min={1}
                  value={templateForm.crewSize}
                  onChange={(event) => setTemplateForm((prev) => ({ ...prev, crewSize: event.target.value }))}
                  className="rounded-md"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Task List</h3>
                  <p className="text-xs text-[#64748B]">These tasks copy into each job created from this template.</p>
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
                  <div key={index} className="rounded-md border border-[rgba(15,23,42,0.08)] bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_120px_120px_auto]">
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-[#475569]">Task</label>
                        <Input
                          value={task.title}
                          onChange={(event) => updateTemplateTask(index, { title: event.target.value })}
                          placeholder="Task name"
                          className="rounded-md"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-[#475569]">Day</label>
                        <Input
                          type="number"
                          min={0}
                          value={task.offsetDays ?? index}
                          onChange={(event) => updateTemplateTask(index, { offsetDays: Number(event.target.value) })}
                          className="rounded-md"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-[#475569]">Minutes</label>
                        <Input
                          type="number"
                          min={0}
                          value={task.estimatedMinutes ?? ""}
                          onChange={(event) => updateTemplateTask(index, { estimatedMinutes: Number(event.target.value) || undefined })}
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
                ? `${pendingDelete.name} will be removed from the active operations board. Historical financials and activity will remain in the system.`
                : "This job will be removed from the active operations board."}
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
              className="rounded-md bg-[#6c5ce7] hover:bg-[#5b4bd5]"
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
    </div>
  );
}
