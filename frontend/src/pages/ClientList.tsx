// src/pages/ClientList.tsx
// Client directory in the Planora template look: PageHead, KPI strip,
// analytics cards, then the Contacts-style table card (cards on phones).
// Roofing touch: every client carries a property thumbnail and address.
import { forwardRef, useEffect, useState, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import TplIcon from "@/components/planora/tpl/Icon";
import { Avatar as TAvatar, Card, CardHead, Checkbox as TCheckbox, Chip, Empty, PageHead, Segmented } from "@/components/planora/tpl/ui";
import { Donut } from "@/components/planora/tpl/Charts";
import { hueOf } from "@/components/planora/tpl/format";
import { TONE_COLOR, TplError, TplLoading, TplNotice, TplPage, TplPager } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import { AiInsightBadge, getClientInsights } from "@/components/ai/AiInsightBadge";
import { Button } from "@/components/ui/button";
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
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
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
import { useToast } from "@/components/ui/use-toast";
import {
  Loader2,
  Eye,
  Pencil,
  Trash2,
  User,
  Tag,
  Mail,
  Phone,
  MapPin,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./client-list-planora.css";
import { getCanadianPhoneError, getEmailAddressError, getPersonNameError } from "@contracts/contact";
import { getClients, createClient, deleteClient } from "@/services/clientService";
import { getLeadSources } from "@/features/leads/services/lead-sources-service";
import { getPayments, type PaymentRecord } from "@/features/payments/services/payment-service";
import { getRevenueReport } from "@/features/analytics/services/analytics-service";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";

// ============================================
// TYPES
// ============================================

interface Client {
  id: string | number;
  clientName: string;
  companyName?: string;
  clientType: string;
  primaryContactName: string;
  primaryEmail: string;
  phone: string;
  city: string;
  state?: string;
  /** street line of the property / billing address */
  address?: string;
  status: string;
  assignedOwner?: string;
  outstandingBalance?: number;
  totalRevenue?: number;
  lastInteractionDate?: string;
  createdAt?: string;
  tags?: string;
  leadSource?: string;
  clientCategory?: string;
  profileImage?: string;
  isFavorite?: boolean;
}

interface ClientLeadSource {
  id: string | number;
  name: string;
  totalLeads: number;
  convertedLeads: number;
}

interface ColumnConfig {
  key: string;
  label: string;
  visible: boolean;
  sortable: boolean;
}

interface FilterState {
  status: string;
  owner: string;
  category: string;
  dateRange: string;
}

// ============================================
// CONSTANTS
// ============================================

const defaultColumns: ColumnConfig[] = [
  { key: "clientName", label: "Client", visible: true, sortable: true },
  { key: "property", label: "Property", visible: true, sortable: false },
  { key: "assignedOwner", label: "Owner", visible: true, sortable: true },
  { key: "status", label: "Status", visible: true, sortable: true },
  { key: "clientCategory", label: "Category", visible: true, sortable: true },
  { key: "outstandingBalance", label: "Balance", visible: true, sortable: true },
  { key: "totalRevenue", label: "Revenue", visible: true, sortable: true },
  { key: "lastInteractionDate", label: "Last Contact", visible: true, sortable: true },
  { key: "tags", label: "Tags", visible: true, sortable: false },
  { key: "primaryContactName", label: "Contact", visible: false, sortable: true },
  { key: "phone", label: "Phone", visible: true, sortable: false },
];

const statusOptions = [
  { value: "all", label: "All Status" },
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
  { value: "Pending", label: "Pending" },
];

const dateRangeOptions = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
];

// ============================================
// UTILITY FUNCTIONS
// ============================================

const formatCurrency = (amount?: number) => {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
};

const formatDate = (dateString?: string) => {
  if (!dateString) return "-";
  const date = new Date(dateString);
  return date.toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const getRelativeTime = (dateString?: string) => {
  if (!dateString) return "Never";
  const date = new Date(dateString);
  const now = new Date();
  const diffInDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffInDays === 0) return "Today";
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
  if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`;
  return `${Math.floor(diffInDays / 365)} years ago`;
};

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const toClientTypeLabel = (clientType?: string) => {
  if (!clientType) return "Business";

  const normalized = clientType.toUpperCase();
  if (normalized === "BUSINESS") return "Business";
  if (normalized === "INDIVIDUAL") return "Individual";

  return clientType;
};

const toClientStatusLabel = (status?: string) => {
  if (!status) return "Active";

  const normalized = status.toUpperCase();
  if (normalized === "ACTIVE") return "Active";
  if (normalized === "INACTIVE") return "Inactive";
  if (normalized === "PENDING") return "Pending";

  return status;
};

const normalizeClientTags = (tags: unknown) => {
  if (Array.isArray(tags)) {
    return tags.join(", ");
  }

  return typeof tags === "string" ? tags : "";
};

const getDisplayCategory = (client: Client) => client.clientCategory
  || client.tags?.split(",").map((tag) => tag.trim()).find((tag) => /^(residential|commercial)$/i.test(tag))
  || client.clientType;

const formatAssignedOwner = (assignedOwner: unknown): string => {
  if (!assignedOwner) return "";
  if (typeof assignedOwner === "string") return assignedOwner;

  const owner = assignedOwner as {
    firstName?: string;
    lastName?: string;
    user?: { firstName?: string; lastName?: string };
  };

  const firstName = owner.firstName || owner.user?.firstName || "";
  const lastName = owner.lastName || owner.user?.lastName || "";
  return `${firstName} ${lastName}`.trim();
};

const mapClientFromApi = (client: any): Client => ({
  id: client.id,
  clientName: client.clientName || "Unnamed Client",
  companyName: client.companyName || "",
  clientType: toClientTypeLabel(client.clientType),
  primaryContactName: client.contactName || client.primaryContactName || "-",
  primaryEmail: client.primaryEmail || "",
  phone: client.primaryPhone || client.phone || "",
  city: client.city || "",
  address: client.streetAddress || client.billingAddressLine1 || client.propertyAddress || "",
  state: client.province || client.state || "",
  status: toClientStatusLabel(client.status),
  assignedOwner: formatAssignedOwner(client.assignedOwner),
  outstandingBalance: Number(client.outstandingBalance || 0),
  totalRevenue: Number(client.totalRevenue || 0),
  // Only a real interaction counts; never-contacted clients show "Never", not the edit/create date.
  lastInteractionDate: client.lastInteractionDate || undefined,
  createdAt: client.createdAt,
  tags: normalizeClientTags(client.tags),
  leadSource: client.leadSource || "",
  clientCategory: client.clientCategory || "",
  profileImage: client.clientLogo || client.profileImage || "",
});

const parseClientCsv = (content: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (character === '"') {
      if (quoted && content[index + 1] === '"') { field += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(field); field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && content[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
      row = []; field = "";
    } else field += character;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  row.push(field);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
};

// ============================================
// PLANORA HELPERS
// ============================================

const CLIENT_STATUS_TONE: Record<string, string> = { Active: "green", Pending: "amber", Inactive: "muted", Prospect: "blue", Closed: "red" };
const CATEGORY_TONE: Record<string, string> = { VIP: "amber", New: "accent", Residential: "teal", Commercial: "blue" };

const isClientOverdue = (client: Client) =>
  client.lastInteractionDate
    ? new Date().getTime() - new Date(client.lastInteractionDate).getTime() > 30 * 24 * 60 * 60 * 1000
    : false;

const clientTags = (client: Client) => (client.tags ? client.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : []);

/** "28 Wellington Street" / "Toronto, ON" — falls back to the city when no street is on file. */
const propertyLines = (client: Client) => {
  const area = [client.city, client.state].filter(Boolean).join(", ");
  return { line: client.address || area || "No property on file", area: client.address ? area : "" };
};

const ClientAvatar = ({ client, size }: { client: Client; size: number }) =>
  client.profileImage ? (
    <span className="avatar" style={{ width: size, height: size, overflow: "hidden" }}>
      <img src={client.profileImage} alt={client.clientName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </span>
  ) : (
    <TAvatar name={client.clientName} hue={hueOf(client.clientName)} size={size} />
  );

/** House artwork for the client's property (roofing touch). */
const PropertyThumb = ({ index, size = "md" }: { index: number; size?: "md" | "lg" }) => (
  <span className={cn("cdir-house", size)} aria-hidden="true">
    <img src={houseFor(index)} alt="" loading="lazy" />
  </span>
);

// ============================================
// STAT CARD (template KPI tile, `.dk`)
// ============================================

const StatCard = ({
  title,
  value,
  subtitle,
  icon,
  color,
  growth,
  growthTitle,
  delay = 0,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: string;
  color: string;
  growth?: number | null;
  growthTitle?: string;
  delay?: number;
}) => (
  <Card className="dk client-directory-stat" d={delay} style={{ "--kc": color }}>
    <div className="dk-main">
      <span className="dk-label rv" style={{ "--i": 0 } as React.CSSProperties}>
        <span className="dk-ic">
          <TplIcon name={icon} size={16} stroke={2} />
        </span>
        <span className="cdir-kpi-title">{title}</span>
      </span>
      <strong className="dk-val rv" style={{ "--i": 1 } as React.CSSProperties}>
        {value}
      </strong>
      <span className="cdir-kpi-foot rv" style={{ "--i": 2 } as React.CSSProperties}>
        <small className="dk-note">{subtitle}</small>
        {growth != null ? (
          <span className={cn("cdir-delta", growth < 0 ? "down" : "up")} title={growthTitle || "Change from the previous period"}>
            {growth < 0 ? "↓" : "↑"} {Math.abs(growth)}%
          </span>
        ) : null}
      </span>
    </div>
  </Card>
);

// ============================================
// ANALYTICS CARDS
// ============================================

const STATUS_SEGMENTS = [
  { name: "Active", color: "var(--accent)" },
  { name: "Inactive", color: "var(--amber)" },
  { name: "Prospect", color: "var(--green)" },
  { name: "Closed", color: "var(--red)" },
  { name: "Pending", color: "var(--blue)" },
];

const ClientAnalyticsSummary = ({ clients, leadSources, payments }: { clients: Client[]; leadSources: ClientLeadSource[]; payments: PaymentRecord[] }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const demoPrefix = location.pathname.startsWith("/demo/") ? "/demo" : "";
  const counts = STATUS_SEGMENTS.map((segment) => ({ ...segment, v: clients.filter((client) => client.status === segment.name).length }));
  const statusRows = counts.filter((segment) => segment.name !== "Pending" || segment.v > 0);
  const recent = [...clients].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).slice(0, 3);
  const totalRevenue = clients.reduce((sum, client) => sum + (client.totalRevenue || 0), 0);
  const sourceNames = ["Cold Call", "Email Campaign", "Google Ads", "Referral"];
  const sourceArtwork = ["coldcall.svg", "email-campaign.svg", "google-ads.svg", "referral-svg.svg"];
  const sourceColors = ["var(--accent)", "var(--red)", "var(--blue)", "var(--green)"];
  const latestPaymentDate = payments.reduce((latest, payment) => Math.max(latest, new Date(payment.paymentDate).getTime() || 0), 0);
  const now = demoPrefix && latestPaymentDate ? new Date(latestPaymentDate) : new Date();
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weeklyRevenue = Array.from({ length: 7 }, (_, day) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + day);
    return payments.reduce((sum, payment) => {
      const paidAt = new Date(payment.paymentDate);
      const status = (payment as PaymentRecord & { status?: string }).status;
      return paidAt.toDateString() === date.toDateString() && status !== "PENDING" ? sum + Number(payment.amount || 0) : sum;
    }, 0);
  });
  const maxWeeklyRevenue = Math.max(1, ...weeklyRevenue);
  const paidThisWeek = weeklyRevenue.reduce((sum, value) => sum + value, 0);
  const pct = (value: number) => (clients.length ? Math.round((value / clients.length) * 100) : 0);

  return (
    <div className="cd-analytics-summary cdir-insights">
      <Card className="cd-analytics-card" d={160}>
        <CardHead title="Clients by Status" sub="Across the whole directory" />
        <div className="cdir-status">
          <Donut data={counts.filter((segment) => segment.v > 0).length ? counts : [{ name: "None", v: 1 }]} colors={counts.some((segment) => segment.v > 0) ? counts.map((segment) => segment.color) : ["var(--soft-2)"]} size={128} stroke={16}>
            <span className="donut-txt">
              <strong>{clients.length}</strong>
              <em>Total Clients</em>
            </span>
          </Donut>
          <ul className="cdir-legend">
            {statusRows.map((segment) => (
              <li key={segment.name}>
                <i style={{ background: segment.color }} />
                <span>{segment.name}</span>
                <b>
                  {segment.v} ({pct(segment.v)}%)
                </b>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card className="cd-analytics-card" d={220}>
        <CardHead title="Top Lead Sources" sub="Conversion by source">
          <button type="button" className="link-btn" onClick={() => navigate(`${demoPrefix}/leads/sources`)}>
            View All
          </button>
        </CardHead>
        <ul className="cdir-sources">
          {sourceNames.map((name, index) => {
            const source = leadSources.find((item) => item.name.toLowerCase() === name.toLowerCase());
            const conversion = source?.totalLeads ? Math.round((source.convertedLeads / source.totalLeads) * 100) : 0;
            return (
              <li key={name}>
                <img src={`/assets/zodo-reference/client-directory/${sourceArtwork[index]}`} alt="" />
                <div>
                  <p>
                    <strong>{name}</strong>
                    <small>{conversion}% Conversion</small>
                  </p>
                  <span className="progress thin">
                    <span style={{ width: `${Math.max(6, conversion)}%`, background: sourceColors[index] }} />
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="cd-analytics-card" d={280}>
        <CardHead title="Recent Activity" sub="Newest clients">
          <button type="button" className="link-btn" onClick={() => document.getElementById("client-directory-results")?.scrollIntoView({ behavior: "smooth" })}>
            View All
          </button>
        </CardHead>
        {recent.length ? (
          <ul className="lp-rows">
            {recent.map((client) => {
              const overdue = isClientOverdue(client);
              return (
                <li key={client.id}>
                  <button type="button" className="lp-row" onClick={() => navigate(`${demoPrefix}/client-list/${client.id}`)}>
                    <ClientAvatar client={client} size={34} />
                    <span>
                      <strong>{client.clientName}</strong>
                      <small>Added {getRelativeTime(client.createdAt).toLowerCase()}</small>
                    </span>
                    <Chip tone={overdue ? "red" : CLIENT_STATUS_TONE[client.status] || "muted"}>{overdue ? "OVERDUE" : client.status.toUpperCase()}</Chip>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="lp-muted">No client activity yet.</p>
        )}
      </Card>

      <Card className="cd-analytics-card" d={340}>
        <CardHead title="Revenue Overview" sub="Total revenue">
          <Chip tone="muted">{demoPrefix ? "Sample Week" : "This Week"}</Chip>
        </CardHead>
        <strong className="cdir-rev-total">{formatCurrency(totalRevenue)}</strong>
        <p className="cdir-rev-note">{formatCurrency(paidThisWeek)} paid this week</p>
        <div className="cdir-week" role="img" aria-label={`Revenue by weekday, ${formatCurrency(paidThisWeek)} paid this week`}>
          {weeklyRevenue.map((value, index) => (
            <span key={index} className="cdir-week-col">
              <span className="cdir-week-track">
                <i
                  className={cn(value === maxWeeklyRevenue && value > 0 && "hot")}
                  style={{ height: `${value ? Math.max(4, (value / maxWeeklyRevenue) * 100) : 2}%` }}
                  title={`${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}: ${formatCurrency(value)}`}
                />
              </span>
              <small>{["M", "T", "W", "T", "F", "S", "S"][index]}</small>
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
};

// ============================================
// CLIENT ROW COMPONENT (template `.table.ct-table` row)
// ============================================

const ClientRow = ({
  client,
  index = 0,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onToggleFavorite,
  columns,
  canUpdate,
  canDelete,
  onEditUnavailable,
}: {
  client: Client;
  index?: number;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  columns: ColumnConfig[];
  canUpdate: boolean;
  canDelete: boolean;
  onEditUnavailable: () => void;
}) => {
  const isOverdue = isClientOverdue(client);
  const tags = clientTags(client);
  const property = propertyLines(client);

  const cell = (key: string) => {
    switch (key) {
      case "clientName":
        return (
          <td key={key}>
            <div className="person">
              <ClientAvatar client={client} size={38} />
              <div>
                <strong>{client.clientName}</strong>
                <small>
                  {[client.companyName && client.clientType === "Business" ? client.companyName : null, client.clientType, client.clientCategory || null].filter(Boolean).join(" · ")}
                </small>
              </div>
            </div>
          </td>
        );
      case "property":
        return (
          <td key={key}>
            <span className="cdir-prop">
              <PropertyThumb index={index} />
              <span>
                <strong>{property.line}</strong>
                {property.area ? <small>{property.area}</small> : null}
              </span>
            </span>
          </td>
        );
      case "assignedOwner":
        return (
          <td key={key}>
            {client.assignedOwner ? (
              <span className="cdir-owner">
                <TAvatar name={client.assignedOwner} hue={hueOf(client.assignedOwner)} size={26} />
                <span>{client.assignedOwner}</span>
              </span>
            ) : (
              <span className="muted">Unassigned</span>
            )}
          </td>
        );
      case "status":
        return (
          <td key={key}>
            <Chip tone={CLIENT_STATUS_TONE[client.status] || "muted"} dot>
              {client.status}
            </Chip>
          </td>
        );
      case "clientCategory":
        return (
          <td key={key}>
            <span className="cdir-cat">
              <TplIcon name={client.clientType === "Individual" ? "home" : "building"} size={15} />
              {getDisplayCategory(client)}
            </span>
          </td>
        );
      case "outstandingBalance":
        return (
          <td key={key} className="num">
            <span className={(client.outstandingBalance || 0) > 0 ? "cdir-due" : "cdir-paid"}>{formatCurrency(client.outstandingBalance)}</span>
          </td>
        );
      case "totalRevenue":
        return (
          <td key={key} className="num">
            {formatCurrency(client.totalRevenue)}
          </td>
        );
      case "lastInteractionDate":
        return (
          <td key={key} className="nowrap">
            <span className={cn("cdir-last", isOverdue && "late")}>
              <TplIcon name="clock" size={14} />
              {getRelativeTime(client.lastInteractionDate)}
            </span>
            {isOverdue ? (
              <Chip tone="red" className="sm cdir-overdue">
                OVERDUE
              </Chip>
            ) : null}
          </td>
        );
      case "tags":
        return (
          <td key={key}>
            {tags.length ? (
              <span className="cdir-tags">
                {tags.slice(0, 2).map((tag) => (
                  <Chip key={tag} tone="muted">
                    {tag}
                  </Chip>
                ))}
                {tags.length > 2 ? <Chip tone="muted">+{tags.length - 2}</Chip> : null}
              </span>
            ) : (
              <span className="muted">-</span>
            )}
          </td>
        );
      case "primaryContactName":
        return (
          <td key={key}>
            <span className="ct-co">
              <span>
                <strong>{client.primaryContactName || "-"}</strong>
                <small>{client.primaryEmail}</small>
              </span>
            </span>
          </td>
        );
      case "phone":
        return (
          <td key={key}>
            <span className="ct-co">
              <span>
                <strong>{client.phone || "-"}</strong>
                <small title={client.primaryEmail}>{client.primaryEmail}</small>
              </span>
            </span>
          </td>
        );
      default:
        return <td key={key} />;
    }
  };

  return (
    <tr className={cn("click", isSelected && "sel")} style={{ "--i": index } as React.CSSProperties} onClick={onView}>
      <td className="th-check" onClick={(e) => e.stopPropagation()}>
        <TCheckbox checked={isSelected} onChange={() => onSelect(!isSelected)} label={`Select ${client.clientName}`} />
      </td>
      <td className="th-check" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={cn("icon-btn sm cdir-fav", client.isFavorite && "on")}
          onClick={onToggleFavorite}
          aria-label={client.isFavorite ? `Remove ${client.clientName} from favorites` : `Add ${client.clientName} to favorites`}
        >
          <TplIcon name="star" size={15} />
        </button>
      </td>
      {columns.filter((c) => c.visible).map((col) => cell(col.key))}
      <td className="td-menu" onClick={(e) => e.stopPropagation()}>
        <span className="lp-acts">
          <button type="button" className="icon-btn sm" onClick={onView} title="View" aria-label={`View ${client.clientName}`}>
            <TplIcon name="eye" size={16} />
          </button>
          {canUpdate ? (
            <button
              type="button"
              className="icon-btn sm"
              onClick={onEdit}
              title="Edit"
              aria-label={`Edit ${client.clientName}`}
            >
              <TplIcon name="edit" size={16} />
            </button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="icon-btn sm">
                <span className="sr-only">More actions for {client.clientName}</span>
                <TplIcon name="dotsV" size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem className="rounded-md" disabled={!client.primaryEmail} onClick={() => { window.location.href = `mailto:${client.primaryEmail}`; }}>
                <Mail size={14} className="mr-2" />
                Send Email
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-md" disabled={!client.phone} onClick={() => { window.location.href = `tel:${client.phone}`; }}>
                <Phone size={14} className="mr-2" />
                Call Client
              </DropdownMenuItem>
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="rounded-md text-destructive focus:text-destructive" onClick={onDelete}>
                    <Trash2 size={14} className="mr-2" />
                    Delete
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </td>
    </tr>
  );
};

// ============================================
// CLIENT CARD COMPONENT (Grid View — template `.co-card` with the property art)
// ============================================

const ClientCard = ({
  client,
  index = 0,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onToggleFavorite,
  canUpdate,
  canDelete,
}: {
  client: Client;
  index?: number;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  canUpdate: boolean;
  canDelete: boolean;
}) => {
  const tags = clientTags(client);
  const property = propertyLines(client);
  const insights = getClientInsights(client);
  return (
    <Card
      as="article"
      className={cn("co-card cdir-card", isSelected && "hl")}
      style={{ "--i": index, "--lc": TONE_COLOR[CLIENT_STATUS_TONE[client.status] || "muted"] }}
      onClick={onView}
    >
      <div className="cdir-card-art">
        <img src={houseFor(index)} alt="" loading="lazy" />
        <span onClick={(e) => e.stopPropagation()} className="cdir-card-check">
          <TCheckbox checked={isSelected} onChange={() => onSelect(!isSelected)} label={`Select ${client.clientName}`} />
        </span>
        <Chip tone={CLIENT_STATUS_TONE[client.status] || "muted"} dot className="cdir-card-status">
          {client.status}
        </Chip>
      </div>
      <div className="co-top">
        <ClientAvatar client={client} size={42} />
        <div className="co-name">
          <h4>{client.clientName}</h4>
          <small>{[client.companyName && client.clientType === "Business" ? client.companyName : null, client.clientType].filter(Boolean).join(" · ")}</small>
        </div>
        <span onClick={(e) => e.stopPropagation()} className="cdir-card-acts">
          <button
            type="button"
            className={cn("icon-btn sm cdir-fav", client.isFavorite && "on")}
            onClick={onToggleFavorite}
            aria-label={client.isFavorite ? `Remove ${client.clientName} from favorites` : `Add ${client.clientName} to favorites`}
          >
            <TplIcon name="star" size={15} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="icon-btn sm">
                <span className="sr-only">More actions for {client.clientName}</span>
                <TplIcon name="dotsV" size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem className="rounded-md" onClick={onView}>
                <Eye size={14} className="mr-2" />
                View Details
              </DropdownMenuItem>
              {canUpdate ? (
                <DropdownMenuItem className="rounded-md" onClick={onEdit}>
                  <Pencil size={14} className="mr-2" />
                  Edit
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="rounded-md text-destructive focus:text-destructive" onClick={onDelete}>
                    <Trash2 size={14} className="mr-2" />
                    Delete
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </div>
      <p className="cdir-card-addr">
        <TplIcon name="pin" size={14} />
        <span>
          {property.line}
          {property.area ? `, ${property.area}` : ""}
        </span>
      </p>
      {client.clientCategory || tags.length || insights.length ? (
        <div className="cdir-tags wrap">
          {client.clientCategory ? <Chip tone={CATEGORY_TONE[client.clientCategory] || "muted"}>{client.clientCategory}</Chip> : null}
          {tags.slice(0, 3).map((tag) => (
            <Chip key={tag} tone="muted">
              {tag}
            </Chip>
          ))}
          {insights.map((type) => (
            <AiInsightBadge key={type} type={type} />
          ))}
        </div>
      ) : null}
      <dl className="co-stats">
        <div>
          <dt>Revenue</dt>
          <dd>{formatCurrency(client.totalRevenue)}</dd>
        </div>
        <div>
          <dt>Balance</dt>
          <dd className={(client.outstandingBalance || 0) > 0 ? "cdir-due" : "cdir-paid"}>{formatCurrency(client.outstandingBalance)}</dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd>{client.phone || "-"}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd title={client.primaryEmail}>{client.primaryEmail || "-"}</dd>
        </div>
      </dl>
    </Card>
  );
};

const MobileClientCard = forwardRef<HTMLDivElement, {
  client: Client;
  index?: number;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onDelete: () => void;
  canDelete: boolean;
}>(({
  client,
  index = 0,
  isSelected,
  onSelect,
  onView,
  onDelete,
  canDelete,
}, ref) => {
  const property = propertyLines(client);
  const content = (
    <article className={cn("card cdir-mcard", isSelected && "sel")} onClick={onView}>
      <div className="cdir-mcard-top">
        <PropertyThumb index={index} size="lg" />
        <div className="cdir-mcard-name">
          <strong>{client.clientName}</strong>
          <small>{client.companyName || client.clientType}</small>
          <small className="cdir-mcard-addr">
            <TplIcon name="pin" size={12} />
            {property.line}
          </small>
        </div>
        <div className="cdir-mcard-chips">
          {isSelected ? <Chip tone="accent">Selected</Chip> : null}
          <Chip tone={CLIENT_STATUS_TONE[client.status] || "muted"} dot>
            {client.status}
          </Chip>
        </div>
      </div>
      <dl className="cdir-mcard-stats">
        <div>
          <dt>Revenue</dt>
          <dd>{formatCurrency(client.totalRevenue)}</dd>
        </div>
        <div>
          <dt>Outstanding</dt>
          <dd className={(client.outstandingBalance || 0) > 0 ? "cdir-due" : "cdir-paid"}>{formatCurrency(client.outstandingBalance)}</dd>
        </div>
      </dl>
    </article>
  );

  return (
    <div ref={ref}>
      {canDelete ? (
        <SwipeActionCard
          onView={onView}
          onDelete={onDelete}
          onLongPress={() => onSelect(!isSelected)}
          className="cdir-swipe"
        >
          {content}
        </SwipeActionCard>
      ) : content}
    </div>
  );
});
MobileClientCard.displayName = "MobileClientCard";

// ============================================
// MAIN COMPONENT
// ============================================

const ClientListPage = () => {
  const profile = useWorkspaceProfile();
  const location = useLocation();
  const isDemo = location.pathname.startsWith("/demo/");
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile, isTablet } = useIsMobile();
  const canCreateClients = useCanPerformAction("clients", "create");
  const canUpdateClients = useCanPerformAction("clients", "update");
  const canDeleteClients = useCanPerformAction("clients", "delete");
  const importInputRef = useRef<HTMLInputElement>(null);

  const showPermissionDenied = (description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  };

  // State
  const [clients, setClients] = useState<Client[]>([]);
  const [leadSources, setLeadSources] = useState<ClientLeadSource[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [revenueGrowth, setRevenueGrowth] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedClients, setSelectedClients] = useState<Array<Client["id"]>>(
    []
  );
  const [columns, setColumns] = useState<ColumnConfig[]>(defaultColumns);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  // Filters
  const [filters, setFilters] = useState<FilterState>({
    status: "all",
    owner: "all",
    category: "all",
    dateRange: "all",
  });
  const [showFilters, setShowFilters] = useState(false);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dialogs
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);

  // Quick View
  const [quickViewClient, setQuickViewClient] = useState<Client | null>(null);

  // ============================================
  // EFFECTS
  // ============================================

  useEffect(() => {
    fetchClients();
    void fetchReferenceMetrics();
  }, []);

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

  useEffect(() => {
    if (isMobile && showFilters) {
      setShowFilters(false);
    }
  }, [isMobile, showFilters]);

  // ============================================
  // API CALLS
  // ============================================

  const fetchClients = async () => {
    setIsLoading(true);
    try {
      const clientsData = await getClients() as any[];

      const enrichedData = clientsData.map((client: any) => {
        const mappedClient = mapClientFromApi(client);
        return {
          ...mappedClient,
          totalRevenue: mappedClient.totalRevenue || 0,
          isFavorite: false,
        };
      });
      setClients(enrichedData);
      setLoadError(null);
    } catch (error: any) {
      console.error("Network error:", error);
      setLoadError(error.response?.data?.message || "Could not connect to server");
      toast({
        title: "Error",
        description: error.response?.data?.message || "Could not connect to server",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchReferenceMetrics = async () => {
    // Each loader runs inside a promise so one that throws before returning
    // a promise is reported as a rejected result instead of escaping the page.
    const settle = <T,>(load: () => Promise<T>) => Promise.resolve().then(load);
    const [sourceResult, paymentResult, revenueResult] = await Promise.allSettled([
      settle(() => getLeadSources()),
      settle(() => getPayments({ page: 1, limit: 100 })),
      settle(() => getRevenueReport()),
    ]);
    if (sourceResult.status === "fulfilled") {
      setLeadSources(sourceResult.value.map((item) => ({
        id: item.id,
        name: String(item.name || ""),
        totalLeads: Number(item.totalLeads || 0),
        convertedLeads: Number(item.convertedLeads || 0),
      })));
    }
    if (paymentResult.status === "fulfilled") setPayments(paymentResult.value.data);
    if (revenueResult.status === "fulfilled") {
      const growth = Number((revenueResult.value as Record<string, unknown>).growth);
      setRevenueGrowth(Number.isFinite(growth) ? growth : null);
    }
  };

  const handleDeleteClient = async () => {
    if (!canDeleteClients) {
      showPermissionDenied("You no longer have permission to delete clients.");
      return;
    }

    if (!clientToDelete) return;

    setIsDeleting(true);
    try {
      await deleteClient(clientToDelete.id);
      setClients((prev) => prev.filter((c) => c.id !== clientToDelete.id));
      toast({
        title: "Deleted",
        description: `${clientToDelete.clientName} has been deleted.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to delete client",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setClientToDelete(null);
    }
  };

  const handleBulkDelete = async () => {
    if (!canDeleteClients) {
      showPermissionDenied("You no longer have permission to delete clients.");
      return;
    }

    setIsDeleting(true);
    try {
      await Promise.all(
        selectedClients.map((id) => deleteClient(id))
      );

      setClients((prev) => prev.filter((c) => !selectedClients.includes(c.id)));
      setSelectedClients([]);
      toast({
        title: "Deleted",
        description: `${selectedClients.length} clients have been deleted.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to delete some clients",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setBulkDeleteDialogOpen(false);
    }
  };

  // ============================================
  // FILTERING & SORTING
  // ============================================

  const filteredClients = useMemo(() => {
    let result = [...clients];

    // Search
    if (searchTerm) {
      const term = searchTerm.trim().toLowerCase();
      result = result.filter(
        (c) =>
          c.clientName.toLowerCase().includes(term) ||
          c.primaryEmail.toLowerCase().includes(term) ||
          c.assignedOwner?.toLowerCase().includes(term) ||
          c.tags?.toLowerCase().includes(term)
      );
    }

    // Status Filter
    if (filters.status !== "all") {
      result = result.filter((c) => c.status === filters.status);
    }

    // Category Filter
    if (filters.category !== "all") {
      result = result.filter((c) => getDisplayCategory(c) === filters.category);
    }

    if (filters.owner !== "all") {
      result = result.filter((c) => c.assignedOwner === filters.owner);
    }

    // Sorting
    if (sortConfig) {
      result.sort((a, b) => {
        const aVal = a[sortConfig.key as keyof Client] || "";
        const bVal = b[sortConfig.key as keyof Client] || "";

        if (typeof aVal === "number" && typeof bVal === "number") {
          return sortConfig.direction === "asc" ? aVal - bVal : bVal - aVal;
        }

        return sortConfig.direction === "asc"
          ? String(aVal).localeCompare(String(bVal))
          : String(bVal).localeCompare(String(aVal));
      });
    }

    return result;
  }, [clients, searchTerm, filters, sortConfig]);

  // Pagination
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filters, pageSize]);

  const totalPages = Math.ceil(filteredClients.length / pageSize);
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const responsiveColumns = useMemo(() => {
    if (!isTablet) return columns;
    const allowed = new Set([
      "clientName",
      "assignedOwner",
      "totalRevenue",
      "outstandingBalance",
      "status",
    ]);
    return columns.map((column) => ({
      ...column,
      visible: column.visible && allowed.has(column.key),
    }));
  }, [columns, isTablet]);

  // Stats
  const stats = useMemo(() => {
    const active = clients.filter((c) => c.status === "Active").length;
    const totalRevenue = clients.reduce((sum, c) => sum + (c.totalRevenue || 0), 0);
    const totalOutstanding = clients.reduce((sum, c) => sum + (c.outstandingBalance || 0), 0);
    const newThisMonth = clients.filter((c) => {
      if (!c.createdAt) return false;
      const created = new Date(c.createdAt);
      const now = new Date();
      return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
    }).length;

    return { total: clients.length, active, totalRevenue, totalOutstanding, newThisMonth };
  }, [clients]);

  const conversionRate = useMemo(() => {
    const leads = leadSources.reduce((sum, source) => sum + source.totalLeads, 0);
    const converted = leadSources.reduce((sum, source) => sum + source.convertedLeads, 0);
    return leads > 0 ? Math.round(converted / leads * 100) : 0;
  }, [leadSources]);
  const clientGrowth = useMemo(() => {
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const before = clients.filter((client) => client.createdAt && new Date(client.createdAt) < startOfMonth).length;
    return before > 0 ? Math.round(((clients.length - before) / before) * 100) : null;
  }, [clients]);

  // Unique owners for filter
  const uniqueOwners = useMemo(() => {
    const owners = new Set(clients.map((c) => c.assignedOwner).filter(Boolean));
    return Array.from(owners);
  }, [clients]);
  const categoryOptions = useMemo(() => [
    { value: "all", label: "All Categories" },
    ...Array.from(new Set(clients.map(getDisplayCategory).filter(Boolean))).sort().map((category) => ({ value: category, label: category })),
  ], [clients]);

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: fetchClients,
  });

  // ============================================
  // HANDLERS
  // ============================================

  const handleSort = (key: string) => {
    setSortConfig((prev) => {
      if (prev?.key === key) {
        return prev.direction === "asc"
          ? { key, direction: "desc" }
          : null;
      }
      return { key, direction: "asc" };
    });
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedClients(paginatedClients.map((c) => c.id));
    } else {
      setSelectedClients([]);
    }
  };

  const handleSelectClient = (id: Client["id"], checked: boolean) => {
    if (checked) {
      setSelectedClients((prev) => [...prev, id]);
    } else {
      setSelectedClients((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleToggleFavorite = (id: Client["id"]) => {
    setClients((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, isFavorite: !c.isFavorite } : c
      )
    );
  };

  const handleExport = () => {
    const columns: Array<{ label: string; key: keyof Client }> = [
      { label: "Client", key: "clientName" },
      { label: "Company", key: "companyName" },
      { label: "Contact", key: "primaryContactName" },
      { label: "Email", key: "primaryEmail" },
      { label: "Phone", key: "phone" },
      { label: "Type", key: "clientType" },
      { label: "Address", key: "address" },
      { label: "City", key: "city" },
      { label: "Status", key: "status" },
      { label: "Owner", key: "assignedOwner" },
      { label: "Category", key: "clientCategory" },
      { label: "Tags", key: "tags" },
      { label: "Outstanding Balance", key: "outstandingBalance" },
      { label: "Total Revenue", key: "totalRevenue" },
    ];
    const csvCell = (value: unknown) => {
      const text = String(value ?? "");
      const safeText = typeof value === "string" && (/^\s*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) ? `'${text}` : text;
      return `"${safeText.replace(/"/g, '""')}"`;
    };
    const csv = [
      columns.map(({ label }) => csvCell(label)).join(","),
      ...filteredClients.map((client) => columns.map(({ key }) => csvCell(client[key])).join(",")),
    ].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clients.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({
      title: "Exported",
      description: `${filteredClients.length} clients exported to CSV.`,
    });
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!canCreateClients) {
      showPermissionDenied("You do not have permission to create clients.");
      return;
    }
    let imported = 0;
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a CSV smaller than 1 MB.");
      const [header, ...rows] = parseClientCsv(await file.text());
      if (!header || !rows.length || rows.length > 100) throw new Error("CSV must contain 1 to 100 client rows.");
      const columns = header.map((value) => value.trim().toLowerCase());
      const field = (row: string[], label: string) => (row[columns.indexOf(label)] || "").trim();
      if (!columns.includes("client") || !columns.includes("email") || !columns.includes("phone")) {
        throw new Error("CSV needs Client, Email, and Phone columns. You can use an exported client CSV as a template.");
      }
      const existingEmails = new Set(clients.map((client) => client.primaryEmail?.toLowerCase()).filter(Boolean));
      const candidates = rows.map((row, index) => {
        const name = field(row, "client");
        const email = field(row, "email").toLowerCase();
        const phone = field(row, "phone");
        const type = field(row, "type").toUpperCase();
        const contact = field(row, "contact") === "-" ? "" : field(row, "contact");
        const status = field(row, "status").toUpperCase();
        if (!name) throw new Error(`Row ${index + 2}: Client name is required.`);
        const validationError = getEmailAddressError(email, "Email", { required: true })
          || getCanadianPhoneError(phone, "Phone", { required: true })
          || getPersonNameError(contact, "Contact name");
        if (validationError) throw new Error(`Row ${index + 2}: ${validationError}`);
        if (type && !["BUSINESS", "INDIVIDUAL"].includes(type)) throw new Error(`Row ${index + 2}: Type must be Business or Individual.`);
        if (type === "INDIVIDUAL") {
          const nameError = getPersonNameError(name, "Client name", { required: true });
          if (nameError) throw new Error(`Row ${index + 2}: ${nameError}`);
        }
        if (status && !["ACTIVE", "INACTIVE"].includes(status)) throw new Error(`Row ${index + 2}: Status must be Active or Inactive.`);
        return { name, email, phone, type: type || "BUSINESS", company: field(row, "company"), contact, city: field(row, "city"), status: status || "ACTIVE" };
      });
      setIsImporting(true);
      let skipped = 0;
      for (const candidate of candidates) {
        if (existingEmails.has(candidate.email)) { skipped += 1; continue; }
        await createClient({
          clientName: candidate.name,
          clientType: candidate.type,
          companyName: candidate.company || null,
          primaryEmail: candidate.email,
          primaryPhone: candidate.phone,
          status: candidate.status,
          contactName: candidate.contact || null,
          city: candidate.city || null,
          country: "Canada",
          currency: "CAD",
        });
        existingEmails.add(candidate.email);
        imported += 1;
      }
      await fetchClients();
      toast({ title: "Import complete", description: `${imported} clients imported${skipped ? `, ${skipped} duplicates skipped` : ""}.` });
    } catch (error) {
      if (imported) await fetchClients();
      toast({ title: "Import failed", description: `${error instanceof Error ? error.message : "Could not import clients."}${imported ? ` ${imported} rows were imported before the error.` : ""}`, variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const clearFilters = () => {
    setFilters({
      status: "all",
      owner: "all",
      category: "all",
      dateRange: "all",
    });
    setSearchTerm("");
  };

  const activeFiltersCount = Object.values(filters).filter((v) => v !== "all").length;

  // ============================================
  // RENDER
  // ============================================

  const openDeleteClient = (client: Client) => {
    setClientToDelete(client);
    setDeleteDialogOpen(true);
  };
  const visibleColumns = responsiveColumns.filter((c) => c.visible);
  const allOnPageSelected = paginatedClients.length > 0 && paginatedClients.every((c) => selectedClients.includes(c.id));
  const someOnPageSelected = paginatedClients.some((c) => selectedClients.includes(c.id));
  const pageOffset = (currentPage - 1) * pageSize;

  const statusSelect = (className: string) => (
    <Select value={filters.status} onValueChange={(val) => setFilters({ ...filters, status: val })}>
      <SelectTrigger className={className} aria-label="Filter by status">
        <SelectValue placeholder="Status" />
      </SelectTrigger>
      <SelectContent className="rounded-md">
        {statusOptions.map((opt) => (
          <SelectItem key={opt.value} value={opt.value} className="rounded-md">
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const categorySelect = (className: string) => (
    <Select value={filters.category} onValueChange={(val) => setFilters({ ...filters, category: val })}>
      <SelectTrigger className={className} aria-label="Filter by category">
        <SelectValue placeholder="Category" />
      </SelectTrigger>
      <SelectContent className="rounded-md">
        {categoryOptions.map((opt) => (
          <SelectItem key={opt.value} value={opt.value} className="rounded-md">
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const ownerSelect = (className: string) => (
    <Select value={filters.owner} onValueChange={(val) => setFilters({ ...filters, owner: val })}>
      <SelectTrigger className={className} aria-label="Filter by owner">
        <SelectValue placeholder="Owner" />
      </SelectTrigger>
      <SelectContent className="rounded-md">
        <SelectItem value="all">All Owners</SelectItem>
        {uniqueOwners.map((owner) => (
          <SelectItem key={owner} value={owner || "all"}>
            {owner}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <TplPage
      root="lp-page cdir-page"
      testId="client-directory-page"
      onTouchStart={handlers.onTouchStart}
      onTouchMove={handlers.onTouchMove}
      onTouchEnd={handlers.onTouchEnd}
    >
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <input ref={importInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void handleImport(event)} />

      <PageHead
        eyebrow={<span title={profile.role}>Homeowners &amp; property accounts</span>}
        title="Client Directory"
        sub={`Manage your client relationships. You have ${stats.total} clients in your database.`}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="btn outline">
              <TplIcon name="download" size={16} /> Export <TplIcon name="chevDown" size={14} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="rounded-md">
            <DropdownMenuItem onClick={handleExport} className="rounded-md">
              <TplIcon name="file" size={14} className="mr-2" />
              Export as CSV
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {canCreateClients ? (
          <button
            type="button"
            className="btn outline"
            disabled={isImporting}
            onClick={() => importInputRef.current?.click()}
          >
            {isImporting ? <Loader2 size={16} className="animate-spin" /> : <TplIcon name="upload" size={16} />}
            {isImporting ? "Importing..." : "Import"}
          </button>
        ) : null}
      </PageHead>

      {isOffline && clients.length > 0 ? <TplNotice>You&apos;re offline. Showing the latest loaded client data.</TplNotice> : null}

      {/* Stats Cards */}
      <section className="dk-row client-directory-stats cdir-kpis">
        <StatCard
          title="Total Clients"
          value={stats.total}
          growth={isDemo ? 12 : clientGrowth}
          growthTitle={isDemo ? "Reference sample trend" : undefined}
          subtitle="All registered clients"
          icon="users"
          color="var(--accent)"
          delay={0}
        />
        <StatCard
          title="Active Clients"
          value={stats.active}
          growth={isDemo ? 8 : clientGrowth}
          growthTitle={isDemo ? "Reference sample trend" : undefined}
          subtitle={`${stats.total ? Math.round((stats.active / stats.total) * 100) : 0}% of total`}
          icon="checkCircle"
          color="var(--green)"
          delay={70}
        />
        <StatCard
          title="Total Revenue"
          value={formatCurrency(stats.totalRevenue)}
          growth={isDemo ? 15 : revenueGrowth}
          growthTitle={isDemo ? "Reference sample trend" : undefined}
          subtitle="Lifetime earnings"
          icon="dollar"
          color="var(--amber)"
          delay={140}
        />
        <StatCard
          title="Outstanding"
          value={formatCurrency(stats.totalOutstanding)}
          growth={isDemo ? -5 : null}
          growthTitle={isDemo ? "Reference sample trend" : undefined}
          subtitle="Pending payments"
          icon="receipt"
          color="var(--red)"
          delay={210}
        />
        <StatCard
          title="Revenue Generated"
          value={formatCurrency(stats.totalRevenue)}
          subtitle="Total attributed"
          icon="trend"
          color="var(--teal)"
          delay={280}
        />
        <StatCard
          title="Conversion Rate"
          value={`${conversionRate}%`}
          subtitle="Avg rate"
          icon="target"
          color="var(--blue)"
          delay={350}
        />
      </section>

      <ClientAnalyticsSummary clients={clients} leadSources={leadSources} payments={payments} />

      <Card className="ct-table-card client-directory-results" id="client-directory-results" d={300}>
        <div className="toolbar cdir-toolbar">
          <label className="search-input">
            <TplIcon name="search" size={17} />
            <input
              placeholder="Search clients..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search clients"
            />
            {searchTerm ? (
              <button type="button" onClick={() => setSearchTerm("")} aria-label="Clear search">
                <TplIcon name="close" size={14} stroke={2.2} />
              </button>
            ) : null}
          </label>
          {isMobile ? (
            <>
              <span className="grow" />
              <button type="button" className="btn outline cdir-filter-btn" onClick={() => setIsFilterDrawerOpen(true)}>
                <TplIcon name="filter" size={16} /> Filters
                {activeFiltersCount > 0 ? <Chip tone="accent">{activeFiltersCount}</Chip> : null}
              </button>
            </>
          ) : (
            <>
              {statusSelect("cdir-select")}
              {categorySelect("cdir-select")}
              {ownerSelect("cdir-select")}
              <span className="grow" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="icon-btn" aria-label="Toggle columns" title="Columns">
                    <TplIcon name="sliders" size={17} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-md">
                  <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
                  {columns.map((col) => (
                    <DropdownMenuCheckboxItem
                      key={col.key}
                      checked={col.visible}
                      onCheckedChange={(checked) => {
                        setColumns((prev) => prev.map((c) => (c.key === col.key ? { ...c, visible: checked } : c)));
                      }}
                      className="rounded-md"
                    >
                      {col.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Segmented
                size="sm"
                iconOnly
                label="Client view"
                value={viewMode}
                onChange={(value: "table" | "grid") => setViewMode(value)}
                items={[
                  { value: "table", label: "List view", icon: "list" },
                  { value: "grid", label: "Grid view", icon: "grid" },
                ]}
              />
            </>
          )}
          <button type="button" className="icon-btn" onClick={fetchClients} disabled={isLoading} aria-label="Refresh clients" title="Refresh">
            <TplIcon name="refresh" size={17} className={isLoading ? "animate-spin" : undefined} />
          </button>
        </div>

        {/* Active Filter Chips */}
        {activeFiltersCount > 0 || searchTerm ? (
          <div className="lp-chips">
            {searchTerm ? (
              <button type="button" className="filter-chip" onClick={() => setSearchTerm("")}>
                Search: &quot;{searchTerm}&quot; <TplIcon name="close" size={12} />
              </button>
            ) : null}
            {filters.status !== "all" ? (
              <button type="button" className="filter-chip" onClick={() => setFilters({ ...filters, status: "all" })}>
                Status: {filters.status} <TplIcon name="close" size={12} />
              </button>
            ) : null}
            {filters.category !== "all" ? (
              <button type="button" className="filter-chip" onClick={() => setFilters({ ...filters, category: "all" })}>
                Category: {filters.category} <TplIcon name="close" size={12} />
              </button>
            ) : null}
            {filters.owner !== "all" ? (
              <button type="button" className="filter-chip" onClick={() => setFilters({ ...filters, owner: "all" })}>
                Owner: {filters.owner} <TplIcon name="close" size={12} />
              </button>
            ) : null}
            <button type="button" className="link-btn" onClick={clearFilters}>
              Clear
            </button>
          </div>
        ) : null}

        {selectedClients.length > 0 ? (
          <div className="bulkbar">
            <span>
              <b>{selectedClients.length}</b> selected
            </span>
            <span className="grow" />
            {canDeleteClients ? (
              <button type="button" className="btn sm soft cdir-danger" onClick={() => setBulkDeleteDialogOpen(true)}>
                <TplIcon name="trash" size={15} /> Delete
              </button>
            ) : null}
            <button type="button" className="icon-btn sm" onClick={() => setSelectedClients([])} aria-label="Clear selection">
              <TplIcon name="close" size={15} />
            </button>
          </div>
        ) : null}

        {isLoading ? (
          <TplLoading rows={isMobile ? 4 : 5} />
        ) : loadError ? (
          <TplError title="Couldn't load clients" body={loadError} onRetry={fetchClients} />
        ) : isOffline && clients.length === 0 ? (
          <Empty icon="refresh" title="You're offline" body="Reconnect to the internet to load your latest client records." />
        ) : filteredClients.length === 0 ? (
          <Empty
            icon="users"
            title="No clients found"
            body={searchTerm || activeFiltersCount > 0 ? "Try adjusting your filters" : "Get started by adding your first client"}
            action={!(searchTerm || activeFiltersCount > 0) && !canCreateClients ? undefined : (
              <button
                type="button"
                className="btn accent sm"
                onClick={() =>
                  searchTerm || activeFiltersCount > 0
                    ? clearFilters()
                    : canCreateClients
                      ? navigate("/client-list/add")
                      : showPermissionDenied("You no longer have permission to create clients.")
                }
              >
                {searchTerm || activeFiltersCount > 0 ? (
                  <>
                    <TplIcon name="close" size={15} /> Clear Filters
                  </>
                ) : (
                  <>
                    <TplIcon name="plus" size={15} /> Add Client
                  </>
                )}
              </button>
            )}
          />
        ) : isMobile ? (
          <div className="cdir-mlist">
            <AnimatePresence mode="sync">
              {paginatedClients.map((client, index) => (
                <MobileClientCard
                  key={client.id}
                  client={client}
                  index={pageOffset + index}
                  isSelected={selectedClients.includes(client.id)}
                  onSelect={(checked) => handleSelectClient(client.id, checked)}
                  onView={() => navigate(`/client-list/${client.id}`)}
                  onDelete={() => openDeleteClient(client)}
                  canDelete={canDeleteClients}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : viewMode === "table" ? (
          <div className="table-wrap responsive-table">
            <table className="table ct-table cdir-table">
              <thead>
                <tr>
                  <th className="th-check">
                    <TCheckbox
                      checked={allOnPageSelected}
                      mixed={someOnPageSelected && !allOnPageSelected}
                      onChange={() => handleSelectAll(!allOnPageSelected)}
                      label="Select all clients on this page"
                    />
                  </th>
                  <th className="th-check" aria-label="Favorite">
                    <TplIcon name="star" size={14} />
                  </th>
                  {visibleColumns.map((col) => (
                    <th key={col.key} className={["outstandingBalance", "totalRevenue"].includes(col.key) ? "num" : undefined}>
                      {col.sortable ? (
                        <button type="button" className={cn("th-sort", sortConfig?.key === col.key && "on")} onClick={() => handleSort(col.key)}>
                          {col.label}
                          <TplIcon name={sortConfig?.key === col.key ? (sortConfig.direction === "asc" ? "arrowUp" : "arrowDown") : "sort"} size={12} />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                  <th className="td-menu">Actions</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence mode="sync">
                  {paginatedClients.map((client, index) => (
                    <ClientRow
                      key={client.id}
                      index={pageOffset + index}
                      client={client}
                      isSelected={selectedClients.includes(client.id)}
                      onSelect={(checked) => handleSelectClient(client.id, checked)}
                      onView={() => navigate(`/client-list/${client.id}`)}
                      onEdit={() => navigate(`/client-list/${client.id}/edit`)}
                      onDelete={() => openDeleteClient(client)}
                      onToggleFavorite={() => handleToggleFavorite(client.id)}
                      columns={responsiveColumns}
                      canUpdate={canUpdateClients}
                      canDelete={canDeleteClients}
                      onEditUnavailable={() => showPermissionDenied("Sign in with client edit access to change this record.")}
                    />
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="co-grid cdir-grid">
            <AnimatePresence mode="sync">
              {paginatedClients.map((client, index) => (
                <ClientCard
                  key={client.id}
                  index={pageOffset + index}
                  client={client}
                  isSelected={selectedClients.includes(client.id)}
                  onSelect={(checked) => handleSelectClient(client.id, checked)}
                  onView={() => navigate(`/client-list/${client.id}`)}
                  onEdit={() => navigate(`/client-list/${client.id}/edit`)}
                  onDelete={() => openDeleteClient(client)}
                  onToggleFavorite={() => handleToggleFavorite(client.id)}
                  canUpdate={canUpdateClients}
                  canDelete={canDeleteClients}
                />
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Pagination */}
        {filteredClients.length > 0 ? (
          <TplPager
            page={currentPage}
            pages={Math.max(1, totalPages)}
            onPage={setCurrentPage}
            summary={
              <span className="cdir-pager-sum">
                <span>
                  Showing <b>{pageOffset + 1}</b> to <b>{Math.min(currentPage * pageSize, filteredClients.length)}</b> of <b>{filteredClients.length}</b> results
                </span>
                {!isMobile ? (
                  <Select
                    value={String(pageSize)}
                    onValueChange={(val) => {
                      setPageSize(Number(val));
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="cdir-select sm" aria-label="Rows per page">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {[10, 25, 50, 100].map((size) => (
                        <SelectItem key={size} value={String(size)} className="rounded-md">
                          {size} / page
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </span>
            }
          />
        ) : null}
      </Card>

      {isMobile ? (
        <Drawer open={isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
          <DrawerContent className="max-h-[85vh] rounded-t-[24px] border-none bg-card px-0">
            <DrawerHeader className="px-5 pb-2 text-left">
              <DrawerTitle className="text-foreground">Filter Clients</DrawerTitle>
              <DrawerDescription>Refine the client list without leaving the page.</DrawerDescription>
            </DrawerHeader>
            <div className="space-y-4 overflow-y-auto px-5 pb-6">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-muted-foreground">Status</Label>
                {statusSelect("h-11 rounded-xl")}
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-muted-foreground">Category</Label>
                {categorySelect("h-11 rounded-xl")}
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium text-muted-foreground">Owner</Label>
                {ownerSelect("h-11 rounded-xl")}
              </div>
            </div>
            <DrawerFooter className="border-t border-border px-5 pb-6 pt-4">
              <Button onClick={() => setIsFilterDrawerOpen(false)} className="h-11 rounded-xl">
                Apply Filters
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  clearFilters();
                  setIsFilterDrawerOpen(false);
                }}
                className="h-11 rounded-xl"
              >
                Clear Filters
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      ) : null}

      {/* ============================================ */}
      {/* DELETE CONFIRMATION DIALOG */}
      {/* ============================================ */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
              <Trash2 className="h-6 w-6 text-destructive" />
            </div>
            <AlertDialogTitle className="text-xl font-bold text-foreground">Delete Client</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              Are you sure you want to delete <span className="font-semibold text-foreground">{clientToDelete?.clientName}</span>? This action cannot be undone and will permanently remove all associated data including invoices, projects, and contacts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3">
            <AlertDialogCancel disabled={isDeleting} className="rounded-xl">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteClient} disabled={isDeleting} className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete Client
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ============================================ */}
      {/* BULK DELETE DIALOG */}
      {/* ============================================ */}
      <AlertDialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
              <Trash2 className="h-6 w-6 text-destructive" />
            </div>
            <AlertDialogTitle className="text-xl font-bold text-foreground">Delete {selectedClients.length} Clients</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              Are you sure you want to delete <span className="font-semibold text-foreground">{selectedClients.length} clients</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3">
            <AlertDialogCancel disabled={isDeleting} className="rounded-xl">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} disabled={isDeleting} className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete All
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ============================================ */}
      {/* QUICK VIEW DIALOG */}
      {/* ============================================ */}
      <Dialog
        open={!!quickViewClient}
        onOpenChange={() => setQuickViewClient(null)}
      >
        <DialogContent className="zf-dialog sm:max-w-[880px] p-0 overflow-hidden">
          {quickViewClient && (
            <div className="zf-split">
              <div className="zf-split-main">
                <div className="zf-header">
                  {quickViewClient.profileImage ? (
                    <img
                      src={quickViewClient.profileImage}
                      alt={quickViewClient.clientName}
                      className="zf-header-avatar"
                    />
                  ) : (
                    <div className="zf-header-icon">
                      <Users size={20} />
                    </div>
                  )}
                  <div className="zf-header-text">
                    <div className="zf-header-title">{quickViewClient.clientName}</div>
                    <div className="zf-header-desc">{quickViewClient.clientType}</div>
                  </div>
                  <div className="zf-header-badges">
                    <span
                      className={cn(
                        "zf-badge",
                        quickViewClient.status === "Active" ? "tone-green" : ""
                      )}
                    >
                      <span className="zf-dot" style={{ backgroundColor: "currentColor" }} />
                      {quickViewClient.status}
                    </span>
                    {quickViewClient.clientCategory && (
                      <span className="zf-badge tone-amber">{quickViewClient.clientCategory}</span>
                    )}
                  </div>
                </div>

                <div className="zf-body">
                  {/* Financial Stats */}
                  <div className="zf-stat-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                    <div className="zf-stat-tile tone-green">
                      <strong>{formatCurrency(quickViewClient.totalRevenue)}</strong>
                      <span>Total Revenue</span>
                    </div>
                    <div
                      className={cn(
                        "zf-stat-tile",
                        (quickViewClient.outstandingBalance || 0) > 0 ? "tone-red" : "tone-green"
                      )}
                    >
                      <strong>{formatCurrency(quickViewClient.outstandingBalance)}</strong>
                      <span>Outstanding Balance</span>
                    </div>
                  </div>

                  {/* Primary Contact */}
                  <div className="zf-detail-row">
                    <span className="zf-detail-chip tone-cyan">
                      <User size={18} />
                    </span>
                    <div className="zf-detail-main">
                      <p className="zf-detail-title">Primary Contact</p>
                      <p className="zf-detail-sub">{quickViewClient.primaryContactName || "-"}</p>
                    </div>
                  </div>

                  {/* Email */}
                  <div className="zf-detail-row">
                    <span className="zf-detail-chip tone-blue">
                      <Mail size={18} />
                    </span>
                    <div className="zf-detail-main">
                      <p className="zf-detail-title">Email</p>
                      <p className="zf-detail-sub">{quickViewClient.primaryEmail}</p>
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="zf-detail-row">
                    <span className="zf-detail-chip tone-green">
                      <Phone size={18} />
                    </span>
                    <div className="zf-detail-main">
                      <p className="zf-detail-title">Phone</p>
                      <p className="zf-detail-sub">{quickViewClient.phone || "-"}</p>
                    </div>
                  </div>

                  {/* Location */}
                  <div className="zf-detail-row">
                    <span className="zf-detail-chip tone-amber">
                      <MapPin size={18} />
                    </span>
                    <div className="zf-detail-main">
                      <p className="zf-detail-title">Location</p>
                      <p className="zf-detail-sub">
                        {quickViewClient.city}
                        {quickViewClient.state && `, ${quickViewClient.state}`}
                      </p>
                    </div>
                  </div>

                  {/* Tags */}
                  {quickViewClient.tags && (
                    <div className="zf-detail-row">
                      <span className="zf-detail-chip">
                        <Tag size={18} />
                      </span>
                      <div className="zf-detail-main">
                        <p className="zf-detail-title">Tags</p>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {quickViewClient.tags.split(",").map((tag, i) => (
                            <span key={i} className="zf-badge">
                              {tag.trim()}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="zf-footer">
                  <button
                    type="button"
                    className="zf-btn zf-btn-primary"
                    onClick={() => {
                      setQuickViewClient(null);
                      navigate(`/client-list/${quickViewClient.id}`);
                    }}
                  >
                    <Eye size={15} />
                    View Full Profile
                  </button>
                  <button
                    type="button"
                    className="zf-btn zf-btn-secondary"
                    onClick={() => {
                      setQuickViewClient(null);
                      navigate(`/client-list/${quickViewClient.id}/edit`);
                    }}
                  >
                    <Pencil size={15} />
                    Edit Client
                  </button>
                </div>
              </div>
              <FormAside
                variant="client"
                title="Client at a glance"
                caption="Contact, revenue and balance in one place"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TplPage>
  );
};

export default ClientListPage;
