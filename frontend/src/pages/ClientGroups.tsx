
// src/pages/ClientGroups.tsx

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "./client-groups-reference.css";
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
  { id: "blue", color: "hsl(var(--info-ink))", name: "Blue" },
  { id: "purple", color: "hsl(var(--primary))", name: "Purple" },
  { id: "green", color: "hsl(var(--success-ink))", name: "Green" },
  { id: "yellow", color: "hsl(var(--warning-ink))", name: "Yellow" },
  { id: "red", color: "hsl(var(--destructive-ink))", name: "Red" },
  { id: "pink", color: "hsl(var(--pink))", name: "Pink" },
  { id: "teal", color: "hsl(var(--primary))", name: "Teal" },
  { id: "orange", color: "hsl(var(--warning-ink))", name: "Orange" },
  { id: "indigo", color: "hsl(var(--primary))", name: "Indigo" },
  { id: "gray", color: "hsl(var(--muted-foreground))", name: "Gray" },
];

const groupTypes = [
  { id: "segment", name: "Segment", description: "Group by behavior or characteristics" },
  { id: "tier", name: "Tier", description: "Group by value or subscription level" },
  { id: "industry", name: "Industry", description: "Group by business sector" },
  { id: "region", name: "Region", description: "Group by geographic location" },
  { id: "custom", name: "Custom", description: "Custom grouping criteria" },
];

// Sample clients data
const sampleClients: Client[] = [
  {
    id: "client_1",
    name: "Sarah Johnson",
    email: "sarah@techcorp.com",
    phone: "+1 (416) 555-0123",
    company: "TechCorp Solutions",
    avatar: "https://randomuser.me/api/portraits/women/1.jpg",
    status: "active",
    totalRevenue: 125000,
    projectsCount: 8,
    lastActivity: new Date("2024-01-20"),
    joinedDate: new Date("2023-03-15"),
    tags: ["enterprise", "priority"],
  },
  {
    id: "client_2",
    name: "Michael Chen",
    email: "m.chen@innovatelab.io",
    phone: "+1 (604) 555-0456",
    company: "InnovateLab",
    avatar: "https://randomuser.me/api/portraits/men/2.jpg",
    status: "active",
    totalRevenue: 98500,
    projectsCount: 5,
    lastActivity: new Date("2024-01-19"),
    joinedDate: new Date("2023-05-20"),
    tags: ["startup", "tech"],
  },
  {
    id: "client_3",
    name: "Emma Williams",
    email: "emma@retailplus.ca",
    phone: "+1 (905) 555-0789",
    company: "RetailPlus Canada",
    avatar: "https://randomuser.me/api/portraits/women/3.jpg",
    status: "active",
    totalRevenue: 67000,
    projectsCount: 4,
    lastActivity: new Date("2024-01-18"),
    joinedDate: new Date("2023-07-10"),
    tags: ["retail"],
  },
  {
    id: "client_4",
    name: "David Brown",
    email: "david@globalfinance.com",
    phone: "+1 (514) 555-0321",
    company: "Global Finance Inc.",
    avatar: "https://randomuser.me/api/portraits/men/4.jpg",
    status: "active",
    totalRevenue: 245000,
    projectsCount: 12,
    lastActivity: new Date("2024-01-20"),
    joinedDate: new Date("2022-11-05"),
    tags: ["enterprise", "finance"],
  },
  {
    id: "client_5",
    name: "Lisa Anderson",
    email: "lisa@startupventure.io",
    phone: "+1 (403) 555-0654",
    company: "Startup Venture",
    avatar: "https://randomuser.me/api/portraits/women/5.jpg",
    status: "pending",
    totalRevenue: 15000,
    projectsCount: 2,
    lastActivity: new Date("2024-01-15"),
    joinedDate: new Date("2024-01-01"),
    tags: ["startup"],
  },
  {
    id: "client_6",
    name: "James Taylor",
    email: "j.taylor@meditech.ca",
    phone: "+1 (613) 555-0987",
    company: "MediTech Solutions",
    avatar: "https://randomuser.me/api/portraits/men/6.jpg",
    status: "active",
    totalRevenue: 156000,
    projectsCount: 9,
    lastActivity: new Date("2024-01-17"),
    joinedDate: new Date("2023-02-28"),
    tags: ["healthcare", "enterprise"],
  },
  {
    id: "client_7",
    name: "Amanda Martinez",
    email: "amanda@edulearn.org",
    phone: "+1 (204) 555-0147",
    company: "EduLearn Institute",
    avatar: "https://randomuser.me/api/portraits/women/7.jpg",
    status: "active",
    totalRevenue: 45000,
    projectsCount: 3,
    lastActivity: new Date("2024-01-19"),
    joinedDate: new Date("2023-09-15"),
    tags: ["education", "non-profit"],
  },
  {
    id: "client_8",
    name: "Robert Garcia",
    email: "rgarcia@constructco.ca",
    phone: "+1 (780) 555-0258",
    company: "ConstructCo Ltd.",
    avatar: "https://randomuser.me/api/portraits/men/8.jpg",
    status: "inactive",
    totalRevenue: 32000,
    projectsCount: 2,
    lastActivity: new Date("2023-12-10"),
    joinedDate: new Date("2023-06-20"),
    tags: ["construction"],
  },
  {
    id: "client_9",
    name: "Jennifer Lee",
    email: "jennifer@designstudio.com",
    phone: "+1 (647) 555-0369",
    company: "Creative Design Studio",
    avatar: "https://randomuser.me/api/portraits/women/9.jpg",
    status: "active",
    totalRevenue: 78000,
    projectsCount: 6,
    lastActivity: new Date("2024-01-18"),
    joinedDate: new Date("2023-04-12"),
    tags: ["creative", "design"],
  },
  {
    id: "client_10",
    name: "William Thompson",
    email: "w.thompson@lawfirm.ca",
    phone: "+1 (416) 555-0741",
    company: "Thompson & Associates",
    avatar: "https://randomuser.me/api/portraits/men/10.jpg",
    status: "active",
    totalRevenue: 189000,
    projectsCount: 7,
    lastActivity: new Date("2024-01-16"),
    joinedDate: new Date("2022-08-30"),
    tags: ["legal", "enterprise"],
  },
];

// Sample groups data
const initialGroups: ClientGroup[] = [
  {
    id: "group_1",
    name: "Enterprise Clients",
    description: "High-value enterprise customers with annual contracts over $100k",
    color: "hsl(var(--primary))",
    icon: "crown",
    type: "tier",
    members: sampleClients.filter((c) => c.tags?.includes("enterprise")),
    memberCount: 4,
    totalRevenue: 715000,
    avgRevenue: 178750,
    isDefault: false,
    isAutomatic: true,
    rules: [
      { id: "r1", field: "totalRevenue", operator: "greaterThan", value: "100000" },
    ],
    createdBy: "John Smith",
    createdAt: new Date("2023-06-01"),
  },
  {
    id: "group_2",
    name: "Startup Partners",
    description: "Early-stage startups and emerging businesses",
    color: "hsl(var(--success-ink))",
    icon: "zap",
    type: "segment",
    members: sampleClients.filter((c) => c.tags?.includes("startup")),
    memberCount: 2,
    totalRevenue: 113500,
    avgRevenue: 56750,
    isDefault: false,
    isAutomatic: false,
    createdBy: "Emily Davis",
    createdAt: new Date("2023-08-15"),
  },
  {
    id: "group_3",
    name: "Healthcare Sector",
    description: "Clients in healthcare and medical technology industries",
    color: "hsl(var(--info-ink))",
    icon: "heart",
    type: "industry",
    members: sampleClients.filter((c) => c.tags?.includes("healthcare")),
    memberCount: 1,
    totalRevenue: 156000,
    avgRevenue: 156000,
    isDefault: false,
    isAutomatic: true,
    rules: [
      { id: "r2", field: "industry", operator: "equals", value: "healthcare" },
    ],
    createdBy: "Sarah Johnson",
    createdAt: new Date("2023-09-20"),
  },
  {
    id: "group_4",
    name: "VIP Clients",
    description: "Top-tier clients requiring premium support and services",
    color: "hsl(var(--warning-ink))",
    icon: "gem",
    type: "tier",
    members: sampleClients.filter((c) => c.totalRevenue > 150000),
    memberCount: 3,
    totalRevenue: 590000,
    avgRevenue: 196667,
    isDefault: false,
    isAutomatic: true,
    rules: [
      { id: "r3", field: "totalRevenue", operator: "greaterThan", value: "150000" },
    ],
    createdBy: "John Smith",
    createdAt: new Date("2023-05-10"),
  },
  {
    id: "group_5",
    name: "Creative & Design",
    description: "Clients in creative industries including design and media",
    color: "hsl(var(--pink))",
    icon: "star",
    type: "industry",
    members: sampleClients.filter((c) => c.tags?.includes("creative") || c.tags?.includes("design")),
    memberCount: 1,
    totalRevenue: 78000,
    avgRevenue: 78000,
    isDefault: false,
    isAutomatic: false,
    createdBy: "Mike Wilson",
    createdAt: new Date("2023-10-05"),
  },
  {
    id: "group_6",
    name: "New Clients (2024)",
    description: "Clients who joined in 2024",
    color: "hsl(var(--primary))",
    icon: "users",
    type: "segment",
    members: sampleClients.filter((c) => c.joinedDate >= new Date("2024-01-01")),
    memberCount: 1,
    totalRevenue: 15000,
    avgRevenue: 15000,
    isDefault: false,
    isAutomatic: true,
    rules: [
      { id: "r4", field: "joinedDate", operator: "after", value: "2024-01-01" },
    ],
    createdBy: "System",
    createdAt: new Date("2024-01-01"),
  },
  {
    id: "group_7",
    name: "All Clients",
    description: "Default group containing all clients",
    color: "hsl(var(--muted-foreground))",
    icon: "folder",
    type: "custom",
    members: sampleClients,
    memberCount: 10,
    totalRevenue: sampleClients.reduce((acc, c) => acc + c.totalRevenue, 0),
    avgRevenue: sampleClients.reduce((acc, c) => acc + c.totalRevenue, 0) / 10,
    isDefault: true,
    isAutomatic: true,
    createdBy: "System",
    createdAt: new Date("2022-01-01"),
  },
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
// STAT CARD COMPONENT
// ============================================

const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  growth,
  growthTitle,
  delay = 0,
}: {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: LucideIcon;
  color: "teal" | "gold" | "navy" | "purple" | "green" | "red";
  growth?: number | null;
  growthTitle?: string;
  delay?: number;
}) => {
  const colorClasses = {
    teal: { bg: "bg-primary", light: "bg-info-soft", text: "text-primary" },
    gold: { bg: "bg-warning", light: "bg-warning-soft", text: "text-warning-ink" },
    navy: { bg: "bg-soft", light: "bg-soft", text: "text-foreground" },
    purple: { bg: "bg-purple-500", light: "bg-primary-soft", text: "text-primary" },
    green: { bg: "bg-emerald-500", light: "bg-success-soft", text: "text-success-ink" },
    red: { bg: "bg-red-500", light: "bg-destructive-soft", text: "text-destructive-ink" },
  };

  const colors = colorClasses[color] || colorClasses.purple;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ y: -4 }}
      className="client-directory-stat client-groups-stat-card relative min-w-0 flex-1 bg-card rounded-2xl p-4 sm:p-5 border border-border hover:border-primary/20 hover:shadow-lg transition-all overflow-hidden group"
    >
      <div className="relative flex items-center gap-2.5">
        <div className={cn("grid h-9 w-9 flex-none place-items-center rounded-xl", colors.light)}>
          <Icon size={18} className={colors.text} />
        </div>
        <p className="text-[13px] font-semibold text-ink-2 truncate">{title}</p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-1">
        <p className="min-w-0 truncate text-xl sm:text-2xl font-bold text-foreground">{value}</p>
        {growth != null ? (
          <span
            className={cn("shrink-0 text-[11px] font-semibold", growth < 0 ? "text-destructive-ink" : "text-success-ink")}
            title={growthTitle || "Change from previous period"}
          >
            {growth < 0 ? "↓" : "↑"} {Math.abs(growth)}%
          </span>
        ) : null}
      </div>

      {subtitle && <p className="mt-1 text-[11px] text-muted-foreground truncate">{subtitle}</p>}

      <svg className="mt-2.5 h-8 w-full" viewBox="0 0 220 32" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 25 C32 10, 55 26, 83 17 S130 5, 154 17 S194 25, 220 7" fill="none" stroke="currentColor" strokeWidth="1.6" className={colors.text} opacity=".75" />
        <path d="M0 25 C32 10, 55 26, 83 17 S130 5, 154 17 S194 25, 220 7 L220 32 L0 32 Z" fill="currentColor" className={colors.text} opacity=".06" />
      </svg>
    </motion.div>
  );
};

// ============================================
// GROUP CARD COMPONENT
// ============================================

const GroupCard = React.forwardRef<HTMLDivElement, {
  group: ClientGroup;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onManageMembers: () => void;
  onDuplicate: () => void;
  onEmail: () => void;
  onExportMembers: () => void;
  delay?: number;
}>(({
  group,
  onClick,
  onEdit,
  onDelete,
  onManageMembers,
  onDuplicate,
  onEmail,
  onExportMembers,
  delay = 0,
}, ref) => {
  const IconComponent = groupIcons[group.icon] || Users;
  const typeInfo = getTypeInfo(group.type);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ y: -4 }}
      className="client-groups-card relative bg-card rounded-md border border-[rgba(15,23,42,0.06)] overflow-hidden hover:border-primary/30 hover:shadow-lg transition-all group cursor-pointer"
      onClick={onClick}
    >
      {/* Color Header */}
      <div
        className="client-groups-card-banner"
        style={{ background: `linear-gradient(125deg, ${group.color}ae, ${group.color})` }}
      />

      {/* Actions */}
      <div
        className="absolute top-5 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={(e) => e.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-md bg-white/80 backdrop-blur-sm hover:bg-card"
            >
              <MoreHorizontal size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-md">
            <DropdownMenuItem onClick={onClick} className="rounded-md">
              <Eye size={14} className="mr-2" /> View Details
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onManageMembers} disabled={!group.memberDetailsAvailable} className="rounded-md" title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
              <Users size={14} className="mr-2" /> Manage Members
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit} className="rounded-md">
              <Pencil size={14} className="mr-2" /> Edit Group
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDuplicate} className="rounded-md">
              <Copy size={14} className="mr-2" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onEmail} disabled={!group.memberDetailsAvailable} className="rounded-md" title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
              <Mail size={14} className="mr-2" /> Email Group
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExportMembers} disabled={!group.memberDetailsAvailable} className="rounded-md" title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
              <Download size={14} className="mr-2" /> Export Members
            </DropdownMenuItem>
            {!group.isDefault && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={onDelete}
                  className="rounded-md text-red-600 focus:text-red-600"
                >
                  <Trash2 size={14} className="mr-2" /> Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="p-5">
        {/* Header */}
        <div className="flex items-start gap-4 mb-4">
          <div
            className="w-14 h-14 rounded-md flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: `${group.color}15` }}
          >
            <IconComponent size={28} style={{ color: group.color }} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                {group.name}
              </h3>
              {group.isDefault && (
                <span className="px-2 py-0.5 bg-white/5 text-muted-foreground text-xs font-medium rounded">
                  Default
                </span>
              )}
              {group.isAutomatic && (
                <Zap size={14} className="text-yellow-500" aria-label="Auto-updated"><title>Auto-updated</title></Zap>
              )}
            </div>
            <p className="text-sm text-muted-foreground line-clamp-2">{group.description}</p>
          </div>
        </div>

        {/* Type Badge */}
        <div className="mb-4">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium capitalize"
            style={{ backgroundColor: `${group.color}10`, color: group.color }}
          >
            <Tag size={12} />
            {typeInfo.name}
          </span>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          <div className="text-center p-3 bg-soft rounded-md">
            <p className="text-lg font-bold text-foreground">{group.memberCount}</p>
            <p className="text-xs text-muted-foreground">Members</p>
          </div>
          <div className="text-center p-3 bg-soft rounded-md">
            <p className="text-lg font-bold text-primary">{group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}</p>
            <p className="text-xs text-muted-foreground">Total Revenue</p>
          </div>
          <div className="text-center p-3 bg-soft rounded-md">
            <p className="text-lg font-bold text-warning-ink">{group.memberDetailsAvailable ? formatCurrency(group.avgRevenue) : "—"}</p>
            <p className="text-xs text-muted-foreground">Avg Revenue</p>
          </div>
        </div>

        {/* Members Preview */}
        <div className="flex items-center justify-between pt-4 border-t border-[rgba(15,23,42,0.06)]">
          <div className="flex -space-x-2">
            {group.members.slice(0, 5).map((member) => (
              <Avatar key={member.id} className="h-8 w-8 border-2 border-white">
                <AvatarImage src={member.avatar} />
                <AvatarFallback className="text-xs bg-slate-200">
                  {getInitials(member.name)}
                </AvatarFallback>
              </Avatar>
            ))}
            {group.memberCount > 5 && (
              <div className="h-8 w-8 rounded-full bg-white/5 border-2 border-white flex items-center justify-center text-xs font-medium text-ink-2">
                +{group.memberCount - 5}
              </div>
            )}
          </div>
          <span className="text-xs text-ink-2">
            Updated {getRelativeTime(group.updatedAt || group.createdAt)}
          </span>
        </div>
      </div>
    </motion.div>
  );
});
GroupCard.displayName = "GroupCard";

const MobileGroupCard = ({
  group,
  onView,
  onDelete,
  layout = "grid",
}: {
  group: ClientGroup;
  onView: () => void;
  onDelete: () => void;
  layout?: "grid" | "list";
}) => {
  const IconComponent = groupIcons[group.icon] || Users;
  const typeInfo = getTypeInfo(group.type);

  if (layout === "list") {
    return (
      <SwipeActionCard onView={onView} onDelete={onDelete}>
        <div
          className="client-groups-mobile-card rounded-2xl border border-[rgba(15,23,42,0.06)] bg-card p-3.5"
          onClick={onView}
          style={{ ["--card-accent" as any]: group.color }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 flex-none items-center justify-center rounded-xl"
              style={{ backgroundColor: `${group.color}15` }}
            >
              <IconComponent size={20} style={{ color: group.color }} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-foreground">{group.name}</p>
                <span
                  className="flex-none rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: `${group.color}10`, color: group.color }}
                >
                  {typeInfo.name}
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground mt-0.5">{group.description || typeInfo.name}</p>
              <div className="mt-2 flex items-center gap-4 text-xs text-foreground">
                <span>
                  <strong className="font-semibold">{group.memberCount}</strong> <span className="text-muted-foreground text-[11px]">members</span>
                </span>
                <span>
                  <strong className="font-semibold">{group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}</strong> <span className="text-muted-foreground text-[11px]">revenue</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </SwipeActionCard>
    );
  }

  return (
    <SwipeActionCard onView={onView} onDelete={onDelete}>
      <div
        className="client-groups-mobile-card relative flex flex-col justify-between rounded-xl border border-[rgba(15,23,42,0.06)] bg-card p-3 h-full transition-all hover:shadow-md"
        onClick={onView}
        style={{ ["--card-accent" as any]: group.color }}
      >
        <div>
          {/* Top Row: Icon + Type Badge */}
          <div className="flex items-center justify-between gap-1 mb-2">
            <div
              className="flex h-8 w-8 flex-none items-center justify-center rounded-lg"
              style={{ backgroundColor: `${group.color}15` }}
            >
              <IconComponent size={16} style={{ color: group.color }} />
            </div>
            <span
              className="truncate rounded-full px-2 py-0.5 text-[10px] font-semibold max-w-[85px]"
              style={{ backgroundColor: `${group.color}12`, color: group.color }}
            >
              {typeInfo.name}
            </span>
          </div>

          {/* Group Name & Description */}
          <p className="truncate text-[13px] font-semibold text-foreground leading-tight" title={group.name}>
            {group.name}
          </p>
          <p className="truncate text-[11px] text-muted-foreground mt-0.5 leading-tight">
            {group.description || typeInfo.name}
          </p>
        </div>

        {/* Metrics: Members & Revenue (2 in a row inside card) */}
        <div className="mt-2.5 pt-2 border-t border-[rgba(15,23,42,0.06)] grid grid-cols-2 gap-1.5 text-center">
          <div className="rounded-md bg-soft py-1 px-1">
            <p className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium">Members</p>
            <p className="text-xs font-semibold text-foreground leading-tight mt-0.5">{group.memberCount}</p>
          </div>
          <div className="rounded-md bg-soft py-1 px-1">
            <p className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium">Revenue</p>
            <p className="text-xs font-semibold text-foreground leading-tight mt-0.5 truncate">
              {group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}
            </p>
          </div>
        </div>
      </div>
    </SwipeActionCard>
  );
};

// ============================================
// GROUP TABLE ROW COMPONENT
// ============================================

const GroupTableRow = ({
  group,
  onClick,
  onEdit,
  onDelete,
  onManageMembers,
  onDuplicate,
  onEmail,
  onExportMembers,
}: {
  group: ClientGroup;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onManageMembers: () => void;
  onDuplicate: () => void;
  onEmail: () => void;
  onExportMembers: () => void;
}) => {
  const IconComponent = groupIcons[group.icon] || Users;
  const typeInfo = getTypeInfo(group.type);
  const { isTablet } = useIsMobile();

  return (
    <TableRow className="group hover:bg-soft cursor-pointer" onClick={onClick}>
      <TableCell>
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-md flex items-center justify-center"
            style={{ backgroundColor: `${group.color}15` }}
          >
            <IconComponent size={20} style={{ color: group.color }} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-medium text-foreground group-hover:text-primary transition-colors">
                {group.name}
              </p>
              {group.isDefault && (
                <span className="px-1.5 py-0.5 bg-white/5 text-muted-foreground text-[10px] font-medium rounded">
                  Default
                </span>
              )}
              {group.isAutomatic && (
                <Zap size={12} className="text-yellow-500" />
              )}
            </div>
            <p className="text-sm text-muted-foreground truncate max-w-[250px]">
              {group.description}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <span
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium capitalize"
          style={{ backgroundColor: `${group.color}10`, color: group.color }}
        >
          {typeInfo.name}
        </span>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <div className="flex -space-x-1">
            {group.members.slice(0, 3).map((member) => (
              <Avatar key={member.id} className="h-6 w-6 border border-white">
                <AvatarImage src={member.avatar} />
                <AvatarFallback className="text-[10px] bg-slate-200">
                  {getInitials(member.name)}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
          <span className="text-sm font-medium text-foreground">{group.memberCount}</span>
        </div>
      </TableCell>
      <TableCell>
        <span className="font-semibold text-foreground">
          {group.memberDetailsAvailable ? formatCurrency(group.totalRevenue) : "—"}
        </span>
      </TableCell>
      {!isTablet && (
        <TableCell>
          <span className="text-sm text-ink-2">
            {group.memberDetailsAvailable ? formatCurrency(group.avgRevenue) : "—"}
          </span>
        </TableCell>
      )}
      {!isTablet && (
        <TableCell>
          <span className="text-sm text-muted-foreground">
            {formatDate(group.createdAt)}
          </span>
        </TableCell>
      )}
      <TableCell>
        <div
          className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md" onClick={onClick}>
                  <Eye size={16} className="text-ink-2" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>View Details</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md" onClick={onManageMembers} disabled={!group.memberDetailsAvailable} title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
                  <Users size={16} className="text-ink-2" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Manage Members</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md" onClick={onEdit}>
                  <Pencil size={16} className="text-ink-2" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md">
                <MoreVertical size={16} className="text-ink-2" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onEmail} disabled={!group.memberDetailsAvailable} className="rounded-md" title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
                <Mail size={14} className="mr-2" /> Email Group
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportMembers} disabled={!group.memberDetailsAvailable} className="rounded-md" title={!group.memberDetailsAvailable ? "Member details are unavailable from the group API" : undefined}>
                <Download size={14} className="mr-2" /> Export Members
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate} className="rounded-md">
                <Copy size={14} className="mr-2" /> Duplicate
              </DropdownMenuItem>
              {!group.isDefault && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onDelete} className="rounded-md text-red-600">
                    <Trash2 size={14} className="mr-2" /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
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
    color: "hsl(var(--info-ink))",
    icon: "users",
    type: "custom" as ClientGroup["type"],
    isAutomatic: false,
  });

  useEffect(() => {
    if (group) {
      setFormData({
        name: group.name,
        description: group.description || "",
        color: group.color,
        icon: group.icon,
        type: group.type,
        isAutomatic: group.isAutomatic,
      });
    } else {
      setFormData({
        name: "",
        description: "",
        color: "hsl(var(--info-ink))",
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
                <Checkbox
                  checked={isSelected}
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
                    {client.projectsCount} projects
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
            className="bg-primary hover:bg-primary text-white rounded-md"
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
}: {
  isOpen: boolean;
  onClose: () => void;
  group: ClientGroup | null;
  onEdit: () => void;
  onManageMembers: () => void;
  onEmail: () => void;
  onExportMembers: () => void;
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
                <button
                  type="button"
                  onClick={onManageMembers}
                  disabled={!group.memberDetailsAvailable}
                  className="zf-btn zf-btn-secondary zf-btn-sm"
                >
                  <UserPlus size={13} />
                  Manage
                </button>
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
          <button type="button" className="zf-btn zf-btn-primary" onClick={onEdit}>
            <Pencil size={15} />
            Edit Group
          </button>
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
          color: g.color || '#3B82F6',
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
        candidates.push({ name, description, color: typeof definition.color === "string" && /^#[0-9a-f]{6}$/i.test(definition.color) ? definition.color : "hsl(var(--primary))" });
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
      await createGroupApi({ name: `${group.name} Copy`, description: group.description, color: group.color, icon: group.icon, type: group.type });
      await fetchData();
      toast({ title: "Group Duplicated", description: `Created a copy of ${group.name}.` });
    } catch {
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
          color: data.color,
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
          color: data.color,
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
    } catch {
      await fetchData();
      setIsMembersOpen(false);
      setCurrentGroup(null);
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
      toast({ title: 'Error', description: 'Failed to delete group', variant: 'destructive' });
    }
  };

  // ============================================
  // RENDER
  // ============================================

  const hasActiveFilters =
    Boolean(searchQuery) || selectedType !== "all" || sortBy !== "name";

  return (
    <div className="client-groups-reference-page min-h-screen bg-background" {...handlers}>
      {isMobile ? (
        <PullToRefreshIndicator
          pullDistance={pullDistance}
          isRefreshing={isRefreshing}
        />
      ) : null}

      <main className="w-full min-w-0 overflow-x-hidden overflow-y-auto pb-24 md:pb-0">
        <input ref={importInputRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void handleImportGroups(event)} />
        {/* Header */}
        <div className="crm-module-header sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-[rgba(15,23,42,0.06)]">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
            <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Link to="/dashboard" className="hover:text-primary">
                    Dashboard
                  </Link>
                  <ChevronRight size={14} />
                  <Link to="/clients" className="hover:text-primary">
                    Clients
                  </Link>
                  <ChevronRight size={14} />
                  <span className="text-foreground">Groups</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="client-groups-page-title text-xl sm:text-2xl font-bold text-foreground">
                      Client <span className="text-primary">Groups</span>
                    </h1>
                    <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
                      Manage your client relationships. You have <span className="font-semibold text-primary">{stats.totalGroups} groups</span> in your database.
                    </p>
                  </div>

                  {!isMobile && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl border border-border bg-card h-9 px-3.5 text-xs font-semibold text-foreground shadow-sm hover:bg-info-soft"
                        onClick={handleExportGroups}
                      >
                        <Download size={14} className="mr-1.5 text-primary" /> Export
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl border border-border bg-card h-9 px-3.5 text-xs font-semibold text-foreground shadow-sm hover:bg-info-soft"
                        onClick={() => importInputRef.current?.click()}
                      >
                        <Upload size={14} className="mr-1.5 text-primary" /> Import
                      </Button>
                      <Button
                        size="sm"
                        onClick={handleCreateGroup}
                        className="rounded-xl bg-primary hover:bg-primary text-white h-9 px-3.5 text-xs font-semibold shadow-sm"
                      >
                        <Plus size={14} className="mr-1.5" /> Create Group
                      </Button>
                    </div>
                  )}
                </div>

                {/* Mobile action button row like Client Directory */}
                {isMobile && (
                  <div className="flex items-center gap-2 mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleExportGroups}
                      className="rounded-xl border border-border bg-card h-9 px-3 text-xs font-semibold text-foreground shadow-sm hover:bg-info-soft flex items-center gap-1.5"
                    >
                      <Download size={14} className="text-primary" />
                      Export
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => importInputRef.current?.click()}
                      className="rounded-xl border border-border bg-card h-9 px-3 text-xs font-semibold text-foreground shadow-sm hover:bg-info-soft flex items-center gap-1.5"
                    >
                      <Upload size={14} className="text-primary" />
                      Import
                    </Button>
                    <div className="ml-auto flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9 rounded-xl border border-border bg-card text-ink-2 shadow-sm hover:text-primary"
                        onClick={fetchData}
                        aria-label="Refresh groups"
                      >
                        <RefreshCw size={14} />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9 rounded-xl border border-border bg-card text-ink-2 shadow-sm hover:text-primary"
                        onClick={() => setIsFilterDrawerOpen(true)}
                        aria-label="Open filters"
                      >
                        <Filter size={14} />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Stats Cards - Exactly 6 cards matching Client Directory in 2-column mobile grid */}
            <div className="client-directory-stats client-groups-stats grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-4 mt-3 sm:mt-4">
              <StatCard
                title="Total Groups"
                value={stats.totalGroups}
                subtitle="All registered groups"
                icon={Layers}
                color="purple"
                growth={12}
                delay={0}
              />
              <StatCard
                title="Total Clients"
                value={stats.totalClients}
                subtitle="In CRM database"
                icon={Users}
                color="green"
                growth={8}
                delay={0.05}
              />
              <StatCard
                title="Avg Group Size"
                value={stats.avgGroupSize}
                subtitle="Clients per group"
                icon={Target}
                color="teal"
                growth={0}
                delay={0.1}
              />
              <StatCard
                title="Total Revenue"
                value={groups.every((g) => g.memberDetailsAvailable) ? formatCurrency(stats.totalRevenue) : "—"}
                subtitle="From all groups"
                icon={CircleDollarSign}
                color="gold"
                growth={15}
                delay={0.15}
              />
              <StatCard
                title="Top Group"
                value={groups.every((g) => g.memberDetailsAvailable) ? stats.topGroup : "—"}
                subtitle="By total revenue"
                icon={Crown}
                color="purple"
                growth={5}
                delay={0.2}
              />
              <StatCard
                title="Avg Revenue"
                value={groups.every((g) => g.memberDetailsAvailable) ? formatCurrency(stats.avgRevenue) : "—"}
                subtitle="Per client group"
                icon={TrendingUp}
                color="green"
                growth={10}
                delay={0.25}
              />
            </div>
          </div>

          {/* Filters Bar */}
          <div className="border-t border-[rgba(15,23,42,0.06)]">
            <div className="mx-auto w-full max-w-[1600px] px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
              {isMobile ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2"
                      />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search groups..."
                        className="h-10 rounded-md border-[rgba(15,23,42,0.06)] pl-9 focus:border-primary focus:ring-primary/20"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      className="rounded-md"
                      onClick={() => setViewMode((prev) => (prev === "grid" ? "list" : "grid"))}
                      aria-label="Toggle layout"
                    >
                      {viewMode === "grid" ? <List size={16} /> : <LayoutGrid size={16} />}
                    </Button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <Badge className="rounded-full bg-primary/10 px-3 py-1 text-primary">
                      {filteredGroups.length} groups
                    </Badge>
                    {selectedType !== "all" && (
                      <Badge variant="outline" className="rounded-full px-3 py-1">
                        {getTypeInfo(selectedType).name}
                      </Badge>
                    )}
                    {sortBy !== "name" && (
                      <Badge variant="outline" className="rounded-full px-3 py-1 capitalize">
                        Sort: {sortBy}
                      </Badge>
                    )}
                    {hasActiveFilters && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedType("all");
                          setSortBy("name");
                        }}
                        className="h-8 rounded-full px-3 text-muted-foreground"
                      >
                        <X size={14} className="mr-1" />
                        Clear
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                    {/* Search */}
                    <div className={cn("relative w-full", isTablet ? "max-w-sm" : "xl:w-80 xl:max-w-sm")}>
                      <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2"
                      />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search groups..."
                        className="pl-9 h-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-primary/20"
                      />
                    </div>

                    {/* Type Filter */}
                    <Select value={selectedType} onValueChange={setSelectedType}>
                      <SelectTrigger className="h-10 w-full rounded-md sm:w-44">
                        <Filter size={14} className="mr-2 text-ink-2" />
                        <SelectValue placeholder="Filter by type" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="all" className="rounded-md">
                          All Types
                        </SelectItem>
                        {groupTypes.map((type) => (
                          <SelectItem key={type.id} value={type.id} className="rounded-md">
                            {type.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {/* Sort */}
                    <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                      <SelectTrigger className="h-10 w-full rounded-md sm:w-40">
                        <SelectValue placeholder="Sort by" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="name" className="rounded-md">
                          Name
                        </SelectItem>
                        <SelectItem value="members" className="rounded-md">
                          Members
                        </SelectItem>
                        <SelectItem value="revenue" className="rounded-md">
                          Revenue
                        </SelectItem>
                        <SelectItem value="created" className="rounded-md">
                          Date Created
                        </SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Clear Filters */}
                    {hasActiveFilters && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedType("all");
                          setSortBy("name");
                        }}
                        className="rounded-md text-muted-foreground"
                      >
                        <X size={14} className="mr-1" />
                        Clear
                      </Button>
                    )}
                  </div>

                  {/* View Toggle */}
                  <div className="flex shrink-0 items-center gap-1 self-start rounded-md bg-white/5 p-1 xl:self-auto">
                    <Button
                      variant={viewMode === "grid" ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("grid")}
                      className={cn(
                        "rounded-md h-8 w-8 p-0",
                        viewMode === "grid" && "bg-card"
                      )}
                    >
                      <LayoutGrid size={16} />
                    </Button>
                    <Button
                      variant={viewMode === "list" ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("list")}
                      className={cn(
                        "rounded-md h-8 w-8 p-0",
                        viewMode === "list" && "bg-card"
                      )}
                    >
                      <List size={16} />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
          {isOffline && (
            <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
              You&apos;re offline. Showing the most recently loaded client groups.
            </div>
          )}

          {loading ? (
            <ListCardSkeleton rows={isMobile ? 4 : 6} />
          ) : loadError ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[rgba(15,23,42,0.08)] bg-card px-6 py-16 text-center">
              <div className="mb-4 rounded-full bg-red-50 p-4 text-red-500">
                <AlertCircle size={28} />
              </div>
              <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load client groups</h3>
              <p className="mt-2 max-w-md text-sm text-ink-2">{loadError}</p>
              <Button onClick={fetchData} className="mt-5 bg-primary text-white hover:bg-primary">
                <RefreshCw size={16} className="mr-2" />
                Retry
              </Button>
            </div>
          ) : filteredGroups.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-4">
                <Folder size={32} className="text-ink-2" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {hasActiveFilters ? "No matching groups" : "No groups found"}
              </h3>
              <p className="text-muted-foreground mb-6 text-center max-w-md">
                {hasActiveFilters
                  ? "Try adjusting your search or filters to find a group."
                  : "Create your first client group to start organizing your clients."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedType("all");
                      setSortBy("name");
                    }}
                    className="rounded-md"
                  >
                    Clear Filters
                  </Button>
                )}
                <Button
                  onClick={handleCreateGroup}
                  className="bg-primary hover:bg-primary text-white rounded-md gap-2"
                >
                  <Plus size={16} />
                  Create Group
                </Button>
              </div>
            </motion.div>
          ) : isMobile ? (
            <div className={viewMode === "grid" ? "mobile-group-grid" : "space-y-3"}>
              {filteredGroups.map((group) => (
                <MobileGroupCard
                  key={group.id}
                  group={group}
                  layout={viewMode}
                  onView={() => handleViewGroup(group)}
                  onDelete={() => handleDeleteGroup(group)}
                />
              ))}
            </div>
          ) : viewMode === "grid" ? (
            <div className={cn("grid gap-6", isTablet ? "grid-cols-2" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3")}>
              <AnimatePresence mode="popLayout">
                {filteredGroups.map((group, index) => (
                  <GroupCard
                    key={group.id}
                    group={group}
                    onClick={() => handleViewGroup(group)}
                    onEdit={() => handleEditGroup(group)}
                    onDelete={() => handleDeleteGroup(group)}
                    onManageMembers={() => handleManageMembers(group)}
                    onDuplicate={() => void handleDuplicateGroup(group)}
                    onEmail={() => handleEmailGroup(group)}
                    onExportMembers={() => handleExportMembers(group)}
                    delay={index * 0.05}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-card rounded-md border border-[rgba(15,23,42,0.06)] overflow-hidden"
            >
              <Table>
                <TableHeader>
                  <TableRow className="bg-soft">
                    <TableHead className="font-semibold">Group</TableHead>
                    <TableHead className="font-semibold">Type</TableHead>
                    <TableHead className="font-semibold">Members</TableHead>
                    <TableHead className="font-semibold">Total Revenue</TableHead>
                    {!isTablet && <TableHead className="font-semibold">Avg Revenue</TableHead>}
                    {!isTablet && <TableHead className="font-semibold">Created</TableHead>}
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredGroups.map((group) => (
                    <GroupTableRow
                      key={group.id}
                      group={group}
                      onClick={() => handleViewGroup(group)}
                      onEdit={() => handleEditGroup(group)}
                      onDelete={() => handleDeleteGroup(group)}
                      onManageMembers={() => handleManageMembers(group)}
                      onDuplicate={() => void handleDuplicateGroup(group)}
                      onEmail={() => handleEmailGroup(group)}
                      onExportMembers={() => handleExportMembers(group)}
                    />
                  ))}
                </TableBody>
              </Table>
            </motion.div>
          )}

          {/* Results Count */}
          {filteredGroups.length > 0 && (
            <div className="mt-6 text-center text-sm text-muted-foreground">
              Showing {filteredGroups.length} of {groups.length} groups
            </div>
          )}
        </div>
      </main>

      {isMobile && (
        <Button
          onClick={handleCreateGroup}
          size="icon"
          className="mobile-create-fab fixed bottom-20 right-4 z-40 h-12 w-12 rounded-full bg-primary text-white shadow-lg hover:bg-primary flex items-center justify-center"
          aria-label="Create group"
        >
          <Plus size={20} />
        </Button>
      )}

      <Drawer open={isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
        <DrawerContent className="rounded-t-[24px] border-none bg-card">
          <DrawerHeader>
            <DrawerTitle>Filter Client Groups</DrawerTitle>
            <DrawerDescription>
              Narrow down groups by type and sort order.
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
                  <SelectItem value="name">Name</SelectItem>
                  <SelectItem value="members">Members</SelectItem>
                  <SelectItem value="revenue">Revenue</SelectItem>
                  <SelectItem value="created">Date Created</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DrawerFooter className="flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setSearchQuery("");
                setSelectedType("all");
                setSortBy("name");
              }}
            >
              Clear
            </Button>
            <Button
              className="flex-1 bg-primary text-white hover:bg-primary"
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
    </div>
  );
};

export default ClientGroupsPage;
