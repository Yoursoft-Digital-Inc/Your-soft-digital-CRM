// Page headings for the roofing CRM's Planora page frame (pages/field/TplPage):
// section eyebrow, title and one-line description per module. Same shape as
// the Sales CRM's config so the shared page frame works unchanged.
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Contact,
  FileText,
  FolderKanban,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Megaphone,
  MessageSquare,
  Plug,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  Workflow,
  Wrench,
} from "lucide-react";

export type CrmPageMeta = {
  /** Route path this entry describes. Sub-routes resolve by longest prefix. */
  path: string;
  /** Section shown above the title (CRM, Jobs, Finance, ...). */
  section: string;
  /** Full page title. First word renders in ink, the rest in the accent colour. */
  title: string;
  /** Optional explicit accent override (defaults to everything after the first word). */
  accent?: string;
  /** Short, page-specific description shown under the title. */
  description: string;
  icon: LucideIcon;
};

export const CRM_PAGE_META: CrmPageMeta[] = [
  { path: "/dashboard", section: "Overview", title: "Roofing Dashboard", description: "Active jobs, estimates, inspections and payments across your roofing business.", icon: LayoutDashboard },
  { path: "/calendar", section: "Workspace", title: "Job Calendar", description: "Schedule inspections, crews and client appointments in one calendar.", icon: Calendar },
  { path: "/tasks", section: "Workspace", title: "Team Tasks", description: "Track every follow-up, owner and due date across your jobs.", icon: CheckSquare },

  { path: "/leads", section: "CRM", title: "All Leads", description: "Capture, qualify and convert homeowner and commercial leads.", icon: Target },
  { path: "/leads/pipeline", section: "CRM", title: "Sales Pipeline", description: "Move leads from first contact to signed roofing job.", icon: Workflow },
  { path: "/leads/sources", section: "CRM", title: "Lead Sources", description: "Connect lead channels and compare how each source performs.", icon: Megaphone },
  { path: "/client-list", section: "CRM", title: "Client Directory", accent: "Directory", description: "Homeowners and commercial accounts with their jobs, estimates and invoices.", icon: Building2 },
  { path: "/contacts", section: "CRM", title: "Client Contacts", description: "Everyone you deal with on each property and account.", icon: Contact },
  { path: "/clients/groups", section: "CRM", title: "Client Groups", description: "Group clients for campaigns, pricing and reporting.", icon: UsersRound },

  { path: "/projects", section: "Jobs", title: "Roofing Jobs", accent: "Jobs", description: "Every job from contract to final inspection, with crew and budget.", icon: Briefcase },
  { path: "/jobs", section: "Jobs", title: "Roofing Jobs", accent: "Jobs", description: "Every job from contract to final inspection, with crew and budget.", icon: Briefcase },
  { path: "/kanban", section: "Jobs", title: "Kanban Board", description: "Move work cards through each production stage.", icon: FolderKanban },
  { path: "/filemanager", section: "Jobs", title: "File Manager", description: "Photos, contracts and documents for every job and client.", icon: FolderOpen },
  { path: "/time-tracking", section: "Jobs", title: "Time Tracking", description: "Record crew and office hours against live jobs.", icon: Timer },

  { path: "/invoice", section: "Finance", title: "Finance Invoices", accent: "Invoices", description: "Bill clients, track payment status and follow up on what is due.", icon: Receipt },
  { path: "/proposals", section: "Finance", title: "Proposals", accent: "Proposals", description: "Send proposals to customers and track signatures.", icon: FileText },
  { path: "/quotes", section: "Finance", title: "Roofing Estimates", accent: "Estimates", description: "Create, send and track estimates through to signature.", icon: FileText },
  { path: "/payments", section: "Finance", title: "Finance Payments", accent: "Payments", description: "Received payments, methods and outstanding balances.", icon: Wallet },
  { path: "/expenses", section: "Finance", title: "Job Expenses", accent: "Expenses", description: "Materials, labour and overhead costs by job.", icon: Wallet },
  { path: "/services", section: "Finance", title: "Roofing Services", accent: "Services", description: "The services and line items you quote and invoice.", icon: Wrench },

  { path: "/roof-estimator", section: "Estimating", title: "AI Roof Estimator", description: "Measure roofs from satellite imagery and price them in minutes.", icon: Sparkles },
  { path: "/construction-estimator", section: "Estimating", title: "Construction Estimator", description: "Material and labour estimates for construction work.", icon: Sparkles },
  { path: "/inspections", section: "Field", title: "Roof Inspections", accent: "Inspections", description: "Schedule site inspections, capture findings and turn them into estimates.", icon: ClipboardCheck },
  { path: "/insurance-claims", section: "Field", title: "Insurance Claims", description: "Track storm and damage claims from filing to settlement.", icon: ShieldCheck },

  { path: "/letterbox", section: "Communication", title: "Zodo Mail", description: "Unified inbox for client email, threads and shared conversations.", icon: Mail },
  { path: "/chats", section: "Communication", title: "Team Chats", accent: "Chats", description: "Internal and client conversations in one secure workspace.", icon: MessageSquare },
  { path: "/support", section: "Communication", title: "Support Tickets", accent: "Tickets", description: "Client and team requests, from new to resolved.", icon: LifeBuoy },
  { path: "/support/knowledge-base", section: "Communication", title: "Knowledge Base", description: "Articles and guides for your team and clients.", icon: BookOpen },
  { path: "/notifications", section: "Communication", title: "Workspace Notifications", accent: "Notifications", description: "Every mention, assignment and alert that needs your attention.", icon: Bell },

  { path: "/users", section: "Team", title: "User Management", description: "Invite teammates, assign roles and control workspace access.", icon: Users },
  { path: "/roles", section: "Team", title: "Roles & Permissions", accent: "& Permissions", description: "Define permissions and access levels for every team function.", icon: Shield },
  { path: "/employees", section: "Team", title: "Team Employees", accent: "Employees", description: "Crew and office staff, departments, attendance and leave.", icon: UserCog },

  { path: "/reports", section: "Analytics", title: "Analytics Reports", accent: "Reports", description: "Sales, revenue and expense reports for your whole business.", icon: BarChart3 },
  { path: "/analytics", section: "Analytics", title: "Business Analytics", accent: "Analytics", description: "Trends across leads, jobs, estimates and revenue.", icon: TrendingUp },

  { path: "/settings", section: "Settings", title: "Workspace Settings", accent: "Settings", description: "Company profile, billing, email, security and team preferences.", icon: Settings },
  { path: "/workspace/integrations", section: "Settings", title: "Workspace Integrations", accent: "Integrations", description: "Connect payments, messaging, calendar and other tools.", icon: Plug },
  { path: "/help", section: "Support", title: "Help Center", description: "Guides, answers and support resources for ZODO CRM.", icon: HelpCircle },
];

/** Longest-prefix match so detail and child routes inherit their module header. Demo URLs match their workspace path. */
export function resolveCrmPage(rawPathname: string): CrmPageMeta | undefined {
  const pathname = rawPathname === "/demo" ? "/dashboard" : rawPathname.replace(/^\/demo(?=\/)/, "");
  let match: CrmPageMeta | undefined;
  for (const meta of CRM_PAGE_META) {
    const exact = pathname === meta.path;
    const child = pathname.startsWith(`${meta.path}/`);
    if (!exact && !child) continue;
    if (!match || meta.path.length > match.path.length) match = meta;
  }
  return match;
}
