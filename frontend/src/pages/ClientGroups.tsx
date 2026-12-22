
// src/pages/ClientGroups.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";

import "./client-groups-planora.css";
import { getApiErrorMessage, wasPermissionDeniedShown } from "@/services/api/http-client";
import TplIcon from "@/components/planora/tpl/Icon";
import { AvatarStack, Card, Chip, Menu, PageHead, SearchInput, Segmented, Select as TSelect } from "@/components/planora/tpl/ui";
import { hueOf } from "@/components/planora/tpl/format";
import { KpiRow, TplNotice, TplPage } from "./Leads/tpl-kit";
import {
  getGroups,
  createGroup as createGroupApi,
  updateGroup as updateGroupApi,
  deleteGroup as deleteGroupApi,
  addGroupMembers,
  removeGroupMember,
} from "@/features/groups";
import { getClients } from "@/features/clients";
import { Loader2 } from "lucide-react";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { FormIllustration } from "@/components/forms/FormIllustration";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  ListCardSkeleton,
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";
import {
  AlertCircle,
  Users,
  UserPlus,
  UserMinus,
  UserCheck,
  User,
  Search,
  Plus,
  Filter,
  Download,
  Upload,
  MoreHorizontal,
  MoreVertical,
  LayoutGrid,
  List,
  ChevronRight,
  ChevronDown,
  Eye,
  Pencil,
  Trash2,
  Copy,
  Check,
  X,
  Star,
  StarOff,
  Mail,
  Phone,
  MapPin,
  Globe,
  Building2,
  Briefcase,
  Calendar,
  CalendarDays,
  Clock,
  DollarSign,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Settings,
  Tag,
  Tags,
  Folder,
  FolderPlus,
  FolderOpen,
  Layers,
  Target,
  Zap,
  Sparkles,
  Crown,
  Shield,
  Heart,
  Award,
  Gem,
  CircleDollarSign,
  PieChart,
  BarChart3,
  Activity,
  Send,
  MessageSquare,
  Bell,
  Link as LinkIcon,
  ExternalLink,
  Palette,
  Hash,
  AtSign,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";

// ============================================
// TYPES
// ============================================

interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  avatar?: string;
  status: "active" | "inactive" | "pending";
  totalRevenue: number;
  projectsCount: number;
  lastActivity: Date;
  joinedDate: Date;
  tags?: string[];
}

interface ClientGroup {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  type: "segment" | "tier" | "industry" | "region" | "custom";
  members: Client[];
  memberDetailsAvailable?: boolean;
  memberCount: number;
  totalRevenue: number;
  avgRevenue: number;
  isDefault: boolean;
  isAutomatic: boolean;
  rules?: GroupRule[];
  createdBy: string;
  createdAt: Date;
  updatedAt?: Date;
}

interface GroupRule {
  id: string;
  field: string;
  operator: string;
  value: string;
}

interface GroupStats {
  totalGroups: number;
  totalClients: number;
  avgGroupSize: number;
  totalRevenue: number;
  topGroup: string;
  avgRevenue: number;
}

// ============================================
// CONSTANTS & DATA
// ============================================

const groupIcons: { [key: string]: LucideIcon } = {
  users: Users,
  crown: Crown,
  gem: Gem,
  star: Star,
  shield: Shield,
  heart: Heart,
  award: Award,
  target: Target,
  zap: Zap,
  building: Building2,
  briefcase: Briefcase,
  globe: Globe,
  folder: Folder,
  layers: Layers,
  tag: Tag,
};

const groupColors = [
  { id: "blue", color: "#3B82F6", name: "Blue" },
  { id: "purple", color: "#8B5CF6", name: "Purple" },
  { id: "green", color: "#22C55E", name: "Green" },
  { id: "yellow", color: "#EAB308", name: "Yellow" },
  { id: "red", color: "#EF4444", name: "Red" },
  { id: "pink", color: "#EC4899", name: "Pink" },
  { id: "teal", color: "#14B8A6", name: "Teal" },
  { id: "orange", color: "#F97316", name: "Orange" },
  { id: "indigo", color: "#6366F1", name: "Indigo" },
  { id: "gray", color: "#6B7280", name: "Gray" },
];

// Group colours are stored as hex (the API and other screens can't resolve
// CSS variables, and the UI appends alpha to them). Older groups saved a
// CSS-variable string; read those as the matching palette hex.
const DEFAULT_GROUP_COLOR = "#3B82F6";
const LEGACY_GROUP_COLORS: Record<string, string> = {
  "hsl(var(--info-ink))": "#3B82F6",
  "hsl(var(--primary))": "#8B5CF6",
  "hsl(var(--success-ink))": "#22C55E",
  "hsl(var(--warning-ink))": "#EAB308",
  "hsl(var(--destructive-ink))": "#EF4444",
  "hsl(var(--pink))": "#EC4899",
  "hsl(var(--muted-foreground))": "#6B7280",
};
export const toGroupHexColor = (color?: string | null): string => {
  const value = (color || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toUpperCase();
  return LEGACY_GROUP_COLORS[value] || DEFAULT_GROUP_COLOR;
};

const groupTypes = [
  { id: "segment", name: "Segment", description: "Group by behavior or characteristics" },
  { id: "tier", name: "Tier", description: "Group by value or subscription level" },
  { id: "industry", name: "Industry", description: "Group by business sector" },
  { id: "region", name: "Region", description: "Group by geographic location" },
  { id: "custom", name: "Custom", description: "Custom grouping criteria" },
];


// ============================================
// UTILITY FUNCTIONS
// ============================================

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
};

const formatNumber = (num: number): string => {
  return new Intl.NumberFormat("en-CA").format(num);
};

const getInitials = (name: string): string => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();
};

const getTypeInfo = (type: string) => {
  return groupTypes.find((t) => t.id === type) || groupTypes[4];
};

const getRelativeTime = (date: Date): string => {
  const now = new Date();
  const diffInDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffInDays === 0) return "Today";
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
  return formatDate(date);
};

// ============================================
// TEMPLATE HELPERS (Planora Contacts.jsx company card / people row)
// ============================================

/** Group icon id → template icon name. */
const GROUP_TPL_ICON: Record<string, string> = {
  users: "users",
  crown: "crown",
  gem: "sparkle",
  star: "star",
  shield: "shield",
  heart: "heart",
  award: "trophy",
  target: "target",
  zap: "zap",
  building: "building",
  briefcase: "briefcase",
  globe: "globe",
  folder: "archive",
  layers: "layers",
  tag: "tag",
};

const GROUP_TYPE_TONE: Record<string, string> = {
  segment: "accent",
  tier: "amber",
  industry: "blue",
  region: "teal",
  custom: "muted",
};

const MEMBER_DETAILS_UNAVAILABLE = "Member details are unavailable from the group API";

type GroupActionProps = {
  group: ClientGroup;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onManageMembers: () => void;
  onDuplicate: () => void;
  onEmail: () => void;
  onExportMembers: () => void;
  /** Change actions show only for roles holding groups.create / update / delete. */
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
};

/** Row/card "⋯" menu. Member actions only appear when the API returned the member list. */
const groupMenuItems = (p: GroupActionProps) => {
  const members = Boolean(p.group.memberDetailsAvailable);
  return [
    { label: "View Details", icon: "eye", run: p.onClick },
    ...(members && p.canUpdate !== false ? [{ label: "Manage Members", icon: "users", run: p.onManageMembers }] : []),
    ...(p.canUpdate !== false ? [{ label: "Edit Group", icon: "edit", run: p.onEdit }] : []),
    ...(p.canCreate !== false ? [{ label: "Duplicate", icon: "copy", run: p.onDuplicate }] : []),
    ...(members
      ? ["divider", { label: "Email Group", icon: "mail", run: p.onEmail }, { label: "Export Members", icon: "download", run: p.onExportMembers }]
      : []),
    ...(!p.group.isDefault && p.canDelete !== false ? ["divider", { label: "Delete", icon: "trash", tone: "danger", run: p.onDelete }] : []),
  ];
};

const GroupIcon = ({ group, size = 40 }: { group: ClientGroup; size?: number }) => (
  <span
    className="lp-ic plg-ic"
    style={{ "--kc": group.color, width: size, height: size, borderRadius: Math.round(size / 3.4) } as React.CSSProperties}
    aria-hidden="true"
  >
    <TplIcon name={GROUP_TPL_ICON[group.icon] || "users"} size={Math.round(size * 0.48)} />
  </span>
);

const MemberStack = ({ group, max, size = 28 }: { group: ClientGroup; max: number; size?: number }) =>
  group.members.length ? (
    <AvatarStack
      people={group.members.map((m) => ({ id: m.id, name: m.name || m.email || "Client", hue: hueOf(m.name || String(m.id)) }))}
      max={max}
      size={size}
    />
  ) : (
    <span className="lp-muted plg-none">{group.memberCount ? `${formatNumber(group.memberCount)} members` : "No members yet"}</span>
  );

/** Lucide bolt kept as a real SVG with a <title>, so screen readers and tooltips name it. */
const AutoBadge = ({ size = 14 }: { size?: number }) => (
  <Zap size={size} className="plg-auto" aria-label="Auto-updated"><title>Auto-updated</title></Zap>
);

// ============================================
// GROUP CARD COMPONENT (template `.co-card` with member avatars)
// ============================================

const GroupCard = React.forwardRef<HTMLElement, Partial<GroupActionProps> & { group: ClientGroup; index?: number }>(({
  group,
  onClick = () => undefined,
  onEdit = () => undefined,
  onDelete = () => undefined,
  onManageMembers = () => undefined,
  onDuplicate = () => undefined,
  onEmail = () => undefined,
  onExportMembers = () => undefined,
  canCreate,
  canUpdate,
  canDelete,
  index = 0,
}, ref) => {
  const typeInfo = getTypeInfo(group.type);
  const actions = { group, onClick, onEdit, onDelete, onManageMembers, onDuplicate, onEmail, onExportMembers, canCreate, canUpdate, canDelete };
  return (
    <article
      ref={ref}
      className="card co-card plg-card"
      style={{ "--i": index, "--lc": group.color, "--d": `calc(${240 + index * 50}ms * var(--stagger, 1))` } as React.CSSProperties}
      role="button"
      tabIndex={0}
      aria-label={`${group.name}: open group`}
      onClick={onClick}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onClick();
      }}
    >
      <span className="co-band" aria-hidden="true" />
      <div className="co-top rv" style={{ "--i": 0 } as React.CSSProperties}>
        <GroupIcon group={group} size={46} />
        <div className="co-name">
          <h4>
            <span className="plg-name">{group.name}</span>
            {group.isAutomatic ? <AutoBadge /> : null}
          </h4>
          <small>{group.description || typeInfo.description}</small>
        </div>
        <span onClick={(event) => event.stopPropagation()}>
          <Menu icon="dotsV" size={18} label={`Actions for ${group.name}`} items={groupMenuItems(actions)} />
        </span>
      </div>
      <div className="lp-chips rv" style={{ "--i": 1 } as React.CSSProperties}>
        <Chip tone={GROUP_TYPE_TONE[group.type] || "muted"} dot>
          {typeInfo.name}
        </Chip>
        {group.isDefault ? <Chip tone="muted">Default</Chip> : null}
      </div>
      <dl className="co-stats plg-stats rv" style={{ "--i": 2 } as React.CSSProperties}>
        <div>
          <dt>Members</dt>
          <dd>{formatNumber(group.memberCount)}</dd>
        </div>
        <div>
          <dt>Total Revenue</dt>
          <dd>{group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}</dd>
        </div>
        <div>
          <dt>Avg Revenue</dt>
          <dd>{group.memberDetailsAvailable ? formatCurrency(group.avgRevenue) : "—"}</dd>
        </div>
      </dl>
      <div className="co-foot rv" style={{ "--i": 3 } as React.CSSProperties}>
        <MemberStack group={group} max={5} />
        <span className="lp-muted plg-updated">Updated {getRelativeTime(group.updatedAt || group.createdAt)}</span>
      </div>
    </article>
  );
});
GroupCard.displayName = "GroupCard";

const MobileGroupCard = (props: GroupActionProps & { index?: number }) => (
  <SwipeActionCard onView={props.onClick} onDelete={props.onDelete}>
    <GroupCard {...props} />
  </SwipeActionCard>
);

// ============================================
// GROUP TABLE ROW COMPONENT (template `.ct-table` row)
// ============================================

const GroupTableRow = ({ index = 0, ...p }: GroupActionProps & { index?: number }) => {
  const { group } = p;
  const typeInfo = getTypeInfo(group.type);
  return (
    <tr className="click" style={{ "--i": index } as React.CSSProperties} onClick={p.onClick}>
      <td className="td-person">
        <div className="person">
          <GroupIcon group={group} size={38} />
          <div>
            <strong>
              {group.name}
              {group.isDefault ? (
                <Chip tone="muted" className="plg-inline-chip">
                  Default
                </Chip>
              ) : null}
              {group.isAutomatic ? <AutoBadge size={13} /> : null}
            </strong>
            <small>{group.description || "—"}</small>
          </div>
        </div>
      </td>
      <td>
        <Chip tone={GROUP_TYPE_TONE[group.type] || "muted"} dot>
          {typeInfo.name}
        </Chip>
      </td>
      <td>
        <span className="plg-members">
          <MemberStack group={group} max={3} size={26} />
          {group.members.length ? <b>{formatNumber(group.memberCount)}</b> : null}
        </span>
      </td>
      <td className="num">{group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}</td>
      <td className="num lp-muted hide-md">{group.memberDetailsAvailable ? formatCurrency(group.avgRevenue) : "—"}</td>
      <td className="lp-muted nowrap hide-md">{formatDate(group.createdAt)}</td>
      <td className="td-menu" onClick={(event) => event.stopPropagation()}>
        <span className="lp-acts">
          {p.canUpdate !== false ? (
            <>
              <button
                type="button"
                className="icon-btn sm"
                onClick={p.onManageMembers}
                disabled={!group.memberDetailsAvailable}
                aria-label={`Manage members of ${group.name}`}
                data-tip={group.memberDetailsAvailable ? "Manage Members" : MEMBER_DETAILS_UNAVAILABLE}
              >
                <TplIcon name="users" size={16} />
              </button>
              <button type="button" className="icon-btn sm" onClick={p.onEdit} aria-label={`Edit ${group.name}`} data-tip="Edit">
                <TplIcon name="edit" size={16} />
              </button>
            </>
          ) : null}
          <Menu label={`Actions for ${group.name}`} items={groupMenuItems(p)} />
        </span>
      </td>
    </tr>
  );
};

// ============================================
// GROUP FORM DIALOG
// ============================================

const GroupFormDialog = ({
  isOpen,
  onClose,
  group,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  group: ClientGroup | null;
  onSubmit: (data: Partial<ClientGroup>) => void;
}) => {
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    color: DEFAULT_GROUP_COLOR,
    icon: "users",
    type: "custom" as ClientGroup["type"],
    isAutomatic: false,
  });

  useEffect(() => {
    if (group) {
      setFormData({
        name: group.name,
        description: group.description || "",
        color: toGroupHexColor(group.color),
        icon: group.icon,
        type: group.type,
        isAutomatic: group.isAutomatic,
      });
    } else {
      setFormData({
        name: "",
        description: "",
        color: DEFAULT_GROUP_COLOR,
        icon: "users",
        type: "custom",
        isAutomatic: false,
      });
    }
  }, [group, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    onSubmit(formData);
    onClose();
  };

  const SelectedIcon = groupIcons[formData.icon] || Users;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <Users size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {group ? "Edit Group" : "Create New Group"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {group ? "Update group settings" : "Create a new client group for better organization"}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="zf-body space-y-5">
          {/* Group Name */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Group Name <span className="text-red-500">*</span>
            </Label>
            <Input
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Enterprise Clients, VIP Members"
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
              placeholder="Describe this group's purpose..."
              rows={3}
              className="rounded-md resize-none"
            />
          </div>

          {/* Type */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Group Type</Label>
            <Select
              value={formData.type}
              onValueChange={(val) => setFormData({ ...formData, type: val as ClientGroup["type"] })}
            >
              <SelectTrigger className="h-11 rounded-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-md">
                {groupTypes.map((type) => (
                  <SelectItem key={type.id} value={type.id} className="rounded-md">
                    <div>
                      <p className="font-medium">{type.name}</p>
                      <p className="text-xs text-muted-foreground">{type.description}</p>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Icon Selection */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Icon</Label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(groupIcons).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFormData({ ...formData, icon: key })}
                  className={cn(
                    "w-10 h-10 rounded-md flex items-center justify-center transition-all",
                    formData.icon === key
                      ? "ring-2 ring-primary ring-offset-2"
                      : "hover:bg-white/10"
                  )}
                  style={{
                    backgroundColor: formData.icon === key ? `${formData.color}15` : undefined,
                  }}
                >
                  <Icon
                    size={20}
                    style={{ color: formData.icon === key ? formData.color : "hsl(var(--muted-foreground))" }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Color Selection */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Color</Label>
            <div className="flex flex-wrap gap-2">
              {groupColors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, color: c.color })}
                  className={cn(
                    "w-8 h-8 rounded-md transition-all",
                    formData.color === c.color && "ring-2 ring-offset-2 ring-primary"
                  )}
                  style={{ backgroundColor: c.color }}
                  title={c.name}
                />
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="p-4 bg-soft rounded-md">
            <p className="text-xs text-ink-2 mb-3">Preview</p>
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-md flex items-center justify-center"
                style={{ backgroundColor: `${formData.color}15` }}
              >
                <SelectedIcon size={24} style={{ color: formData.color }} />
              </div>
              <div>
                <p className="font-semibold text-foreground">
                  {formData.name || "Group Name"}
                </p>
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium capitalize"
                  style={{ backgroundColor: `${formData.color}10`, color: formData.color }}
                >
                  {getTypeInfo(formData.type).name}
                </span>
              </div>
            </div>
          </div>

          {/* Auto-update Toggle */}
          <div className="flex items-center justify-between p-3.5 sm:p-4 bg-soft rounded-xl border border-[rgba(15,23,42,0.06)]">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-amber-50 text-amber-500">
                <Zap size={18} />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">Auto-update Members</p>
                <p className="text-xs text-muted-foreground">Automatically add clients based on rules</p>
              </div>
            </div>
            <Switch
              checked={formData.isAutomatic}
              onCheckedChange={(checked) => setFormData({ ...formData, isAutomatic: checked })}
              className="data-[state=checked]:bg-primary shrink-0 touch-exempt"
            />
          </div>

          <DialogFooter className="zf-footer">
            <Button type="button" variant="outline" onClick={onClose} className="zf-btn zf-btn-secondary">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!formData.name.trim()}
              className="zf-btn zf-btn-primary"
            >
              {group ? (
                <>
                  <Check size={16} className="mr-2" /> Update Group
                </>
              ) : (
                <>
                  <Plus size={16} className="mr-2" /> Create Group
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="client" size={220} />
            <div className="zf-illus-caption">
              <strong>Keep clients organized</strong>
              <span>Group customers by tier, region or project type.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MANAGE MEMBERS DIALOG
// ============================================

const ManageMembersDialog = ({
  isOpen,
  onClose,
  group,
  allClients,
  onUpdateMembers,
}: {
  isOpen: boolean;
  onClose: () => void;
  group: ClientGroup | null;
  allClients: Client[];
  onUpdateMembers: (members: Client[]) => Promise<boolean>;
}) => {
  const { isMobile } = useIsMobile();
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (group) {
      setSelectedMembers(new Set(group.members.map((m) => m.id)));
    }
  }, [group, isOpen]);

  if (!group) return null;

  const filteredClients = allClients.filter((client) => {
    const query = searchQuery.toLowerCase();
    return (
      client.name.toLowerCase().includes(query) ||
      client.email.toLowerCase().includes(query) ||
      client.company.toLowerCase().includes(query)
    );
  });

  const toggleMember = (clientId: string) => {
    setSelectedMembers((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(clientId)) {
        newSet.delete(clientId);
      } else {
        newSet.add(clientId);
      }
      return newSet;
    });
  };

  const handleSave = async () => {
    const members = allClients.filter((c) => selectedMembers.has(c.id));
    if (await onUpdateMembers(members)) onClose();
  };

  const IconComponent = groupIcons[group.icon] || Users;

  const content = (
    <>
      <div
        className="p-6 border-b border-[rgba(15,23,42,0.06)]"
        style={{ background: `linear-gradient(to right, ${group.color}10, transparent)` }}
      >
        {isMobile ? (
          <DrawerHeader className="p-0 text-left">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-md flex items-center justify-center"
                style={{ backgroundColor: `${group.color}20` }}
              >
                <IconComponent size={24} style={{ color: group.color }} />
              </div>
              <div>
                <DrawerTitle className="text-xl font-bold text-foreground">
                  Manage Members
                </DrawerTitle>
                <DrawerDescription className="text-muted-foreground">
                  {group.name} • {selectedMembers.size} members selected
                </DrawerDescription>
              </div>
            </div>
          </DrawerHeader>
        ) : (
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-md flex items-center justify-center"
                style={{ backgroundColor: `${group.color}20` }}
              >
                <IconComponent size={24} style={{ color: group.color }} />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold text-foreground">
                  Manage Members
                </DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  {group.name} • {selectedMembers.size} members selected
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        )}
      </div>

      <div className="p-4 border-b border-[rgba(15,23,42,0.06)]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clients..."
            className="pl-9 h-10 rounded-md border-[rgba(15,23,42,0.06)]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[400px] p-4">
        <div className="space-y-2">
          {filteredClients.map((client) => {
            const isSelected = selectedMembers.has(client.id);

            return (
              <div
                key={client.id}
                onClick={() => toggleMember(client.id)}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-md cursor-pointer transition-all",
                  isSelected
                    ? "bg-primary/10 border border-primary/30"
                    : "hover:bg-soft border border-transparent"
                )}
              >
                {/* The row's onClick already toggles; stop the checkbox click from bubbling
                    so one click doesn't toggle twice and cancel itself. */}
                <Checkbox
                  checked={isSelected}
                  onClick={(event) => event.stopPropagation()}
                  onCheckedChange={() => toggleMember(client.id)}
                  className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                />
                <Avatar className="h-10 w-10">
                  <AvatarImage src={client.avatar} />
                  <AvatarFallback className="bg-slate-200 text-sm">
                    {getInitials(client.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground">{client.name}</p>
                  <p className="text-sm text-muted-foreground truncate">{client.company}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-foreground">
                    {formatCurrency(client.totalRevenue)}
                  </p>
                  <p className="text-xs text-ink-2">
                    {client.projectsCount} {client.projectsCount === 1 ? "project" : "projects"}
                  </p>
                </div>
                {isSelected && (
                  <Check size={16} className="text-primary" />
                )}
              </div>
            );
          })}

          {filteredClients.length === 0 && (
            <div className="text-center py-8">
              <Users size={32} className="text-ink-2 mx-auto mb-2" />
              <p className="text-muted-foreground">No clients found</p>
            </div>
          )}
        </div>
      </div>

      <div className="p-6 pt-4 border-t border-[rgba(15,23,42,0.06)]">
        <div className="flex-1 text-sm text-muted-foreground">
          {selectedMembers.size} of {allClients.length} clients selected
        </div>
        <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} className="rounded-md">
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            className="bg-primary hover:bg-primary text-primary-foreground rounded-md"
          >
            <Check size={16} className="mr-2" />
            Save Changes
          </Button>
        </div>
      </div>
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={onClose}>
        <DrawerContent className="max-h-[90vh] rounded-t-[24px] border-none bg-card">
          <div className="overflow-y-auto">{content}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] p-0 rounded-md overflow-hidden max-h-[80vh]">
        {content}
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// GROUP DETAILS DIALOG
// ============================================

const GroupDetailsDialog = ({
  isOpen,
  onClose,
  group,
  onEdit,
  onManageMembers,
  onEmail,
  onExportMembers,
  canUpdate = true,
}: {
  isOpen: boolean;
  onClose: () => void;
  group: ClientGroup | null;
  onEdit: () => void;
  onManageMembers: () => void;
  onEmail: () => void;
  onExportMembers: () => void;
  canUpdate?: boolean;
}) => {
  const { isMobile } = useIsMobile();
  if (!group) return null;

  const IconComponent = groupIcons[group.icon] || Users;
  const typeInfo = getTypeInfo(group.type);

  // Calculate stats
  const activeMembers = group.members.filter((m) => m.status === "active").length;
  const avgProjects = group.members.length > 0
    ? Math.round(group.members.reduce((acc, m) => acc + m.projectsCount, 0) / group.members.length)
    : 0;

  const content = (
    <div className="zf-split">
      <div className="zf-split-main">
        <div className="zf-header">
          <div
            className="zf-header-icon"
            style={{ background: `${group.color}1a`, color: group.color }}
          >
            <IconComponent size={20} />
          </div>
          <div className="zf-header-text">
            <div className="zf-header-title">{group.name}</div>
            <div className="zf-header-desc">{group.description}</div>
          </div>
          <div className="zf-header-badges">
            {group.isDefault && <span className="zf-badge">Default</span>}
            {group.isAutomatic && (
              <span className="zf-badge tone-amber">
                <Zap size={11} /> Auto
              </span>
            )}
            <span className="zf-badge tone-blue capitalize">
              <Tag size={11} />
              {typeInfo.name}
            </span>
          </div>
        </div>

        <div className="zf-body">
          {/* Stats Grid */}
          <div className="zf-stat-grid">
            <div className="zf-stat-tile">
              <strong>{group.memberCount}</strong>
              <span>Total Members</span>
            </div>
            <div className="zf-stat-tile tone-green">
              <strong>{group.memberDetailsAvailable ? activeMembers : "—"}</strong>
              <span>Active</span>
            </div>
            <div className="zf-stat-tile tone-purple">
              <strong>{group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}</strong>
              <span>Total Revenue</span>
            </div>
            <div className="zf-stat-tile tone-amber">
              <strong>{group.memberDetailsAvailable ? avgProjects : "—"}</strong>
              <span>Avg Projects</span>
            </div>
          </div>

          {/* Auto Rules */}
          {group.isAutomatic && group.rules && group.rules.length > 0 && (
            <div className="zf-detail-row">
              <span className="zf-detail-chip tone-amber">
                <Zap size={18} />
              </span>
              <div className="zf-detail-main">
                <p className="zf-detail-title">Automatic Membership Rules</p>
                <div className="zf-detail-list">
                  {group.rules.map((rule) => (
                    <div key={rule.id} className="zf-detail-person">
                      <span className="zf-detail-title capitalize">{rule.field}</span>
                      <span className="zf-detail-sub">
                        {rule.operator.replace(/([A-Z])/g, ' $1').toLowerCase()}
                      </span>
                      <span className="zf-detail-title">{rule.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Members List */}
          <div className="zf-detail-row">
            <span className="zf-detail-chip tone-cyan">
              <Users size={18} />
            </span>
            <div className="zf-detail-main">
              <div className="flex items-center justify-between gap-2">
                <p className="zf-detail-title">Members ({group.memberCount})</p>
                {canUpdate ? (
                  <button
                    type="button"
                    onClick={onManageMembers}
                    disabled={!group.memberDetailsAvailable}
                    className="zf-btn zf-btn-secondary zf-btn-sm"
                  >
                    <UserPlus size={13} />
                    Manage
                  </button>
                ) : null}
              </div>
              {!group.memberDetailsAvailable && (
                <p className="zf-detail-sub">Member names and activity are unavailable from the group API.</p>
              )}
              <div className="zf-table-wrap mt-2">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-soft">
                      <TableHead>Client</TableHead>
                      <TableHead>Company</TableHead>
                      <TableHead>Revenue</TableHead>
                      <TableHead>Projects</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.members.slice(0, 5).map((member) => (
                      <TableRow key={member.id} className="hover:bg-soft">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={member.avatar} />
                              <AvatarFallback className="text-xs bg-slate-200">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium text-foreground">{member.name}</p>
                              <p className="text-xs text-muted-foreground">{member.email}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-ink-2">{member.company}</TableCell>
                        <TableCell className="font-medium text-foreground">
                          {formatCurrency(member.totalRevenue)}
                        </TableCell>
                        <TableCell className="text-sm text-ink-2">{member.projectsCount}</TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "zf-badge capitalize",
                              member.status === "active" && "tone-green",
                              member.status === "pending" && "tone-amber"
                            )}
                          >
                            {member.status}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {group.memberCount > 5 && (
                  <div className="p-2 text-center border-t border-[rgba(15,23,42,0.06)]">
                    <Button variant="link" size="sm" onClick={onManageMembers} disabled={!group.memberDetailsAvailable}>
                      View all {group.memberCount} members
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="zf-footer">
          <div className="zf-footer-info">
            Created by {group.createdBy} · {formatDate(group.createdAt)}
          </div>
          <button
            type="button"
            className="zf-btn zf-btn-secondary"
            onClick={onEmail}
            disabled={!group.memberDetailsAvailable}
            title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}
          >
            <Mail size={15} />
            Email Group
          </button>
          <button
            type="button"
            className="zf-btn zf-btn-secondary"
            onClick={onExportMembers}
            disabled={!group.memberDetailsAvailable}
            title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}
          >
            <Download size={15} />
            Export
          </button>
          {canUpdate ? (
            <button type="button" className="zf-btn zf-btn-primary" onClick={onEdit}>
              <Pencil size={15} />
              Edit Group
            </button>
          ) : null}
        </div>
      </div>
      <FormAside
        variant="team"
        title="Group at a glance"
        caption="Members, revenue and rules in one place"
      />
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={onClose}>
        <DrawerContent className="max-h-[92vh] rounded-t-[24px] border-none bg-card">
          <div className="overflow-y-auto">{content}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog sm:max-w-[900px] p-0 overflow-hidden">
        {content}
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN CLIENT GROUPS PAGE
// ============================================

const ClientGroupsPage = () => {
  const { toast } = useToast();
  const canCreateGroups = useCanPerformAction("groups", "create");
  const canUpdateGroups = useCanPerformAction("groups", "update");
  const canDeleteGroups = useCanPerformAction("groups", "delete");
  const { isMobile, isTablet } = useIsMobile();

  // State
  const [groups, setGroups] = useState<ClientGroup[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"name" | "members" | "revenue" | "created">("name");

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [currentGroup, setCurrentGroup] = useState<ClientGroup | null>(null);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );

  // ── Fetch data from API ───────────────────────────
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      let clientsLoaded = true;
      const [groupsData, clientsData] = await Promise.all([
        getGroups(),
        getClients().catch(() => { clientsLoaded = false; return []; }),
      ]);

      const normClients: Client[] = (clientsData as any[]).map((c: any) => ({
        id: c.id,
        name: c.clientName || c.contactName || c.name || '',
        email: c.primaryEmail || c.email || c.contactEmail || '',
        phone: c.primaryPhone || c.phone || c.contactPhone || '',
        company: c.companyName || c.company || c.clientName || c.name || '',
        avatar: c.clientLogo || c.avatar,
        status: String(c.status || 'active').toLowerCase() as Client['status'],
        totalRevenue: Number(c.totalRevenue || c.revenue || 0),
        projectsCount: Number(c.projectsCount || c.projects?.length || 0),
        lastActivity: new Date(c.updatedAt || c.lastActivity || Date.now()),
        joinedDate: new Date(c.createdAt || c.joinedDate || Date.now()),
        tags: c.tags || [],
      }));

      const normGroups: ClientGroup[] = (groupsData as any[]).map((g: any) => {
        const memberDetailsAvailable = clientsLoaded && Array.isArray(g.members)
          && g.members.every((member: any) => normClients.some((client) => client.id === (member.clientId || member.id)));
        const members = (g.members || []).map((m: any) => {
          const client = normClients.find(c => c.id === (m.clientId || m.id));
          return client || {
            id: m.clientId || m.id,
            name: m.client?.clientName || m.clientName || m.name || '',
            email: m.client?.primaryEmail || m.primaryEmail || m.email || '',
            phone: m.client?.primaryPhone || m.primaryPhone || m.phone || '',
            company: m.client?.companyName || m.companyName || m.company || '',
            status: 'active' as const,
            totalRevenue: 0,
            projectsCount: 0,
            lastActivity: new Date(),
            joinedDate: new Date(),
          };
        });
        const totalRevenue = members.reduce((acc: number, m: Client) => acc + m.totalRevenue, 0);
        return {
          id: g.id,
          name: g.name,
          description: g.description || '',
          color: toGroupHexColor(g.color),
          icon: g.icon || 'users',
          type: g.type || 'custom',
          members,
          memberDetailsAvailable,
          memberCount: g.membersCount ?? g.memberCount ?? members.length,
          totalRevenue,
          avgRevenue: members.length > 0 ? totalRevenue / members.length : 0,
          isDefault: g.isDefault || false,
          isAutomatic: g.isAutomatic || false,
          rules: g.rules || [],
          createdBy: g.createdBy || 'System',
          createdAt: new Date(g.createdAt || Date.now()),
          updatedAt: g.updatedAt ? new Date(g.updatedAt) : undefined,
        };
      });

      setGroups(normGroups);
      setClients(normClients);
      setLoadError(null);
    } catch (err) {
      console.error('Failed to load groups', err);
      setLoadError("Failed to load client groups");
      toast({ title: 'Error', description: 'Failed to load client groups', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: fetchData,
  });

  // Continue from where the code was cut off...

  const filteredGroups = useMemo(() => {
    let result = [...groups];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (g) =>
          g.name.toLowerCase().includes(query) ||
          g.description?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (selectedType !== "all") {
      result = result.filter((g) => g.type === selectedType);
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case "members":
          return b.memberCount - a.memberCount;
        case "revenue":
          return b.totalRevenue - a.totalRevenue;
        case "created":
          return b.createdAt.getTime() - a.createdAt.getTime();
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return result;
  }, [groups, searchQuery, selectedType, sortBy]);

  // Calculate stats
  const stats: GroupStats = useMemo(() => {
    const totalRevenue = groups.reduce((acc, g) => acc + g.totalRevenue, 0);
    const topGroup = groups.reduce((max, g) =>
      g.totalRevenue > max.totalRevenue ? g : max, groups[0]
    );
    const totalMembers = groups.reduce((acc, g) => acc + g.memberCount, 0);

    return {
      totalGroups: groups.length,
      totalClients: clients.length,
      avgGroupSize: groups.length > 0 ? Math.round(totalMembers / groups.length) : 0,
      totalRevenue,
      topGroup: topGroup?.name || "N/A",
      avgRevenue: groups.length > 0 ? Math.round(totalRevenue / groups.length) : 0,
    };
  }, [groups, clients]);

  // Handlers
  const handleCreateGroup = () => {
    setCurrentGroup(null);
    setIsFormOpen(true);
  };

  const handleEditGroup = (group: ClientGroup) => {
    setCurrentGroup(group);
    setIsFormOpen(true);
  };

  const handleViewGroup = (group: ClientGroup) => {
    setCurrentGroup(group);
    setIsDetailsOpen(true);
  };

  const handleManageMembers = (group: ClientGroup) => {
    if (!group.memberDetailsAvailable) {
      toast({ title: "Member Details Unavailable", description: "The group API provides a count but not the member list yet." });
      return;
    }
    setCurrentGroup(group);
    setIsMembersOpen(true);
  };

  const handleDeleteGroup = (group: ClientGroup) => {
    setCurrentGroup(group);
    setIsDeleteAlertOpen(true);
  };

  const downloadFile = (name: string, body: string, mimeType: string) => {
    const url = URL.createObjectURL(new Blob([body], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportGroups = () => {
    const definitions = filteredGroups.map(({ name, description, color }) => ({ name, description, color }));
    downloadFile("client-groups.json", JSON.stringify(definitions, null, 2), "application/json");
    toast({ title: "Groups Exported", description: `${definitions.length} group names, descriptions, and colors downloaded as JSON.` });
  };

  const handleImportGroups = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let imported = 0;
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a JSON file smaller than 1 MB.");
      const parsed: unknown = JSON.parse(await file.text());
      if (!Array.isArray(parsed) || parsed.length > 100) throw new Error("File must contain an array of up to 100 groups.");
      const existing = new Set(groups.map((group) => group.name.trim().toLowerCase()));
      let skipped = 0;
      const candidates: Array<{ name: string; description?: string; color: string }> = [];
      let ignoredPresentationFields = false;
      for (const item of parsed) {
        if (!item || typeof item !== "object") { skipped++; continue; }
        const definition = item as Record<string, unknown>;
        const name = typeof definition.name === "string" ? definition.name.trim() : "";
        if (!name || existing.has(name.toLowerCase())) { skipped++; continue; }
        if (name.length > 100) throw new Error(`Group "${name.slice(0, 30)}" exceeds the 100-character name limit.`);
        const description = typeof definition.description === "string" ? definition.description : undefined;
        if (description && description.length > 500) throw new Error(`Group "${name}" exceeds the 500-character description limit.`);
        ignoredPresentationFields ||= "icon" in definition || "type" in definition;
        candidates.push({ name, description, color: typeof definition.color === "string" && /^#[0-9a-f]{6}$/i.test(definition.color) ? definition.color : DEFAULT_GROUP_COLOR });
        existing.add(name.toLowerCase());
      }
      for (const candidate of candidates) {
        await createGroupApi(candidate);
        imported++;
      }
      await fetchData();
      toast({ title: "Import Completed", description: `${imported} groups imported${skipped ? `, ${skipped} skipped` : ""}.${ignoredPresentationFields ? " Icon and type fields were ignored because the server does not store them." : ""}` });
    } catch (error) {
      await fetchData();
      toast({ title: "Import Failed", description: `${error instanceof Error ? error.message : "Could not import groups."}${imported ? ` ${imported} groups were created before the error.` : ""}`, variant: "destructive" });
    }
  };

  const handleDuplicateGroup = async (group: ClientGroup) => {
    try {
      await createGroupApi({ name: `${group.name} Copy`, description: group.description, color: toGroupHexColor(group.color), icon: group.icon, type: group.type });
      await fetchData();
      toast({ title: "Group Duplicated", description: `Created a copy of ${group.name}.` });
    } catch (error) {
      if (wasPermissionDeniedShown(error)) return;
      toast({ title: "Duplicate Failed", description: "Could not create a copy of this group.", variant: "destructive" });
    }
  };

  const handleEmailGroup = (group: ClientGroup) => {
    if (!group.memberDetailsAvailable) return;
    const recipients = group.members.map((member) => member.email).filter(Boolean);
    if (!recipients.length) { toast({ title: "No Email Recipients", description: "Add members with email addresses to this group first." }); return; }
    window.location.href = `mailto:?bcc=${encodeURIComponent(recipients.join(","))}`;
  };

  const handleExportMembers = (group: ClientGroup) => {
    if (!group.memberDetailsAvailable) return;
    const csvCell = (value: string) => `"${(/^\s*[=+\-@]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
    const rows = [["Name", "Email", "Phone", "Company"], ...group.members.map(({ name, email, phone, company }) => [name, email, phone, company || ""])];
    downloadFile(`${group.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-members.csv`, rows.map((row) => row.map((value) => csvCell(value || "")).join(",")).join("\r\n"), "text/csv;charset=utf-8");
  };

  const handleFormSubmit = async (data: Partial<ClientGroup>) => {
    try {
      if (currentGroup) {
        // Update existing group via API
        await updateGroupApi(currentGroup.id, {
          name: data.name,
          description: data.description,
          color: toGroupHexColor(data.color),
          icon: data.icon,
          type: data.type,
        });
        await fetchData();
        toast({
          title: "Group Updated",
          description: `"${data.name}" has been updated successfully.`,
        });
      } else {
        // Create new group via API
        await createGroupApi({
          name: data.name || "",
          description: data.description,
          color: toGroupHexColor(data.color),
          icon: data.icon,
          type: data.type,
        });
        await fetchData();
        toast({
          title: "Group Created",
          description: `"${data.name}" has been created successfully.`,
        });
      }
    } catch (err) {
      console.error('Group save failed', err);
      if (wasPermissionDeniedShown(err)) return;
      toast({ title: 'Error', description: 'Failed to save group', variant: 'destructive' });
    }
  };

  const handleUpdateMembers = async (members: Client[]): Promise<boolean> => {
    if (!currentGroup || !currentGroup.memberDetailsAvailable) return false;
    const currentIds = new Set(currentGroup.members.map((member) => member.id));
    const nextIds = new Set(members.map((member) => member.id));
    const toAdd = members.filter((member) => !currentIds.has(member.id)).map((member) => member.id);
    const toRemove = currentGroup.members.filter((member) => !nextIds.has(member.id)).map((member) => member.id);
    try {
      if (toAdd.length) await addGroupMembers(currentGroup.id, toAdd);
      for (const clientId of toRemove) await removeGroupMember(currentGroup.id, clientId);
      await fetchData();
      toast({ title: "Members Updated", description: `${members.length} members in "${currentGroup.name}".` });
      return true;
    } catch (error) {
      await fetchData();
      setIsMembersOpen(false);
      setCurrentGroup(null);
      if (wasPermissionDeniedShown(error)) return false;
      toast({ title: "Update Failed", description: "Could not save all group membership changes. Please reopen the group, review its members, and try again.", variant: "destructive" });
      return false;
    }
  };

  const confirmDeleteGroup = async () => {
    if (!currentGroup) return;

    try {
      await deleteGroupApi(currentGroup.id);
      setGroups((prev) => prev.filter((g) => g.id !== currentGroup.id));
      setIsDeleteAlertOpen(false);
      setCurrentGroup(null);
      toast({
        title: "Group Deleted",
        description: `"${currentGroup.name}" has been deleted.`,
        variant: "destructive",
      });
    } catch (err) {
      console.error('Delete failed', err);
      setIsDeleteAlertOpen(false);
      if (wasPermissionDeniedShown(err)) return;
      toast({ title: 'Error', description: getApiErrorMessage(err, 'Failed to delete group'), variant: 'destructive' });
    }
  };

  // ============================================
  // RENDER
  // ============================================

  const hasActiveFilters =
    Boolean(searchQuery) || selectedType !== "all" || sortBy !== "name";

  const clearFilters = () => {
    setSearchQuery("");
    setSelectedType("all");
    setSortBy("name");
  };

  const revenueKnown = groups.length > 0 && groups.every((g) => g.memberDetailsAvailable);
  const groupedMembers = groups.reduce((acc, g) => acc + g.memberCount, 0);
  const typeCounts = groupTypes.map((type) => ({ ...type, count: groups.filter((g) => g.type === type.id).length }));

  const actionsFor = (group: ClientGroup): GroupActionProps => ({
    group,
    onClick: () => handleViewGroup(group),
    onEdit: () => handleEditGroup(group),
    onDelete: () => handleDeleteGroup(group),
    onManageMembers: () => handleManageMembers(group),
    onDuplicate: () => void handleDuplicateGroup(group),
    onEmail: () => handleEmailGroup(group),
    onExportMembers: () => handleExportMembers(group),
    canCreate: canCreateGroups,
    canUpdate: canUpdateGroups,
    canDelete: canDeleteGroups,
  });

  const sortOptions = [
    { value: "name", label: "Name" },
    { value: "members", label: "Members" },
    { value: "revenue", label: "Revenue" },
    { value: "created", label: "Date Created" },
  ];

  let body: React.ReactNode;
  if (loading) {
    body = <ListCardSkeleton rows={isMobile ? 4 : 6} />;
  } else if (loadError) {
    body = (
      <div className="empty plg-empty" role="alert">
        <span className="empty-ic plg-empty-ic red">
          <AlertCircle size={28} />
        </span>
        <strong>Couldn&apos;t load client groups</strong>
        <p>{loadError}</p>
        <button type="button" className="btn sm accent" onClick={fetchData}>
          <RefreshCw size={15} />
          Retry
        </button>
      </div>
    );
  } else if (filteredGroups.length === 0) {
    body = (
      <div className="empty plg-empty">
        <span className="empty-ic plg-empty-ic">
          <Folder size={24} />
        </span>
        <strong>{hasActiveFilters ? "No matching groups" : "No groups found"}</strong>
        <p>
          {hasActiveFilters
            ? "Try adjusting your search or filters to find a group."
            : "Create your first group to organize homeowners, property managers and commercial accounts."}
        </p>
        <span className="plg-empty-acts">
          {hasActiveFilters ? (
            <button type="button" className="btn sm soft" onClick={clearFilters}>
              Clear Filters
            </button>
          ) : null}
          {canCreateGroups ? (
            <button type="button" className="btn sm accent" onClick={handleCreateGroup}>
              <Plus size={15} />
              Create Group
            </button>
          ) : null}
        </span>
      </div>
    );
  } else if (isMobile || viewMode === "grid") {
    body = (
      <div className="co-grid plg-grid" key={`grid-${selectedType}-${sortBy}`}>
        {filteredGroups.map((group, index) =>
          isMobile ? (
            <MobileGroupCard key={group.id} index={index} {...actionsFor(group)} />
          ) : (
            <GroupCard key={group.id} index={index} {...actionsFor(group)} />
          ),
        )}
      </div>
    );
  } else {
    body = (
      <div className="table-wrap rv" style={{ "--i": 2 } as React.CSSProperties}>
        <table className="table ct-table plg-table">
          <thead>
            <tr>
              <th>Group</th>
              <th>Type</th>
              <th>Members</th>
              <th className="num">Total Revenue</th>
              <th className="num hide-md">Avg Revenue</th>
              <th className="hide-md">Created</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody key={`${selectedType}-${sortBy}`}>
            {filteredGroups.map((group, index) => (
              <GroupTableRow key={group.id} index={index} {...actionsFor(group)} />
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <TplPage root="lp-page plg-page" testId="client-groups-page" {...handlers}>
      {isMobile ? (
        <PullToRefreshIndicator
          pullDistance={pullDistance}
          isRefreshing={isRefreshing}
        />
      ) : null}
      <input ref={importInputRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void handleImportGroups(event)} />

      <PageHead
        title="Client Groups"
        eyebrow="Clients"
        sub={`Group homeowners, property managers and commercial accounts for campaigns, pricing and reporting. You have ${stats.totalGroups} ${stats.totalGroups === 1 ? "group" : "groups"}.`}
      >
        <button type="button" className="btn outline" onClick={handleExportGroups}>
          <TplIcon name="download" size={17} /> Export
        </button>
        {canCreateGroups ? (
          <button type="button" className="btn outline" onClick={() => importInputRef.current?.click()}>
            <TplIcon name="upload" size={17} /> Import
          </button>
        ) : null}
        {!isMobile && canCreateGroups ? (
          <button type="button" className="btn accent" onClick={handleCreateGroup}>
            <TplIcon name="plus" size={17} stroke={2.4} /> Create Group
          </button>
        ) : null}
      </PageHead>

      {isOffline ? <TplNotice>You&apos;re offline. Showing the most recently loaded client groups.</TplNotice> : null}

      <KpiRow
        className="plg-kpis"
        cards={[
          { id: "groups", label: "Total Groups", icon: "layers", value: stats.totalGroups, note: `${typeCounts.filter((t) => t.count).length} group types in use`, color: "var(--accent)", bars: typeCounts.map((t) => t.count) },
          { id: "clients", label: "Total Clients", icon: "users", value: stats.totalClients, note: `${formatNumber(groupedMembers)} memberships across groups`, color: "var(--green)" },
          { id: "size", label: "Avg Group Size", icon: "target", value: stats.avgGroupSize, note: "Clients per group", color: "var(--teal)", ring: stats.totalClients ? Math.min(1, stats.avgGroupSize / stats.totalClients) : 0, ringLabel: stats.totalClients ? `${Math.round(Math.min(1, stats.avgGroupSize / stats.totalClients) * 100)}%` : "—" },
          { id: "revenue", label: "Total Revenue", icon: "dollar", value: stats.totalRevenue, fmt: (n) => formatCurrency(n), display: revenueKnown ? undefined : "—", note: revenueKnown ? `Top group: ${stats.topGroup} · avg ${formatCurrency(stats.avgRevenue)}` : "Needs member details from the group API", color: "var(--amber)" },
        ]}
      />

      <Card className="ct-table-card plg-main" d={300}>
        <div className="toolbar rv" style={{ "--i": 0 } as React.CSSProperties}>
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search groups..." />
          <span className="grow" />
          {isMobile ? (
            <>
              <button type="button" className="icon-btn" onClick={fetchData} aria-label="Refresh groups" data-tip="Refresh">
                <TplIcon name="refresh" size={17} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setIsFilterDrawerOpen(true)} aria-label="Open filters" data-tip="Filters">
                <TplIcon name="filter" size={17} />
              </button>
            </>
          ) : (
            <>
              <TSelect
                value={selectedType}
                onChange={setSelectedType}
                label="Filter by type"
                icon="filter"
                options={[{ value: "all", label: "All Types" }, ...groupTypes.map((type) => ({ value: type.id, label: type.name }))]}
              />
              <TSelect value={sortBy} onChange={(value: string) => setSortBy(value as typeof sortBy)} icon="sort" label="Sort by" align="end" options={sortOptions} />
              <Segmented
                size="sm"
                iconOnly
                label="Group layout"
                value={viewMode}
                onChange={setViewMode}
                items={[
                  { value: "grid", label: "Cards", icon: "grid" },
                  { value: "list", label: "Table", icon: "list" },
                ]}
              />
              <button type="button" className="icon-btn" onClick={fetchData} disabled={loading} aria-label="Refresh groups" data-tip="Refresh">
                <TplIcon name="refresh" size={17} />
              </button>
            </>
          )}
        </div>

        <div className="ct-status rv" style={{ "--i": 1 } as React.CSSProperties}>
          <Segmented
            size="sm"
            label="Group type"
            value={selectedType}
            onChange={setSelectedType}
            items={[{ value: "all", label: "All", count: groups.length }, ...typeCounts.map((type) => ({ value: type.id, label: type.name, count: type.count }))]}
          />
          {hasActiveFilters ? (
            <button type="button" className="btn sm ghost plg-clear" onClick={clearFilters}>
              <TplIcon name="close" size={14} /> Clear
            </button>
          ) : null}
        </div>

        {body}

        {!loading && !loadError && filteredGroups.length > 0 ? (
          <div className="pager">
            <span>
              Showing <b>{filteredGroups.length}</b> of <b>{groups.length}</b> groups
            </span>
          </div>
        ) : null}
      </Card>

      {isMobile && canCreateGroups && (
        <button
          type="button"
          onClick={handleCreateGroup}
          className="mobile-create-fab btn accent plg-fab"
          aria-label="Create group"
        >
          <TplIcon name="plus" size={22} stroke={2.4} />
        </button>
      )}

      <Drawer open={isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
        <DrawerContent className="rounded-t-[24px] border-none bg-card">
          <DrawerHeader>
            <DrawerTitle>Filter Client Groups</DrawerTitle>
            <DrawerDescription>
              Narrow down groups by type, sort order and layout.
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-5 px-4 pb-4">
            <div className="space-y-2">
              <Label htmlFor="mobile-group-type">Group Type</Label>
              <Select value={selectedType} onValueChange={setSelectedType}>
                <SelectTrigger id="mobile-group-type" className="h-11 rounded-md">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all">All Types</SelectItem>
                  {groupTypes.map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mobile-group-sort">Sort By</Label>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as typeof sortBy)}>
                <SelectTrigger id="mobile-group-sort" className="h-11 rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {sortOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DrawerFooter className="flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={clearFilters}
            >
              Clear
            </Button>
            <Button
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary"
              onClick={() => setIsFilterDrawerOpen(false)}
            >
              Apply
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Dialogs */}
      <GroupFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        group={currentGroup}
        onSubmit={handleFormSubmit}
      />

      <GroupDetailsDialog
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        group={currentGroup}
        onEdit={() => {
          setIsDetailsOpen(false);
          setIsFormOpen(true);
        }}
        onManageMembers={() => {
          setIsDetailsOpen(false);
          if (currentGroup) handleManageMembers(currentGroup);
        }}
        onEmail={() => { if (currentGroup) handleEmailGroup(currentGroup); }}
        onExportMembers={() => { if (currentGroup) handleExportMembers(currentGroup); }}
        canUpdate={canUpdateGroups}
      />

      <ManageMembersDialog
        isOpen={isMembersOpen}
        onClose={() => setIsMembersOpen(false)}
        group={currentGroup}
        allClients={clients}
        onUpdateMembers={handleUpdateMembers}
      />

      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Group</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{currentGroup?.name}"? This action cannot
              be undone. The clients in this group will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteGroup}
              className="bg-red-600 hover:bg-red-700 rounded-md"
            >
              Delete Group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TplPage>
  );
};

export default ClientGroupsPage;
