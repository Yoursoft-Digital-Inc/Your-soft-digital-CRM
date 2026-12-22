// src/pages/ClientContactList.tsx
import { formatPhoneDisplay } from "@/lib/phone-format";
import { useEffect, useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { FormIllustration } from "@/components/forms/FormIllustration";
import FieldErrorMessage from "@/components/forms/FieldErrorMessage";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NotificationBell } from "@/components/NotificationBell";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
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
import { Label } from "@/components/ui/label";
import { getClients as getClientEntities } from "@/features/clients";
import api from "@/lib/axios";
import {
  getCanadianPhoneError,
  getEmailAddressError,
  getPersonNameError,
  normalizeEmailAddress,
  normalizeWhitespace,
} from "@contracts/contact";
import {
  Bell,
  Plus,
  FileDown,
  Loader2,
  Eye,
  Pencil,
  Trash2,
  Search,
  User,
  Users,
  UserPlus,
  Building2,
  Mail,
  Phone,
  Briefcase,
  MoreHorizontal,
  MoreVertical,
  Filter,
  SlidersHorizontal,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Upload,
  RefreshCw,
  X,
  Sparkles,
  ArrowUpDown,
  Copy,
  ExternalLink,
  MessageSquare,
  Video,
  Calendar,
  Star,
  StarOff,
  Send,
  PhoneCall,
  AtSign,
  Hash,
  Globe,
  Linkedin,
  Twitter,
  CheckCircle2,
  Clock,
  FileText,
  Columns,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { wasPermissionDeniedShown } from "@/services/api/http-client";
import { getStoredEmployee } from "@/features/auth/lib/auth-storage";
import TplIcon from "@/components/planora/tpl/Icon";
import {
  Avatar,
  Card,
  CardHead,
  Checkbox as TCheckbox,
  Chip,
  Drawer as TDrawer,
  Empty,
  Logo,
  Menu,
  MenuItem,
  PageHead,
  Popover,
  SearchInput,
  Segmented,
  Select as TSelect,
} from "@/components/planora/tpl/ui";
import { cx, hueOf } from "@/components/planora/tpl/format";
import { KpiRow, TplNotice, TplPage, TplPager } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import "./client-contacts-planora.css";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  ListCardSkeleton,
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";

// ============================================
// CONFIGURATION
// ============================================

// ============================================
// TYPES
// ============================================

const parseContactsCsv = (content: string): string[][] => {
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

interface Contact {
  id: string;
  type: string;
  clientName: string;
  clientId?: string;
  contactPerson: string;
  designation: string;
  department?: string;
  contactEmail: string;
  contactNo: string;
  mobile?: string;
  linkedin?: string;
  isPrimary?: boolean;
  isFavorite?: boolean;
  lastContacted?: string;
  notes?: string;
  avatar?: string;
}

interface ColumnConfig {
  key: string;
  label: string;
  visible: boolean;
  sortable: boolean;
}

// ============================================
// CONSTANTS
// ============================================

const defaultColumns: ColumnConfig[] = [
  { key: "contactPerson", label: "Contact", visible: true, sortable: true },
  { key: "clientName", label: "Company", visible: true, sortable: true },
  { key: "designation", label: "Role", visible: true, sortable: true },
  { key: "contactEmail", label: "Email", visible: true, sortable: true },
  { key: "contactNo", label: "Phone", visible: true, sortable: false },
  { key: "lastContacted", label: "Last updated", visible: true, sortable: true },
  { key: "type", label: "Type", visible: true, sortable: true },
];

const typeOptions = [
  { value: "all", label: "All Types" },
  { value: "Client", label: "Client" },
  { value: "Lead", label: "Lead" },
  { value: "Partner", label: "Partner" },
  { value: "Vendor", label: "Vendor" },
];

// ============================================
// UTILITY FUNCTIONS
// ============================================

const getInitials = (name: string) => {
  if (!name) return "??";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

/** The API stores CLIENT / LEAD; the page filters and the edit form use title case. */
const toContactTypeLabel = (type?: string | null) => {
  const value = String(type || "").trim();
  if (!value) return "Client";
  const upper = value.toUpperCase();
  const known = typeOptions.find((option) => option.value.toUpperCase() === upper && option.value !== "all");
  return known ? known.value : value;
};

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"} ago`;

// Favourites are a personal list, kept per signed-in employee in this browser
// (contacts have no favourite column); before, the star reset on every load.
const contactFavoritesKey = () => `zodo:contact-favorites:${getStoredEmployee()?.id || "me"}`;
export const readFavoriteContactIds = (): Set<string> => {
  try {
    const ids = JSON.parse(localStorage.getItem(contactFavoritesKey()) || "[]");
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch {
    return new Set();
  }
};
const writeFavoriteContactIds = (ids: Set<string>) => {
  try {
    localStorage.setItem(contactFavoritesKey(), JSON.stringify([...ids]));
  } catch {
    // Storage full or blocked: the star still toggles for this visit.
  }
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
  if (diffInDays < 7) return plural(diffInDays, "day");
  if (diffInDays < 30) return plural(Math.floor(diffInDays / 7), "week");
  if (diffInDays < 365) return plural(Math.floor(diffInDays / 30), "month");
  return plural(Math.floor(diffInDays / 365), "year");
};

const getTypeColor = (type: string) => {
  const colors: Record<string, { bg: string; text: string; dot: string }> = {
    Client: { bg: "bg-primary/10", text: "text-primary", dot: "bg-primary" },
    Lead: { bg: "bg-warning/10", text: "text-warning-ink", dot: "bg-warning" },
    Partner: { bg: "bg-purple-500/10", text: "text-purple-500", dot: "bg-purple-500" },
    Vendor: { bg: "bg-primary/10", text: "text-blue-500", dot: "bg-primary" },
  };
  return colors[type] || colors.Client;
};


// ============================================
// TEMPLATE HELPERS (Planora Contacts.jsx)
// ============================================

const TYPE_TONE: Record<string, string> = {
  Client: "green",
  Lead: "amber",
  Partner: "accent",
  Vendor: "blue",
};

const TYPE_COLOR: Record<string, string> = {
  Client: "var(--green)",
  Lead: "var(--amber)",
  Partner: "var(--accent)",
  Vendor: "var(--blue)",
};

/** Roofing reading of the contact types shown under each chip. */
const TYPE_HINT: Record<string, string> = {
  Client: "Homeowner or account contact",
  Lead: "Prospect awaiting an estimate",
  Partner: "Adjuster, agent or referral partner",
  Vendor: "Supplier or subcontractor",
};

/** A contact linked to a client account sits on a property: show the roof thumbnail. */
const hasProperty = (contact: Contact) => Boolean(contact.clientId);

const indexOfId = (id: string) => {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(hash);
};

const houseOf = (contact: Contact) => houseFor(indexOfId(contact.clientId || contact.id));

type ContactActions = {
  onOpen: () => void;
  onViewClient: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onSendEmail: () => void;
  onCall: () => void;
  /** Edit/Delete show only when the role holds contacts.update / contacts.delete. */
  canEdit?: boolean;
  canDelete?: boolean;
};

const contactMenuItems = (contact: Contact, a: ContactActions) => [
  { label: "Open profile", icon: "eye", run: a.onOpen },
  ...(contact.clientId ? [{ label: "Open client account", icon: "home", run: a.onViewClient }] : []),
  ...(a.canEdit !== false ? [{ label: "Edit contact", icon: "edit", run: a.onEdit }] : []),
  { label: contact.isFavorite ? "Remove from favorites" : "Add to favorites", icon: "star", run: a.onToggleFavorite },
  "divider",
  ...(contact.contactEmail ? [{ label: "Send email", icon: "mail", run: a.onSendEmail }] : []),
  ...(contact.contactNo ? [{ label: "Call", icon: "phone", run: a.onCall }] : []),
  ...(a.canDelete !== false ? ["divider", { label: "Delete", icon: "trash", tone: "danger", run: a.onDelete }] : []),
];

const HouseThumb = ({ contact, size = 30 }: { contact: Contact; size?: number }) => (
  <span className="plc-house" style={{ width: size, height: size } as React.CSSProperties} aria-hidden="true">
    <img src={houseOf(contact)} alt="" loading="lazy" />
  </span>
);

// ============================================
// CONTACT ROW COMPONENT (template `.ct-table` row)
// ============================================

const ContactRow = ({
  contact,
  index,
  isSelected,
  onSelect,
  columns,
  ...actions
}: ContactActions & {
  contact: Contact;
  index: number;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  columns: ColumnConfig[];
}) => {
  const visible = (key: string) => columns.some((column) => column.key === key && column.visible);
  return (
    <tr className={cx("click", isSelected && "sel")} style={{ "--i": index } as React.CSSProperties} onClick={actions.onOpen}>
      <td>
        <TCheckbox checked={isSelected} onChange={(on: boolean) => onSelect(on)} label={`Select ${contact.contactPerson || "contact"}`} />
      </td>
      <td className="td-person">
        <div className="person">
          <Avatar name={contact.contactPerson || "?"} hue={hueOf(contact.contactPerson || "?")} size={38} />
          <div>
            <strong>
              {contact.contactPerson || "Unknown"}
              {contact.isPrimary ? (
                <span className="plc-mark accent" data-tip="Primary contact">
                  <TplIcon name="checkCircle" size={14} stroke={2.2} />
                </span>
              ) : null}
            </strong>
            <small>{contact.contactEmail || formatPhoneDisplay(contact.contactNo || contact.mobile) || TYPE_HINT[contact.type] || "—"}</small>
          </div>
        </div>
      </td>
      {visible("clientName") ? (
        <td className="hide-sm">
          {contact.clientName ? (
            <span className="ct-co">
              {hasProperty(contact) ? <HouseThumb contact={contact} /> : <Logo item={{ name: contact.clientName, color: `hsl(${hueOf(contact.clientName)} 60% 55%)` }} size={30} />}
              <span>
                <strong>{contact.clientName}</strong>
                <small>{hasProperty(contact) ? "Linked account" : "Not linked"}</small>
              </span>
            </span>
          ) : (
            <span className="lp-muted">—</span>
          )}
        </td>
      ) : null}
      {visible("designation") ? <td className="hide-md">{contact.designation || <span className="lp-muted">—</span>}</td> : null}
      {visible("contactEmail") ? (
        <td className="hide-md plc-ellipsis">
          {contact.contactEmail ? (
            <a href={`mailto:${contact.contactEmail}`} onClick={(event) => event.stopPropagation()}>
              {contact.contactEmail}
            </a>
          ) : (
            <span className="lp-muted">—</span>
          )}
        </td>
      ) : null}
      {visible("contactNo") ? (
        <td className="hide-md nowrap">
          {contact.contactNo || contact.mobile ? (
            <a href={`tel:${contact.contactNo || contact.mobile}`} onClick={(event) => event.stopPropagation()}>
              {formatPhoneDisplay(contact.contactNo || contact.mobile)}
            </a>
          ) : (
            <span className="lp-muted">—</span>
          )}
        </td>
      ) : null}
      {visible("lastContacted") ? <td className="hide-md nowrap lp-muted">{getRelativeTime(contact.lastContacted)}</td> : null}
      {visible("type") ? (
        <td>
          <Chip tone={TYPE_TONE[contact.type] || "muted"} dot>
            {contact.type}
          </Chip>
        </td>
      ) : null}
      <td className="td-menu" onClick={(event) => event.stopPropagation()}>
        <span className="lp-acts">
          <button
            type="button"
            className={cx("icon-btn sm plc-fav", contact.isFavorite && "on")}
            onClick={actions.onToggleFavorite}
            aria-label={contact.isFavorite ? `Remove ${contact.contactPerson} from favorites` : `Add ${contact.contactPerson} to favorites`}
            aria-pressed={Boolean(contact.isFavorite)}
            data-tip={contact.isFavorite ? "Favorite" : "Add to favorites"}
          >
            <TplIcon name="star" size={16} />
          </button>
          <Menu label={`Actions for ${contact.contactPerson || "contact"}`} items={contactMenuItems(contact, actions)} />
        </span>
      </td>
    </tr>
  );
};

// ============================================
// CONTACT CARD COMPONENT (grid view, template `.co-card`)
// ============================================

const ContactCard = ({
  contact,
  index,
  isSelected,
  onSelect,
  ...actions
}: ContactActions & {
  contact: Contact;
  index: number;
  isSelected: boolean;
  onSelect?: (checked: boolean) => void;
}) => (
  <article
    className={cx("card co-card plc-card", isSelected && "hl")}
    style={{ "--i": index, "--lc": TYPE_COLOR[contact.type] || "var(--accent)", "--d": `calc(${240 + index * 50}ms * var(--stagger, 1))` } as React.CSSProperties}
    role="button"
    tabIndex={0}
    aria-label={`${contact.contactPerson || "Contact"}: open profile`}
    onClick={actions.onOpen}
    onKeyDown={(event: React.KeyboardEvent) => {
      if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      actions.onOpen();
    }}
  >
    <span className="co-band" aria-hidden="true" />
    {hasProperty(contact) ? (
      <div className="plc-card-house rv" style={{ "--i": 0 } as React.CSSProperties} aria-hidden="true">
        <img src={houseOf(contact)} alt="" loading="lazy" />
        <span>{contact.clientName}</span>
      </div>
    ) : null}
    <div className="co-top rv" style={{ "--i": 1 } as React.CSSProperties}>
      <Avatar name={contact.contactPerson || "?"} hue={hueOf(contact.contactPerson || "?")} size={46} />
      <div className="co-name">
        <h4>
          {contact.contactPerson || "Unknown"}
          {contact.isFavorite ? (
            <span className="plc-mark amber">
              <TplIcon name="star" size={14} />
            </span>
          ) : null}
        </h4>
        <small>{[contact.designation, contact.clientName].filter(Boolean).join(" · ") || "No title"}</small>
      </div>
      <span className="plc-card-acts" onClick={(event) => event.stopPropagation()}>
        {onSelect ? <TCheckbox checked={isSelected} onChange={onSelect} label={`Select ${contact.contactPerson || "contact"}`} /> : null}
        <Menu icon="dotsV" size={18} label={`Actions for ${contact.contactPerson || "contact"}`} items={contactMenuItems(contact, actions)} />
      </span>
    </div>
    <div className="lp-chips rv" style={{ "--i": 2 } as React.CSSProperties}>
      <Chip tone={TYPE_TONE[contact.type] || "muted"} dot>
        {contact.type}
      </Chip>
      {contact.isPrimary ? <Chip tone="accent">Primary</Chip> : null}
    </div>
    <dl className="co-stats plc-stats rv" style={{ "--i": 3 } as React.CSSProperties}>
      <div>
        <dt>Email</dt>
        <dd>{contact.contactEmail || "—"}</dd>
      </div>
      <div>
        <dt>Phone</dt>
        <dd>{formatPhoneDisplay(contact.contactNo || contact.mobile) || "—"}</dd>
      </div>
    </dl>
    <div className="co-foot rv" style={{ "--i": 4 } as React.CSSProperties}>
      <span className="lp-muted plc-last">Updated {getRelativeTime(contact.lastContacted).toLowerCase()}</span>
      <span className="co-go">
        Open <TplIcon name="arrowRight" size={14} />
      </span>
    </div>
  </article>
);

// ============================================
// MOBILE CONTACT CARD (swipe to view / delete)
// ============================================

const MobileContactCard = ({
  contact,
  isSelected,
  onSelect,
  onView,
  onDelete,
  onSendEmail,
  onCall,
}: {
  contact: Contact;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onDelete: () => void;
  onSendEmail: () => void;
  onCall: () => void;
}) => (
  <SwipeActionCard onView={onView} onDelete={onDelete} onLongPress={() => onSelect(!isSelected)}>
    <div className={cx("card plc-mobile", isSelected && "sel")} onClick={onView}>
      <div className="plc-mobile-top">
        {hasProperty(contact) ? <HouseThumb contact={contact} size={46} /> : <Avatar name={contact.contactPerson || "?"} hue={hueOf(contact.contactPerson || "?")} size={46} />}
        <div className="co-name">
          <h4>{contact.contactPerson || "Unknown"}</h4>
          <small>{contact.clientName || contact.designation || "No account linked"}</small>
        </div>
        <Chip tone={TYPE_TONE[contact.type] || "muted"} dot>
          {contact.type}
        </Chip>
      </div>
      <div className="plc-mobile-acts">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onCall();
          }}
          disabled={!contact.contactNo}
        >
          <small>Call</small>
          <span>{formatPhoneDisplay(contact.contactNo) || "-"}</span>
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSendEmail();
          }}
          disabled={!contact.contactEmail}
        >
          <small>Email</small>
          <span>{contact.contactEmail || "-"}</span>
        </button>
      </div>
    </div>
  </SwipeActionCard>
);

// ============================================
// CONTACT DETAIL DRAWER (template contact drawer)
// ============================================

const ContactDetailDrawer = ({
  contact,
  onClose,
  ...actions
}: Omit<ContactActions, "onOpen"> & { contact: Contact; onClose: () => void }) => (
  <TDrawer
    open
    onClose={onClose}
    title={contact.contactPerson || "Contact"}
    width={460}
    head={
      <div className="dr-head">
        <Avatar name={contact.contactPerson || "?"} hue={hueOf(contact.contactPerson || "?")} size={54} />
        <div>
          <small>{[contact.designation, contact.clientName].filter(Boolean).join(" · ") || "Contact"}</small>
          <h3>{contact.contactPerson || "Unknown"}</h3>
        </div>
      </div>
    }
    footer={
      <>
        {actions.canDelete !== false ? (
          <button type="button" className="btn soft" onClick={actions.onDelete}>
            <TplIcon name="trash" size={17} /> Delete
          </button>
        ) : null}
        {actions.canEdit !== false ? (
          <button type="button" className="btn accent" onClick={actions.onEdit}>
            <TplIcon name="pencil" size={17} /> Edit contact
          </button>
        ) : null}
      </>
    }
  >
    <div className="dr-actions">
      <button type="button" className="btn outline sm" onClick={actions.onSendEmail} disabled={!contact.contactEmail}>
        <TplIcon name="mail" size={16} /> Email
      </button>
      <button type="button" className="btn outline sm" onClick={actions.onCall} disabled={!contact.contactNo}>
        <TplIcon name="phone" size={16} /> Call
      </button>
      <button type="button" className={cx("btn outline sm", contact.isFavorite && "plc-fav on")} onClick={actions.onToggleFavorite} aria-pressed={Boolean(contact.isFavorite)}>
        <TplIcon name="star" size={16} /> {contact.isFavorite ? "Favorited" : "Favorite"}
      </button>
    </div>

    {hasProperty(contact) ? (
      <button type="button" className="plc-property" onClick={actions.onViewClient}>
        <img src={houseOf(contact)} alt="" loading="lazy" />
        <span>
          <small>Property account</small>
          <strong>{contact.clientName || "Linked client"}</strong>
          <em>
            Open jobs, estimates and invoices <TplIcon name="arrowRight" size={13} />
          </em>
        </span>
      </button>
    ) : (
      <p className="notes-empty">Not linked to a client account yet — edit the contact to pick the homeowner or company.</p>
    )}

    <h4 className="dr-title">Type</h4>
    <div className="dr-tags">
      <Chip tone={TYPE_TONE[contact.type] || "muted"} dot>
        {contact.type}
      </Chip>
      {contact.isPrimary ? <Chip tone="accent">Primary contact</Chip> : null}
      <span className="lp-muted plc-hint">{TYPE_HINT[contact.type] || ""}</span>
    </div>

    <dl className="dr-grid">
      <div className="wide">
        <dt>Email</dt>
        <dd>{contact.contactEmail || "—"}</dd>
      </div>
      <div>
        <dt>Office phone</dt>
        <dd>{formatPhoneDisplay(contact.contactNo) || "—"}</dd>
      </div>
      <div>
        <dt>Mobile</dt>
        <dd>{contact.mobile || "—"}</dd>
      </div>
      <div>
        <dt>Job title</dt>
        <dd>{contact.designation || "—"}</dd>
      </div>
      <div>
        <dt>Department</dt>
        <dd>{contact.department || "—"}</dd>
      </div>
      <div>
        <dt>Last updated</dt>
        <dd>{getRelativeTime(contact.lastContacted)}</dd>
      </div>
      <div>
        <dt>Account</dt>
        <dd>{contact.clientName || "—"}</dd>
      </div>
      {contact.linkedin ? (
        <div className="wide">
          <dt>LinkedIn</dt>
          <dd>
            <a className="copy-line" href={contact.linkedin} target="_blank" rel="noreferrer">
              {contact.linkedin.replace(/^https?:\/\/(www\.)?/, "")} <TplIcon name="external" size={14} />
            </a>
          </dd>
        </div>
      ) : null}
    </dl>

    {contact.notes ? (
      <>
        <h4 className="dr-title">Notes</h4>
        <p className="plc-notes">{contact.notes}</p>
      </>
    ) : null}
  </TDrawer>
);

/** Template "Columns" button: a popover of checkbox rows. */
const ColumnsButton = ({ columns, onToggle }: { columns: ColumnConfig[]; onToggle: (key: string) => void }) => {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={anchor} type="button" className={cx("select", open && "on")} onClick={() => setOpen((value) => !value)} aria-label="Toggle columns" aria-haspopup="menu">
        <TplIcon name="sliders" size={16} />
        <span>Columns</span>
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} align="end" width={210}>
        {columns.map((column) => (
          <MenuItem key={column.key} active={column.visible} onClick={() => onToggle(column.key)}>
            {column.label}
          </MenuItem>
        ))}
      </Popover>
    </>
  );
};

// ============================================
// ADD/EDIT CONTACT DIALOG
// ============================================

const ContactDialog = ({
  isOpen,
  onClose,
  onSubmit,
  contact,
  clients,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<Contact>) => Promise<boolean>;
  contact?: Contact | null;
  clients: { id: string; clientName: string }[];
}) => {
  const { isMobile } = useIsMobile();
  const [formData, setFormData] = useState({
    contactPerson: "",
    clientId: "",
    designation: "",
    department: "",
    contactEmail: "",
    contactNo: "",
    mobile: "",
    type: "Client",
    isPrimary: false,
    linkedin: "",
    notes: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (contact) {
      setFormData({
        contactPerson: contact.contactPerson || "",
        clientId: contact.clientId?.toString() || "",
        designation: contact.designation || "",
        department: contact.department || "",
        contactEmail: contact.contactEmail || "",
        contactNo: contact.contactNo || "",
        mobile: contact.mobile || "",
        type: contact.type || "Client",
        isPrimary: contact.isPrimary || false,
        linkedin: contact.linkedin || "",
        notes: contact.notes || "",
      });
    } else {
      setFormData({
        contactPerson: "",
        clientId: "",
        designation: "",
        department: "",
        contactEmail: "",
        contactNo: "",
        mobile: "",
        type: "Client",
        isPrimary: false,
        linkedin: "",
        notes: "",
      });
    }
    setErrors({});
  }, [contact, isOpen]);

  const setFieldValue = (field: keyof typeof formData, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }

      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearFieldError = (field: keyof typeof formData) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }

      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};

    const nameError = getPersonNameError(formData.contactPerson, "Contact name", { required: true });
    if (nameError) {
      nextErrors.contactPerson = nameError;
    }

    const emailError = getEmailAddressError(formData.contactEmail, "Email", { required: true });
    if (emailError) {
      nextErrors.contactEmail = emailError;
    }

    const officePhoneError = getCanadianPhoneError(formData.contactNo, "Office phone");
    if (officePhoneError) {
      nextErrors.contactNo = officePhoneError;
    }

    const mobilePhoneError = getCanadianPhoneError(formData.mobile, "Mobile");
    if (mobilePhoneError) {
      nextErrors.mobile = mobilePhoneError;
    }

    if (formData.linkedin.trim()) {
      try {
        new URL(formData.linkedin.trim());
      } catch {
        nextErrors.linkedin = "Enter a valid LinkedIn URL, including http:// or https://";
      }
    }

    return nextErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateForm();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsLoading(true);

    const didSave = await onSubmit({
      ...formData,
      clientId: formData.clientId || undefined,
    });

    setIsLoading(false);
    if (didSave) {
      onClose();
    }
  };

  const isEditMode = Boolean(contact);

  const formBody = (
    <form onSubmit={handleSubmit} className="zf-body space-y-5">
          {/* Contact Name */}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-2">
              <Label className="text-sm font-medium text-ink-2">
                Contact Name <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.contactPerson}
                  onChange={(e) => setFieldValue("contactPerson", e.target.value)}
                  placeholder="John Doe"
                  required
                  className={cn(
                    "h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
                    errors.contactPerson && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                  )}
                />
              </div>
              {errors.contactPerson ? (
                <FieldErrorMessage
                  message={errors.contactPerson}
                  onDismiss={() => clearFieldError("contactPerson")}
                />
              ) : null}
            </div>
          </div>

          {/* Company & Type */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Company</Label>
              <Select
                value={formData.clientId}
                onValueChange={(val) => setFormData({ ...formData, clientId: val })}
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue placeholder="Select company" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={String(client.id)} className="rounded-md">
                      {client.clientName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Type</Label>
              <Select
                value={formData.type}
                onValueChange={(val) => setFormData({ ...formData, type: val })}
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {typeOptions.filter((t) => t.value !== "all").map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="rounded-md">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Designation & Department */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Job Title</Label>
              <div className="relative">
                <Briefcase size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  placeholder="CEO, Manager..."
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Department</Label>
              <Input
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                placeholder="Sales, Marketing..."
                className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Email */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Email <span className="text-red-500">*</span>
            </Label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                type="email"
                value={formData.contactEmail}
                onChange={(e) => setFieldValue("contactEmail", e.target.value)}
                placeholder="john@company.com"
                required
                className={cn(
                  "h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
                  errors.contactEmail && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                )}
              />
            </div>
            {errors.contactEmail ? (
              <FieldErrorMessage
                message={errors.contactEmail}
                onDismiss={() => clearFieldError("contactEmail")}
              />
            ) : null}
          </div>

          {/* Phone Numbers */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Office Phone</Label>
              <div className="relative">
                <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.contactNo}
                  onChange={(e) => setFieldValue("contactNo", e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className={cn(
                    "h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
                    errors.contactNo && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                  )}
                />
              </div>
              {errors.contactNo ? (
                <FieldErrorMessage
                  message={errors.contactNo}
                  onDismiss={() => clearFieldError("contactNo")}
                />
              ) : null}
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Mobile</Label>
              <div className="relative">
                <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.mobile}
                  onChange={(e) => setFieldValue("mobile", e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className={cn(
                    "h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
                    errors.mobile && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                  )}
                />
              </div>
              {errors.mobile ? (
                <FieldErrorMessage
                  message={errors.mobile}
                  onDismiss={() => clearFieldError("mobile")}
                />
              ) : null}
            </div>
          </div>

          {/* LinkedIn */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">LinkedIn URL</Label>
            <div className="relative">
              <Linkedin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                value={formData.linkedin}
                onChange={(e) => setFieldValue("linkedin", e.target.value)}
                placeholder="https://linkedin.com/in/username"
                className={cn(
                  "h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20",
                  errors.linkedin && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                )}
              />
            </div>
            {errors.linkedin ? (
              <FieldErrorMessage
                message={errors.linkedin}
                onDismiss={() => clearFieldError("linkedin")}
              />
            ) : null}
          </div>

          {/* Primary Contact Toggle */}
          <div className="flex items-center justify-between p-4 bg-soft rounded-md">
            <div>
              <p className="font-medium text-foreground">Primary Contact</p>
              <p className="text-xs text-muted-foreground">Set as the main contact for this company</p>
            </div>
            <Checkbox
              checked={formData.isPrimary}
              onCheckedChange={(checked) =>
                setFieldValue("isPrimary", checked as boolean)
              }
              className="border-slate-300 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
            />
          </div>

          {/* Actions */}
          <DialogFooter className="zf-footer">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="zf-btn zf-btn-secondary"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !formData.contactPerson.trim() || !formData.contactEmail.trim()}
              className="zf-btn zf-btn-primary"
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin mr-2" />
              ) : null}
              {isEditMode ? "Update Contact" : "Add Contact"}
            </Button>
          </DialogFooter>
        </form>
  );

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={onClose}>
        <DrawerContent className="max-h-[90vh] rounded-t-[24px] border-none bg-card">
          <DrawerHeader className="border-b border-[rgba(15,23,42,0.06)] bg-teal-soft px-4 pb-4 text-left">
            <DrawerTitle className="text-xl font-bold text-foreground">
              {isEditMode ? "Edit Contact" : "Add New Contact"}
            </DrawerTitle>
            <DrawerDescription>
              Update contact details without leaving the client module.
            </DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto py-4">{formBody}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <UserPlus size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {isEditMode ? "Edit Contact" : "Add New Contact"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {isEditMode ? "Update contact information" : "Add a new business contact to your directory"}
            </DialogDescription>
          </DialogHeader>
        </div>
        {formBody}
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="team" size={220} />
            <div className="zf-illus-caption">
              <strong>Build your network</strong>
              <span>Every deal runs through the right people.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN COMPONENT
// ============================================

const ClientContactListPage = () => {
  const profile = useWorkspaceProfile();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile, isTablet } = useIsMobile();
  const canCreateContacts = useCanPerformAction("contacts", "create");
  const canUpdateContacts = useCanPerformAction("contacts", "update");
  const canDeleteContacts = useCanPerformAction("contacts", "delete");
  const importInputRef = useRef<HTMLInputElement>(null);

  // State
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [clients, setClients] = useState<{ id: string; clientName: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedContacts, setSelectedContacts] = useState<Contact['id'][]>([]);
  const [columns, setColumns] = useState<ColumnConfig[]>(defaultColumns);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const [filterType, setFilterType] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dialogs
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [viewingContactId, setViewingContactId] = useState<Contact["id"] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );

  // ============================================
  // EFFECTS
  // ============================================

  useEffect(() => {
    fetchContacts();
    fetchClients();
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

  // ============================================
  // API CALLS
  // ============================================

  const fetchContacts = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/contacts", { params: { limit: 100, sortBy: "contactName", sortOrder: "asc" } });
      const apiContacts = res.data?.data?.data || res.data?.data || [];
      const favoriteIds = readFavoriteContactIds();
      const mapped = (apiContacts || []).map((c: any) => ({
        id: String(c.id),
        type: toContactTypeLabel(c.type),
        clientName: c.company?.clientName || "",
        clientId: c.company?.id ? String(c.company.id) : c.companyId ? String(c.companyId) : undefined,
        contactPerson: c.contactName || "",
        designation: c.jobTitle || "",
        department: c.department || "",
        contactEmail: c.email || "",
        contactNo: c.officePhone || "",
        mobile: c.mobilePhone || "",
        isPrimary: c.isPrimaryContact || false,
        isFavorite: favoriteIds.has(String(c.id)),
        lastContacted: c.updatedAt || c.createdAt,
        linkedin: c.linkedInUrl || "",
        notes: "",
      }));
      setContacts(mapped);
      setLoadError(null);
    } catch (error) {
      console.error("Network error:", error);
      setLoadError("Failed to load contacts");
      toast({
        title: "Error",
        description: "Failed to load contacts",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchClients = async () => {
    try {
      const data = await getClientEntities();
      setClients(
        data.map((c: any) => ({
          id: String(c.id ?? c.Id ?? ""),
          clientName: c.clientName ?? c.ClientName ?? c.name ?? "",
        }))
      );
    } catch (error) {
      console.error("Failed to fetch clients for dropdown");
    }
  };

  const getContactErrorMessage = (error: any, fallback: string) => {
    const responseData = error?.response?.data;
    const validationErrors = responseData?.details?.errors;

    if (validationErrors && typeof validationErrors === "object") {
      for (const value of Object.values(validationErrors)) {
        if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
          return value[0];
        }
      }
    }

    return responseData?.message || error?.message || fallback;
  };

  const handleAddContact = async (data: Partial<Contact>) => {
    try {
      const payload = {
        contactName: normalizeWhitespace(data.contactPerson) || "",
        companyId: data.clientId ? String(data.clientId) : undefined,
        type: (data.type?.toUpperCase() === "CLIENT" ? "CLIENT" : data.type?.toUpperCase() === "LEAD" ? "LEAD" : "CLIENT") as string,
        jobTitle: data.designation?.trim() || undefined,
        department: data.department?.trim() || undefined,
        email: data.contactEmail ? normalizeEmailAddress(data.contactEmail) : "",
        officePhone: data.contactNo?.trim() || undefined,
        mobilePhone: data.mobile?.trim() || undefined,
        linkedInUrl: data.linkedin?.trim() || undefined,
        isPrimaryContact: data.isPrimary || false,
      };
      await api.post("/contacts", payload);
      toast({
        title: "Success",
        description: "Contact added successfully",
      });
      // Refresh from API to get server-generated data
      fetchContacts();
      return true;
    } catch (error: any) {
      console.error("Add contact error:", error);
      if (wasPermissionDeniedShown(error)) return false;
      toast({
        title: "Error",
        description: getContactErrorMessage(error, "Failed to add contact."),
        variant: "destructive",
      });
      return false;
    }
  };

  const handleUpdateContact = async (data: Partial<Contact>) => {
    if (!editingContact) return false;
    try {
      const payload: Record<string, any> = {};
      if (data.contactPerson !== undefined) payload.contactName = normalizeWhitespace(data.contactPerson);
      if (data.clientId !== undefined) payload.companyId = String(data.clientId);
      if (data.type !== undefined) payload.type = data.type.toUpperCase();
      if (data.designation !== undefined) payload.jobTitle = data.designation?.trim() || null;
      if (data.department !== undefined) payload.department = data.department?.trim() || null;
      if (data.contactEmail !== undefined) payload.email = data.contactEmail ? normalizeEmailAddress(data.contactEmail) : data.contactEmail;
      if (data.contactNo !== undefined) payload.officePhone = data.contactNo?.trim() || null;
      if (data.mobile !== undefined) payload.mobilePhone = data.mobile?.trim() || null;
      if (data.linkedin !== undefined) payload.linkedInUrl = data.linkedin?.trim() || null;
      if (data.isPrimary !== undefined) payload.isPrimaryContact = data.isPrimary;

      await api.put(`/contacts/${editingContact.id}`, payload);
      toast({
        title: "Success",
        description: "Contact updated successfully",
      });
      fetchContacts();
      return true;
    } catch (error: any) {
      console.error("Update contact error:", error);
      if (wasPermissionDeniedShown(error)) return false;
      toast({
        title: "Error",
        description: getContactErrorMessage(error, "Failed to update contact."),
        variant: "destructive",
      });
      return false;
    }
  };

  const handleDeleteContact = async () => {
    if (!contactToDelete) return;
    setIsDeleting(true);
    try {
      await api.delete(`/contacts/${contactToDelete.id}`);
      setContacts((prev) => prev.filter((c) => c.id !== contactToDelete.id));
      toast({
        title: "Deleted",
        description: `${contactToDelete.contactPerson} has been deleted.`,
      });
    } catch (error: any) {
      console.error("Delete contact error:", error);
      if (wasPermissionDeniedShown(error)) return;
      toast({
        title: "Error",
        description: error?.response?.data?.message || "Failed to delete contact",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setContactToDelete(null);
    }
  };

  // ============================================
  // FILTERING & SORTING
  // ============================================

  const filteredContacts = useMemo(() => {
    let result = [...contacts];

    // Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        (c) =>
          c.contactPerson.toLowerCase().includes(term) ||
          c.clientName.toLowerCase().includes(term) ||
          c.contactEmail.toLowerCase().includes(term) ||
          c.designation?.toLowerCase().includes(term)
      );
    }

    // Type Filter
    if (filterType !== "all") {
      result = result.filter((c) => c.type === filterType);
    }

    // Sorting
    if (sortConfig) {
      result.sort((a, b) => {
        const aVal = a[sortConfig.key as keyof Contact] || "";
        const bVal = b[sortConfig.key as keyof Contact] || "";
        return sortConfig.direction === "asc"
          ? String(aVal).localeCompare(String(bVal))
          : String(bVal).localeCompare(String(aVal));
      });
    }

    return result;
  }, [contacts, searchTerm, filterType, sortConfig]);

  // Pagination
  const totalPages = Math.ceil(filteredContacts.length / pageSize);
  const paginatedContacts = filteredContacts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const responsiveColumns = useMemo(() => {
    if (!isTablet) return columns;
    const allowed = new Set(["contactPerson", "clientName", "designation", "contactEmail", "contactNo", "type"]);
    return columns.map((column) => ({
      ...column,
      visible: column.visible && allowed.has(column.key),
    }));
  }, [columns, isTablet]);

  // Stats
  const stats = useMemo(() => ({
    total: contacts.length,
    clients: contacts.filter((c) => c.type === "Client").length,
    leads: contacts.filter((c) => c.type === "Lead").length,
    primary: contacts.filter((c) => c.isPrimary).length,
  }), [contacts]);

  // ============================================
  // HANDLERS
  // ============================================

  const handleSort = (key: string) => {
    setSortConfig((prev) => {
      if (prev?.key === key) {
        return prev.direction === "asc" ? { key, direction: "desc" } : null;
      }
      return { key, direction: "asc" };
    });
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedContacts(paginatedContacts.map((c) => c.id));
    } else {
      setSelectedContacts([]);
    }
  };

  const handleSelectContact = (id: Contact['id'], checked: boolean) => {
    if (checked) {
      setSelectedContacts((prev) => [...prev, id]);
    } else {
      setSelectedContacts((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleToggleFavorite = (id: Contact['id']) => {
    const favoriteIds = readFavoriteContactIds();
    if (favoriteIds.has(String(id))) favoriteIds.delete(String(id));
    else favoriteIds.add(String(id));
    writeFavoriteContactIds(favoriteIds);
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, isFavorite: favoriteIds.has(String(c.id)) } : c))
    );
  };

  const handleSendEmail = (contact: Contact) => {
    window.location.href = `mailto:${contact.contactEmail}`;
  };

  const handleCall = (contact: Contact) => {
    window.location.href = `tel:${contact.contactNo}`;
  };

  const handleExportContacts = () => {
    const cell = (value: unknown) => {
      const text = String(value ?? "");
      const safe = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      ["Contact", "Company", "Role", "Email", "Phone", "Type", "Primary"],
      ...filteredContacts.map((contact) => [contact.contactPerson, contact.clientName, contact.designation, contact.contactEmail, contact.contactNo, contact.type, contact.isPrimary ? "Yes" : "No"]),
    ];
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "client-contacts.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: "Exported", description: `${filteredContacts.length} contacts exported to CSV.` });
  };

  const handleImportContacts = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!canCreateContacts) {
      toast({ title: "Permission denied", description: "You do not have permission to create contacts.", variant: "destructive" });
      return;
    }
    let imported = 0;
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a CSV smaller than 1 MB.");
      const [header, ...rows] = parseContactsCsv(await file.text());
      if (!header || !rows.length || rows.length > 100) throw new Error("CSV must contain 1 to 100 contact rows.");
      const columns = header.map((value) => value.trim().toLowerCase());
      const field = (row: string[], label: string) => (row[columns.indexOf(label)] || "").trim();
      if (!columns.includes("contact") || !columns.includes("email")) throw new Error("CSV needs Contact and Email columns. Export contacts to get a template.");
      const existing = new Set(contacts.map((contact) => contact.contactEmail.toLowerCase()).filter(Boolean));
      const candidates = rows.map((row, index) => {
        const name = field(row, "contact");
        const email = field(row, "email").toLowerCase();
        const phone = field(row, "phone");
        const validationError = getPersonNameError(name, "Contact name", { required: true })
          || getEmailAddressError(email, "Email", { required: true })
          || getCanadianPhoneError(phone, "Phone");
        if (validationError) throw new Error(`Row ${index + 2}: ${validationError}`);
        return { name, email, company: field(row, "company"), role: field(row, "role"), phone, type: field(row, "type"), primary: field(row, "primary") };
      });
      setIsImporting(true);
      let skipped = 0;
      for (const candidate of candidates) {
        if (existing.has(candidate.email)) { skipped += 1; continue; }
        const client = clients.find((entry) => entry.clientName.toLowerCase() === candidate.company.toLowerCase());
        await api.post("/contacts", {
          contactName: candidate.name,
          email: candidate.email,
          companyId: client?.id,
          jobTitle: candidate.role || undefined,
          officePhone: candidate.phone || undefined,
          type: candidate.type.toUpperCase() === "LEAD" ? "LEAD" : "CLIENT",
          isPrimaryContact: /^(yes|true|1)$/i.test(candidate.primary),
        });
        existing.add(candidate.email);
        imported += 1;
      }
      await fetchContacts();
      toast({ title: "Import complete", description: `${imported} contacts imported${skipped ? `, ${skipped} duplicates skipped` : ""}.` });
    } catch (error) {
      if (imported) await fetchContacts();
      toast({ title: "Import failed", description: `${error instanceof Error ? error.message : "Could not import contacts."}${imported ? ` ${imported} rows were imported before the error.` : ""}`, variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const openContactClientDetail = (contact: Contact) => {
    if (!contact.clientId) {
      toast({
        title: "Client not linked",
        description: "This contact is not linked to a client record yet.",
        variant: "destructive",
      });
      return;
    }

    navigate(`/client-list/${contact.clientId}`);
  };

  const openAddDialog = () => {
    setEditingContact(null);
    setContactDialogOpen(true);
  };

  const openEditDialog = (contact: Contact) => {
    setEditingContact(contact);
    setContactDialogOpen(true);
  };

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: fetchContacts,
  });

  // ============================================
  // RENDER
  // ============================================

  const hasFilters = Boolean(searchTerm) || filterType !== "all";
  const pickType = (value: string) => {
    setFilterType(value);
    setCurrentPage(1);
  };
  const clearFilters = () => {
    setSearchTerm("");
    setFilterType("all");
    setCurrentPage(1);
  };
  const typeCounts = typeOptions
    .filter((option) => option.value !== "all")
    .map((option) => ({ ...option, count: contacts.filter((contact) => contact.type === option.value).length }));
  const linkedCount = contacts.filter(hasProperty).length;
  const pageCount = Math.max(1, totalPages);
  const viewingContact = viewingContactId ? contacts.find((contact) => contact.id === viewingContactId) ?? null : null;
  const allOnPage = paginatedContacts.length > 0 && paginatedContacts.every((contact) => selectedContacts.includes(contact.id));
  const someOnPage = paginatedContacts.some((contact) => selectedContacts.includes(contact.id));

  const actionsFor = (contact: Contact): ContactActions => ({
    onOpen: () => setViewingContactId(contact.id),
    onViewClient: () => openContactClientDetail(contact),
    onEdit: () => {
      setViewingContactId(null);
      openEditDialog(contact);
    },
    onDelete: () => {
      setViewingContactId(null);
      setContactToDelete(contact);
      setDeleteDialogOpen(true);
    },
    onToggleFavorite: () => handleToggleFavorite(contact.id),
    onSendEmail: () => handleSendEmail(contact),
    onCall: () => handleCall(contact),
    canEdit: canUpdateContacts,
    canDelete: canDeleteContacts,
  });

  const segments = (() => {
    const primary = contacts.filter((contact) => contact.isPrimary).length;
    const lead = contacts.filter((contact) => !contact.isPrimary && contact.type === "Lead").length;
    const other = Math.max(contacts.length - primary - lead, 0);
    return [
      { label: "Primary", count: primary, color: "var(--accent)" },
      { label: "Lead", count: lead, color: "var(--amber)" },
      { label: "Other", count: other, color: "var(--blue)" },
    ];
  })();
  const segmentTotal = contacts.length;
  const donutBackground = segmentTotal
    ? `conic-gradient(${segments
        .reduce<{ parts: string[]; at: number }>(
          (acc, segment) => {
            const end = acc.at + (segment.count / segmentTotal) * 100;
            acc.parts.push(`${segment.color} ${acc.at}% ${end}%`);
            acc.at = end;
            return acc;
          },
          { parts: [], at: 0 },
        )
        .parts.join(", ")})`
    : "var(--soft-2)";

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="plc-pad">
        <ListCardSkeleton rows={isMobile ? 4 : 3} />
      </div>
    );
  } else if (loadError) {
    body = (
      <div className="empty" role="alert">
        <span className="empty-ic plc-empty-ic red">
          <TplIcon name="info" size={22} />
        </span>
        <strong>Couldn&apos;t load contacts</strong>
        <p>{loadError}</p>
        <button type="button" className="btn sm accent" onClick={fetchContacts}>
          <TplIcon name="refresh" size={15} /> Retry
        </button>
      </div>
    );
  } else if (isOffline && contacts.length === 0) {
    body = <Empty icon="globe" title="You're offline" body="Reconnect to load the latest contact list." />;
  } else if (filteredContacts.length === 0) {
    body = (
      <Empty
        icon="users"
        title="No contacts found"
        body={hasFilters ? "Try adjusting your filters" : "Get started by adding your first contact"}
        action={
          hasFilters ? (
            <button type="button" className="btn sm soft" onClick={clearFilters}>
              <TplIcon name="close" size={15} /> Clear Filters
            </button>
          ) : canCreateContacts ? (
            <button type="button" className="btn sm accent" onClick={openAddDialog}>
              <TplIcon name="userPlus" size={15} /> Add Contact
            </button>
          ) : undefined
        }
      />
    );
  } else if (isMobile) {
    body = (
      <div className="plc-mobile-list">
        {paginatedContacts.map((contact) => (
          <MobileContactCard
            key={contact.id}
            contact={contact}
            isSelected={selectedContacts.includes(contact.id)}
            onSelect={(checked) => handleSelectContact(contact.id, checked)}
            onView={() => setViewingContactId(contact.id)}
            onDelete={actionsFor(contact).onDelete}
            onSendEmail={() => handleSendEmail(contact)}
            onCall={() => handleCall(contact)}
          />
        ))}
      </div>
    );
  } else if (viewMode === "table") {
    const shown = responsiveColumns.filter((column) => column.visible);
    body = (
      <div className="table-wrap rv" style={{ "--i": 2 } as React.CSSProperties}>
        <table className="table ct-table plc-table">
          <thead>
            <tr>
              <th className="th-check">
                <TCheckbox checked={allOnPage} mixed={!allOnPage && someOnPage} onChange={handleSelectAll} label="Select all on this page" />
              </th>
              {[{ key: "contactPerson", label: "Contact", sortable: true }, ...shown.filter((column) => column.key !== "contactPerson")].map((column) => {
                const hide = column.key === "clientName" ? "hide-sm" : ["designation", "contactEmail", "contactNo", "lastContacted"].includes(column.key) ? "hide-md" : undefined;
                const on = sortConfig?.key === column.key;
                return (
                  <th key={column.key} className={hide} aria-sort={on ? (sortConfig?.direction === "asc" ? "ascending" : "descending") : undefined}>
                    {column.sortable ? (
                      <button type="button" className={cx("th-sort", on && "on")} onClick={() => handleSort(column.key)}>
                        {column.label}
                        <TplIcon name={on && sortConfig?.direction === "asc" ? "chevUp" : "chevDown"} size={13} stroke={2.2} />
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody key={`${filterType}-${currentPage}-${sortConfig?.key}-${sortConfig?.direction}`}>
            {paginatedContacts.map((contact, index) => (
              <ContactRow
                key={contact.id}
                contact={contact}
                index={index}
                isSelected={selectedContacts.includes(contact.id)}
                onSelect={(checked) => handleSelectContact(contact.id, checked)}
                columns={responsiveColumns}
                {...actionsFor(contact)}
              />
            ))}
          </tbody>
        </table>
      </div>
    );
  } else {
    body = (
      <div className="co-grid plc-grid" key={`grid-${filterType}-${currentPage}`}>
        {paginatedContacts.map((contact, index) => (
          <ContactCard
            key={contact.id}
            contact={contact}
            index={index}
            isSelected={selectedContacts.includes(contact.id)}
            onSelect={(checked) => handleSelectContact(contact.id, checked)}
            {...actionsFor(contact)}
          />
        ))}
      </div>
    );
  }

  return (
    <TplPage root="lp-page plc-page" testId="client-contacts-page" {...(isMobile ? handlers : {})}>
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <input ref={importInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void handleImportContacts(event)} />

      <PageHead
        title="Client Contacts"
        eyebrow="Clients"
        sub={
          <>
            Homeowners, property managers, adjusters and partners on every property and account.{" "}
            <span className="plc-me" title={profile.role}>
              {stats.total} {stats.total === 1 ? "contact" : "contacts"} in {profile.name ? `${profile.name}'s` : "your"} directory.
            </span>
          </>
        }
      >
        <button type="button" className="btn outline" onClick={handleExportContacts} aria-label="Export as CSV">
          <TplIcon name="download" size={17} /> <span className="plc-hide-sm">Export</span>
        </button>
        {canCreateContacts ? (
          <button type="button" className="btn outline" disabled={isImporting} onClick={() => importInputRef.current?.click()} aria-label={isImporting ? "Importing contacts" : "Import contacts from CSV"} title="Import contacts from CSV">
            {isImporting ? <Loader2 size={16} className="animate-spin" /> : <TplIcon name="upload" size={17} />}{" "}
            <span className="plc-hide-sm">{isImporting ? "Importing..." : "Import"}</span>
          </button>
        ) : null}
        {!isMobile && canCreateContacts ? (
          <button type="button" className="btn accent" onClick={openAddDialog}>
            <TplIcon name="userPlus" size={17} /> Add Contact
          </button>
        ) : null}
      </PageHead>

      {isOffline && contacts.length > 0 ? <TplNotice>You&apos;re offline. Showing the latest loaded contact data.</TplNotice> : null}

      <KpiRow
        className="plc-kpis"
        cards={[
          { id: "total", label: "Total Contacts", icon: "users", value: stats.total, note: `${linkedCount} linked to a property account`, color: "var(--accent)", onClick: () => pickType("all") },
          { id: "clients", label: "Client Contacts", icon: "home", value: stats.clients, note: "Homeowners & active accounts", color: "var(--green)", ring: stats.total ? stats.clients / stats.total : 0, onClick: () => pickType("Client") },
          { id: "leads", label: "Lead Contacts", icon: "userPlus", value: stats.leads, note: "Prospects awaiting estimates", color: "var(--amber)", ring: stats.total ? stats.leads / stats.total : 0, onClick: () => pickType("Lead") },
          { id: "primary", label: "Primary Contacts", icon: "star", value: stats.primary, note: "Main contact on their account", color: "var(--pink)", ring: stats.total ? stats.primary / stats.total : 0 },
        ]}
      />

      <div className="lp-split plc-split">
        <aside className="lp-rail" aria-label="Contact filters and type summary">
          <Card d={160}>
            <CardHead title="Quick Filters" sub="Jump to a contact type" />
            <div className="lp-quick">
              {[{ value: "all", label: "All Types", count: contacts.length }, ...typeCounts].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={cx(filterType === option.value && "on")}
                  onClick={() => pickType(option.value)}
                >
                  <i className="lp-dot" style={{ background: TYPE_COLOR[option.value] || "var(--ink-2)" }} />
                  <span>{option.label}</span>
                  <b>{option.count}</b>
                </button>
              ))}
            </div>
          </Card>

          <Card d={220}>
            <section className="plc-type-summary" aria-label="Contacts by type">
              <CardHead title="Contacts by Type" sub="Primary, lead and other contacts" />
              <div className="plc-donut-wrap">
                <div
                  className="plc-donut"
                  role="img"
                  aria-label={segments.map((segment) => `${segment.label}: ${segment.count}`).join(", ")}
                  style={{ background: donutBackground }}
                >
                  <span>
                    <strong>{segmentTotal}</strong>
                    <small>Total</small>
                  </span>
                </div>
              </div>
              <ul className="lp-rows">
                {segments.map((segment) => (
                  <li key={segment.label}>
                    <span className="lp-row">
                      <i className="lp-dot" style={{ background: segment.color }} />
                      <span>{segment.label}</span>
                      <b>{segment.count}</b>
                      <em>{segmentTotal ? Math.round((segment.count / segmentTotal) * 100) : 0}%</em>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </Card>
        </aside>

        <Card className="ct-table-card plc-main" d={300}>
          <div className="toolbar rv" style={{ "--i": 0 } as React.CSSProperties}>
            <SearchInput
              value={searchTerm}
              onChange={(value: string) => {
                setSearchTerm(value);
                setCurrentPage(1);
              }}
              placeholder="Search contacts..."
            />
            <span className="grow" />
            {isMobile ? (
              <>
                <button type="button" className="icon-btn" onClick={() => setIsFilterDrawerOpen(true)} aria-label="Filters" data-tip="Filters">
                  <TplIcon name="filter" size={17} />
                </button>
                <button type="button" className="icon-btn" onClick={fetchContacts} disabled={isLoading} aria-label="Refresh contacts" data-tip="Refresh">
                  <TplIcon name="refresh" size={17} />
                </button>
              </>
            ) : (
              <>
                <TSelect
                  value={filterType}
                  onChange={pickType}
                  label="Type"
                  icon="filter"
                  options={typeOptions}
                />
                {viewMode === "table" ? (
                  <ColumnsButton
                    columns={columns}
                    onToggle={(key) => setColumns((prev) => prev.map((column) => (column.key === key ? { ...column, visible: !column.visible } : column)))}
                  />
                ) : null}
                <Segmented
                  iconOnly
                  size="sm"
                  label="Layout"
                  value={viewMode}
                  onChange={setViewMode}
                  items={[
                    { value: "table", label: "Table view", icon: "list" },
                    { value: "grid", label: "Card view", icon: "grid" },
                  ]}
                />
                <button type="button" className="icon-btn" onClick={fetchContacts} disabled={isLoading} aria-label="Refresh contacts" data-tip="Refresh">
                  <TplIcon name="refresh" size={17} />
                </button>
              </>
            )}
          </div>

          <div className="ct-status rv" style={{ "--i": 1 } as React.CSSProperties}>
            <Segmented
              size="sm"
              label="Contact type"
              value={filterType}
              onChange={pickType}
              items={[{ value: "all", label: "All", count: contacts.length }, ...typeCounts.map((option) => ({ value: option.value, label: option.label, count: option.count }))]}
            />
            {hasFilters ? (
              <button type="button" className="btn sm ghost plc-clear" onClick={clearFilters}>
                <TplIcon name="close" size={14} /> Clear
              </button>
            ) : null}
          </div>

          {selectedContacts.length > 0 ? (
            <div className="bulkbar">
              <TCheckbox checked mixed={!allOnPage} onChange={() => setSelectedContacts([])} label="Clear selection" />
              <span className="grow">{selectedContacts.length} selected</span>
              <button
                type="button"
                className="btn sm outline"
                onClick={() => {
                  const emails = contacts.filter((contact) => selectedContacts.includes(contact.id)).map((contact) => contact.contactEmail).filter(Boolean);
                  if (emails.length) window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(","))}`;
                }}
              >
                <TplIcon name="mail" size={15} /> Email
              </button>
              <button type="button" className="btn sm ghost" onClick={() => setSelectedContacts([])}>
                <TplIcon name="close" size={15} /> Clear
              </button>
            </div>
          ) : null}

          {body}

          {filteredContacts.length > 0 && !isLoading && !loadError ? (
            <div className="plc-pager">
              <TplPager
                page={Math.min(currentPage, pageCount)}
                pages={pageCount}
                onPage={setCurrentPage}
                summary={
                  <>
                    Showing <b>{(currentPage - 1) * pageSize + 1}</b> to <b>{Math.min(currentPage * pageSize, filteredContacts.length)}</b> of{" "}
                    <b>{filteredContacts.length}</b> contacts
                  </>
                }
              />
              {!isMobile ? (
                <TSelect
                  value={pageSize}
                  onChange={(value: number) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                  label="Rows per page"
                  align="end"
                  options={[10, 25, 50, 100].map((size) => ({ value: size, label: `${size} / page` }))}
                />
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>

      {isMobile ? (
        <>
          {canCreateContacts ? (
            <button
              type="button"
              onClick={openAddDialog}
              className="mobile-create-fab btn accent plc-fab"
              aria-label="Add Contact"
            >
              <TplIcon name="userPlus" size={22} />
            </button>
          ) : null}
          <Drawer open={isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
            <DrawerContent className="max-h-[80vh] rounded-t-[24px] border-none bg-card">
              <DrawerHeader className="px-5 pb-2 text-left">
                <DrawerTitle className="text-foreground">Filter Contacts</DrawerTitle>
                <DrawerDescription>
                  Narrow the contact list by contact type.
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-4 px-5 pb-6">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-ink-2">Type</Label>
                  <Select value={filterType} onValueChange={pickType}>
                    <SelectTrigger className="h-11 rounded-xl border-[rgba(15,23,42,0.06)]">
                      <SelectValue placeholder="Type" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {typeOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="rounded-md">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DrawerFooter className="border-t border-[rgba(15,23,42,0.06)] px-5 pb-6 pt-4">
                <Button onClick={() => setIsFilterDrawerOpen(false)} className="h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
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
        </>
      ) : null}

      {viewingContact ? (
        <ContactDetailDrawer
          contact={viewingContact}
          onClose={() => setViewingContactId(null)}
          onViewClient={() => openContactClientDetail(viewingContact)}
          onEdit={actionsFor(viewingContact).onEdit}
          onDelete={actionsFor(viewingContact).onDelete}
          canEdit={canUpdateContacts}
          canDelete={canDeleteContacts}
          onToggleFavorite={() => handleToggleFavorite(viewingContact.id)}
          onSendEmail={() => handleSendEmail(viewingContact)}
          onCall={() => handleCall(viewingContact)}
        />
      ) : null}

      {/* ============================================ */}
      {/* ADD/EDIT CONTACT DIALOG */}
      {/* ============================================ */}
      <ContactDialog
        isOpen={contactDialogOpen}
        onClose={() => {
          setContactDialogOpen(false);
          setEditingContact(null);
        }}
        onSubmit={editingContact ? handleUpdateContact : handleAddContact}
        contact={editingContact}
        clients={clients}
      />

      {/* ============================================ */}
      {/* DELETE CONFIRMATION DIALOG */}
      {/* ============================================ */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <div className="w-12 h-12 rounded-md bg-red-100 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <AlertDialogTitle className="text-xl font-bold text-foreground">
              Delete Contact
            </AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {contactToDelete?.contactPerson}
              </span>
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3">
            <AlertDialogCancel
              disabled={isDeleting}
              className="rounded-md border-[rgba(15,23,42,0.06)]"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteContact}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white rounded-md"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete Contact
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TplPage>
  );
};

export default ClientContactListPage;
