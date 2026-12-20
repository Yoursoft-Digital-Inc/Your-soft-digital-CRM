// Zodo Mail (/letterbox). Layout follows the Planora template Inbox page
// (folder rail, message list, reading pane: template `ib-*` classes in
// src/styles/planora/tpl/pages-inbox.css, roofing extras in ./letterbox-planora.css).
// Data, demo safety and every mailbox action come from the CRM mail service.

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/use-toast";
import { zfPrompt, captureEditorRange, restoreEditorRange } from "@/components/forms/ZfPrompt";
import {
  sendEmail as apiSendEmail,
  saveDraft as apiSaveDraft,
  getEmails as apiGetEmails,
  getEmailConfigStatus,
  fetchEmailsNow,
  toggleStar as apiToggleStar,
  toggleImportant as apiToggleImportant,
  setEmailLabels as apiSetEmailLabels,
  snoozeEmail as apiSnoozeEmail,
  updateReadStatus as apiUpdateReadStatus,
  moveToFolder as apiMoveToFolder,
  permanentlyDeleteEmail as apiPermanentlyDeleteEmail,
  getEmailLabels as apiGetEmailLabels,
  createEmailLabel as apiCreateEmailLabel,
  getMailboxSettings as apiGetMailboxSettings,
  updateMailboxSettings as apiUpdateMailboxSettings,
  type MailboxSettings,
  type UpdateMailboxSettingsPayload,
  type EmailResponse,
} from "@/features/emails/services/emails-service";
import { printEmailDocument } from "@/features/emails/utils/email-print";
import { isEditableElement } from "@/lib/app-shortcuts";
import { API_ORIGIN } from "@/services/api";
import { isDemoPath } from "@/features/demo/DemoContext";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { BLOCKED_MESSAGE } from "@/features/demo/demo-safety";
import { sanitizeEmailHtmlForDisplay } from "@/features/emails/utils/email-html-sanitizer";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import {
  Avatar as TplAvatar,
  Card,
  Checkbox as TplCheckbox,
  Chip,
  Empty,
  Kbd,
  Menu,
  MenuItem,
  PageHead,
  Popover as TplPopover,
  Progress,
  SearchInput,
  Select as TplSelect,
} from "@/components/planora/tpl/ui";
import { cx, hueOf } from "@/components/planora/tpl/format";
import { useMedia } from "@/components/planora/tpl/hooks";
import "./letterbox-planora.css";
import {
  Inbox,
  Send,
  FileText,
  Archive,
  Trash2,
  Edit,
  ChevronDown,
  Star,
  Paperclip,
  Link2,
  Smile,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  X,
  Clock,
  Tag,
  Flag,
  AlertCircle,
  Folder,
  Eye,
  Maximize2,
  Minimize2,
  type LucideIcon,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

interface Email {
  id: string;
  trackOpens?: boolean;
  firstOpenedAt?: string | null;
  from: {
    name: string;
    email: string;
    avatar?: string;
  };
  to: {
    name: string;
    email: string;
  }[];
  cc?: {
    name: string;
    email: string;
  }[];
  bcc?: {
    name: string;
    email: string;
  }[];
  subject: string;
  preview: string;
  body: string;
  date: string;
  time: string;
  sortAt?: number;
  read: boolean;
  starred: boolean;
  important: boolean;
  hasAttachments: boolean;
  attachments?: Attachment[];
  labels: string[];
  folder: string;
  snoozedUntil?: string | null;
  threadId?: string;
  replyTo?: string;
  /** CRM records the email is linked to (roofing job, client, lead, estimate). */
  links?: CrmLink[];
}

interface CrmLink {
  kind: "job" | "client" | "lead" | "estimate";
  id: string;
  label: string;
  path: string;
}

interface Attachment {
  id: string;
  name: string;
  size: string;
  type: string;
  url?: string;
}

interface Folder {
  id: string;
  name: string;
  icon: LucideIcon;
  count: number;
  color?: string;
}

interface EmailLabel {
  id: string;
  name: string;
  color: string;
}

// ============================================
// DUMMY DATA
// ============================================

const folders: Folder[] = [
  { id: "inbox", name: "Inbox", icon: Inbox, count: 24 },
  { id: "starred", name: "Starred", icon: Star, count: 8 },
  { id: "snoozed", name: "Snoozed", icon: Clock, count: 0 },
  { id: "important", name: "Important", icon: Flag, count: 5 },
  { id: "sent", name: "Sent", icon: Send, count: 0 },
  { id: "drafts", name: "Drafts", icon: FileText, count: 3 },
  { id: "all", name: "All Mail", icon: Inbox, count: 0 },
  { id: "archive", name: "Archive", icon: Archive, count: 0 },
  { id: "spam", name: "Spam", icon: AlertCircle, count: 2 },
  { id: "trash", name: "Trash", icon: Trash2, count: 0 },
];

const DEFAULT_EMAIL_LABELS: EmailLabel[] = [
  { id: "work", name: "Work", color: "hsl(var(--info-ink))" },
  { id: "personal", name: "Personal", color: "hsl(var(--primary))" },
  { id: "clients", name: "Clients", color: "hsl(var(--primary))" },
  { id: "finance", name: "Finance", color: "hsl(var(--success-ink))" },
  { id: "urgent", name: "Urgent", color: "hsl(var(--destructive-ink))" },
  { id: "social", name: "Social", color: "hsl(var(--pink))" },
];

const NEW_LABEL_COLORS = ["#3B82F6", "#8B5CF6", "#8b5cf6", "#22C55E", "#EF4444", "#EC4899", "#F59E0B", "#5b4bd5"];

const initialEmails: Email[] = [
  {
    id: "email_001",
    from: {
      name: "Sarah Johnson",
      email: "sarah.johnson@company.com",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "Q4 Marketing Campaign - Final Review Required",
    preview: "Hi team, I've attached the final designs for our Q4 marketing campaign. Please review and provide feedback by EOD...",
    body: `<p>Hi team,</p>
<p>I've attached the final designs for our Q4 marketing campaign. Please review and provide feedback by EOD Friday.</p>
<p>Key highlights:</p>
<ul>
<li>New brand colors implemented</li>
<li>Updated messaging for holiday season</li>
<li>Social media assets included</li>
</ul>
<p>Let me know if you have any questions!</p>
<p>Best regards,<br/>Sarah</p>`,
    date: "Today",
    time: "10:45 AM",
    read: false,
    starred: true,
    important: true,
    hasAttachments: true,
    attachments: [
      { id: "att_1", name: "Q4_Campaign_Final.pdf", size: "2.4 MB", type: "pdf" },
      { id: "att_2", name: "Social_Assets.zip", size: "15.8 MB", type: "zip" },
    ],
    labels: ["work", "urgent"],
    folder: "inbox",
  },
  {
    id: "email_002",
    from: {
      name: "Michael Chen",
      email: "m.chen@techcorp.io",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "Re: Project Proposal - Next Steps",
    preview: "Thanks for sending over the proposal. I've reviewed it with my team and we have a few questions regarding the timeline...",
    body: `<p>Thanks for sending over the proposal.</p>
<p>I've reviewed it with my team and we have a few questions regarding the timeline and deliverables. Would you be available for a call this week to discuss?</p>
<p>Our main concerns are:</p>
<ol>
<li>Phase 2 timeline seems aggressive</li>
<li>Resource allocation for testing</li>
<li>Integration requirements</li>
</ol>
<p>Let me know your availability.</p>
<p>Cheers,<br/>Michael</p>`,
    date: "Today",
    time: "9:30 AM",
    read: false,
    starred: false,
    important: false,
    hasAttachments: false,
    labels: ["clients"],
    folder: "inbox",
  },
  {
    id: "email_003",
    from: {
      name: "Stripe",
      email: "notifications@stripe.com",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "Your payment of $2,450.00 was successful",
    preview: "Your payment to Acme Corp has been processed successfully. Transaction ID: pi_3NxYz2ABC123...",
    body: `<p>Your payment was successful!</p>
<p><strong>Amount:</strong> $2,450.00<br/>
<strong>To:</strong> Acme Corp<br/>
<strong>Transaction ID:</strong> pi_3NxYz2ABC123</p>
<p>View your receipt in the Stripe Dashboard.</p>`,
    date: "Today",
    time: "8:15 AM",
    read: true,
    starred: false,
    important: false,
    hasAttachments: false,
    labels: ["finance"],
    folder: "inbox",
  },
  {
    id: "email_004",
    from: {
      name: "Emily Davis",
      email: "emily.d@design.co",
      avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "Design System Updates - Version 2.0",
    preview: "Hey! I've just pushed the new design system updates to Figma. The component library now includes all the new...",
    body: `<p>Hey!</p>
<p>I've just pushed the new design system updates to Figma. The component library now includes all the new components we discussed.</p>
<p>New additions:</p>
<ul>
<li>Updated button variants</li>
<li>New card components</li>
<li>Form elements redesign</li>
<li>Dark mode support</li>
</ul>
<p>Check it out and let me know your thoughts!</p>
<p>- Emily</p>`,
    date: "Yesterday",
    time: "4:20 PM",
    read: true,
    starred: true,
    important: false,
    hasAttachments: true,
    attachments: [
      { id: "att_3", name: "DesignSystem_v2.fig", size: "8.2 MB", type: "figma" },
    ],
    labels: ["work"],
    folder: "inbox",
  },
  {
    id: "email_005",
    from: {
      name: "GitHub",
      email: "noreply@github.com",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "[yoursoft/crm] Pull request #142 merged",
    preview: "The pull request 'Feature: Add booking calendar integration' has been merged into main by @sarahjohnson...",
    body: `<p>Pull request merged!</p>
<p><strong>#142 Feature: Add booking calendar integration</strong></p>
<p>Merged by @sarahjohnson into main</p>
<p>Changes: +245 -32</p>`,
    date: "Yesterday",
    time: "2:45 PM",
    read: true,
    starred: false,
    important: false,
    hasAttachments: false,
    labels: ["work"],
    folder: "inbox",
  },
  {
    id: "email_006",
    from: {
      name: "David Wilson",
      email: "david.w@startup.io",
      avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "Partnership Opportunity - Let's Connect!",
    preview: "Hi there! I came across your company and I'm really impressed with what you're building. I'd love to explore...",
    body: `<p>Hi there!</p>
<p>I came across your company and I'm really impressed with what you're building. I'd love to explore potential partnership opportunities.</p>
<p>We're a B2B SaaS startup focusing on customer success tools, and I think there could be great synergies between our products.</p>
<p>Would you be open to a quick 15-minute call next week?</p>
<p>Best,<br/>David Wilson<br/>CEO, Startup.io</p>`,
    date: "Oct 28",
    time: "11:30 AM",
    read: true,
    starred: false,
    important: true,
    hasAttachments: false,
    labels: ["clients"],
    folder: "inbox",
  },
  {
    id: "email_007",
    from: {
      name: "LinkedIn",
      email: "notifications@linkedin.com",
    },
    to: [{ name: "You", email: "admin@yoursoft.ca" }],
    subject: "You have 5 new connection requests",
    preview: "Sarah Johnson, Michael Chen, and 3 others want to connect with you on LinkedIn...",
    body: `<p>You have new connection requests!</p>
<p>Sarah Johnson, Michael Chen, and 3 others want to connect with you.</p>
<p>View and respond to your pending invitations.</p>`,
    date: "Oct 27",
    time: "9:00 AM",
    read: true,
    starred: false,
    important: false,
    hasAttachments: false,
    labels: ["social"],
    folder: "inbox",
  },
  {
    id: "email_008",
    from: {
      name: "You",
      email: "admin@yoursoft.ca",
    },
    to: [{ name: "Team", email: "team@yoursoft.ca" }],
    subject: "Weekly Team Sync - Agenda",
    preview: "Hi team, Here's the agenda for our weekly sync tomorrow at 10 AM...",
    body: `<p>Hi team,</p>
<p>Here's the agenda for our weekly sync tomorrow at 10 AM:</p>
<ol>
<li>Sprint review</li>
<li>Q4 priorities</li>
<li>Resource planning</li>
<li>Open discussion</li>
</ol>
<p>Please come prepared with your updates!</p>`,
    date: "Oct 26",
    time: "5:00 PM",
    read: true,
    starred: false,
    important: false,
    hasAttachments: false,
    labels: ["work"],
    folder: "sent",
  },
];

// ============================================
// UTILITY FUNCTIONS
// ============================================

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const getAttachmentIcon = (type: string) => {
  const normalizedType = type.toLowerCase();

  if (normalizedType.includes("pdf")) {
      return "📄";
  }

  if (normalizedType.includes("zip") || normalizedType.includes("compressed")) {
      return "📦";
  }

  if (normalizedType.includes("figma")) {
      return "🎨";
  }

  if (normalizedType.includes("image")) {
      return "🖼️";
  }

  return "📎";
};

const formatFileSize = (size: string | number) => {
  if (typeof size === "string") {
    return size;
  }

  if (!Number.isFinite(size) || size <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const plainTextToHtml = (value: string) => {
  const escaped = escapeHtml(value);
  if (!escaped.trim()) {
    return "";
  }

  return escaped
    .split("\n")
    .map((line) => (line ? line : "<br/>"))
    .join("<br/>");
};

const htmlToPlainText = (value: string) => {
  if (typeof window === "undefined") {
    return value.replace(/<[^>]+>/g, " ");
  }

  const temp = document.createElement("div");
  temp.innerHTML = value;
  return (temp.textContent || temp.innerText || "").replace(/\u00A0/g, " ");
};

const buildAttachmentUrl = (value?: string) => {
  if (!value) return undefined;
  return /^https?:\/\//i.test(value) ? value : `${API_ORIGIN}${value.startsWith("/") ? value : `/${value}`}`;
};

const getRequestErrorMessage = (error: unknown, fallback: string): string => {
  if (!error || typeof error !== "object") return fallback;
  const requestError = error as {
    message?: string;
    response?: { data?: { message?: string } };
  };
  return requestError.response?.data?.message || requestError.message || fallback;
};

/* The API returns the email's optional CRM links as plain ids. */
type LinkedEmailResponse = EmailResponse & {
  projectId?: string | null;
  clientId?: string | null;
  leadId?: string | null;
  quoteId?: string | null;
};

const crmLinksOf = (e: LinkedEmailResponse): CrmLink[] => {
  const links: CrmLink[] = [];
  if (e.projectId) links.push({ kind: "job", id: e.projectId, label: "Roofing job", path: `/projects/${encodeURIComponent(e.projectId)}` });
  if (e.clientId) links.push({ kind: "client", id: e.clientId, label: "Client", path: `/client-list/${encodeURIComponent(e.clientId)}` });
  if (e.leadId) links.push({ kind: "lead", id: e.leadId, label: "Lead", path: `/leads/${encodeURIComponent(e.leadId)}` });
  if (e.quoteId) links.push({ kind: "estimate", id: e.quoteId, label: "Estimate", path: "/quotes" });
  return links;
};

const mapEmailResponseToEmail = (e: EmailResponse): Email => {
  const toArr = e.toAddresses ?? [];
  const ccArr = e.ccAddresses ?? [];
  const bccArr = e.bccAddresses ?? [];
  const created = e.sentAt || e.receivedAt || e.createdAt;
  const d = created ? new Date(created) : new Date();
  const isToday = new Date().toDateString() === d.toDateString();

  return {
    id: e.id,
    trackOpens: e.trackOpens ?? false,
    firstOpenedAt: e.firstOpenedAt ?? null,
    from: {
      name: e.fromName || e.fromAddress || "Unknown",
      email: e.fromAddress || "",
    },
    to: toArr.map((address) => ({ name: address.name || address.email || "", email: address.email || "" })),
    cc: ccArr.length > 0 ? ccArr.map((address) => ({ name: address.name || address.email || "", email: address.email || "" })) : undefined,
    bcc: bccArr.length > 0 ? bccArr.map((address) => ({ name: address.name || address.email || "", email: address.email || "" })) : undefined,
    subject: e.subject || "(No Subject)",
    preview: e.bodyText ? e.bodyText.slice(0, 120) : (e.bodyHtml ? e.bodyHtml.replace(/<[^>]+>/g, "").slice(0, 120) : ""),
    body: e.bodyHtml || plainTextToHtml(e.bodyText || "") || "",
    date: isToday ? "Today" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
    sortAt: d.getTime(),
    read: e.isRead ?? true,
    starred: e.isStarred ?? false,
    important: e.isImportant ?? false,
    hasAttachments: e.hasAttachments ?? false,
    attachments: Array.isArray(e.attachments)
      ? e.attachments.map((attachment) => ({
          id: attachment.id,
          name: attachment.filename || "Attachment",
          size: formatFileSize(typeof attachment.size === "number" ? attachment.size : Number(attachment.size || 0)),
          type: attachment.mimeType || "file",
          url: buildAttachmentUrl(attachment.path),
        }))
      : [],
    labels: Array.isArray(e.labels) ? e.labels.map((label) => label.id) : [],
    folder: (e.folder || "INBOX").toLowerCase(),
    snoozedUntil: e.snoozedUntil ?? null,
    links: crmLinksOf(e as LinkedEmailResponse),
  };
};

const isEmailSnoozed = (email: Pick<Email, "folder" | "snoozedUntil">) => {
  if (email.folder !== "inbox" || !email.snoozedUntil) {
    return false;
  }

  const snoozedUntil = new Date(email.snoozedUntil).getTime();
  return Number.isFinite(snoozedUntil) && snoozedUntil > Date.now();
};

const getTomorrowMorningIso = () => {
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  return next.toISOString();
};

const folderToApiFolder = (folderId: string) => {
  switch (folderId) {
    case "inbox":
      return "INBOX";
    case "sent":
      return "SENT";
    case "drafts":
      return "DRAFTS";
    case "trash":
      return "TRASH";
    case "spam":
      return "SPAM";
    case "archive":
      return "ARCHIVE";
    default:
      return null;
  }
};

const mergeEmailCollections = (baseEmails: Email[], additionalEmails: Email[]) => {
  const byId = new Map<string, Email>();

  [...baseEmails, ...additionalEmails].forEach((email) => {
    byId.set(email.id, email);
  });

  return Array.from(byId.values()).sort((a, b) => (b.sortAt || 0) - (a.sortAt || 0));
};

const getInitialComposeValues = (
  replyTo?: Email,
  forwardEmail?: Email,
  preset?: {
    to?: string;
    cc?: string;
    bcc?: string;
    subject?: string;
    bodyHtml?: string;
  },
) => {
  if (preset) {
    return {
      to: preset.to || "",
      cc: preset.cc || "",
      bcc: preset.bcc || "",
      subject: preset.subject || "",
      bodyHtml: preset.bodyHtml || "",
    };
  }

  const forwardedText = forwardEmail
    ? `\n\n---------- Forwarded message ----------\nFrom: ${forwardEmail.from.name} <${forwardEmail.from.email}>\nDate: ${forwardEmail.date}\nSubject: ${forwardEmail.subject}\n\n${forwardEmail.preview}`
    : "";

  return {
    to: replyTo ? replyTo.from.email : "",
    cc: "",
    bcc: "",
    subject: replyTo ? `Re: ${replyTo.subject}` : forwardEmail ? `Fwd: ${forwardEmail.subject}` : "",
    bodyHtml: forwardedText ? plainTextToHtml(forwardedText) : "",
  };
};

// ============================================
// COMPOSE EMAIL DIALOG
// ============================================

const ComposeEmailDialog = ({
  isOpen,
  onClose,
  replyTo,
  forwardEmail,
  preset,
  draftId,
}: {
  isOpen: boolean;
  onClose: () => void;
  replyTo?: Email;
  forwardEmail?: Email;
  /** Editing an existing draft: it is replaced on save and removed once sent. */
  draftId?: string;
  preset?: {
    to?: string;
    cc?: string;
    subject?: string;
    bodyHtml?: string;
  };
}) => {
  const { toast } = useToast();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [to, setTo] = useState(replyTo ? replyTo.from.email : "");
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [subject, setSubject] = useState(
    replyTo ? `Re: ${replyTo.subject}` : forwardEmail ? `Fwd: ${forwardEmail.subject}` : ""
  );
  const [bodyHtml, setBodyHtml] = useState(getInitialComposeValues(replyTo, forwardEmail).bodyHtml);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [trackOpens, setTrackOpens] = useState(false);
  const [isEditorFocused, setIsEditorFocused] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const initialValues = getInitialComposeValues(replyTo, forwardEmail, preset);
    setTo(initialValues.to);
    setCc(initialValues.cc || "");
    setBcc(initialValues.bcc || "");
    setSubject(initialValues.subject);
    setBodyHtml(initialValues.bodyHtml);
    setShowCc(Boolean(initialValues.cc));
    setShowBcc(Boolean(initialValues.bcc));
    setAttachments([]);
    setTrackOpens(false);
    setIsMinimized(false);
    setIsEditorFocused(false);

    requestAnimationFrame(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = initialValues.bodyHtml;
      }
    });
  }, [isOpen, replyTo, forwardEmail, preset]);

  const syncEditorState = useCallback(() => {
    setBodyHtml(editorRef.current?.innerHTML || "");
  }, []);

  const applyEditorCommand = useCallback((command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorState();
  }, [syncEditorState]);

  const handleSend = async () => {
    if (!to.trim() || !subject.trim()) {
      toast({
        title: "Missing Fields",
        description: "Please fill in recipient and subject.",
        variant: "destructive",
      });
      return;
    }

    setIsSending(true);
    try {
      const toAddresses = to.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email }));
      const ccAddresses = cc ? cc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
      const bccAddresses = bcc ? bcc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
      const currentBodyHtml = (editorRef.current?.innerHTML || bodyHtml || "").trim();
      const bodyText = htmlToPlainText(currentBodyHtml).trim();

      await apiSendEmail({
        trackOpens,
        toAddresses,
        ccAddresses,
        bccAddresses,
        subject,
        bodyHtml: currentBodyHtml,
        bodyText,
        attachments,
      });
      if (draftId) {
        await apiPermanentlyDeleteEmail(draftId).catch(() => undefined);
      }

      toast({
        title: "Email Sent ✅",
        description: `Your email to ${to} has been sent successfully via SMTP.`,
      });
      onClose();
    } catch (error: unknown) {
      const message = getRequestErrorMessage(error, "Failed to send email.");
      toast({
        title: "Email Failed",
        description: message,
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveDraft = () => {
    const saveDraft = async () => {
      try {
        const toAddresses = to.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email }));
        const ccAddresses = cc ? cc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
        const bccAddresses = bcc ? bcc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
        const currentBodyHtml = (editorRef.current?.innerHTML || bodyHtml || "").trim();
        const bodyText = htmlToPlainText(currentBodyHtml).trim();

        await apiSaveDraft({
          trackOpens,
          toAddresses,
          ccAddresses,
          bccAddresses,
          subject,
          bodyHtml: currentBodyHtml,
          bodyText,
          attachments,
        });
        if (draftId) {
          // The edited copy replaces the old draft.
          await apiPermanentlyDeleteEmail(draftId).catch(() => undefined);
        }

        toast({
          title: "Draft Saved",
          description: "Your email has been saved to drafts.",
        });
        onClose();
      } catch (error: unknown) {
        const message = getRequestErrorMessage(error, "Could not save the draft.");
        toast({
          title: "Draft Save Failed",
          description: message,
          variant: "destructive",
        });
      }
    };

    void saveDraft();
  };

  const handleScheduleSend = async () => {
    const input = await zfPrompt({
      title: "Schedule Send",
      label: "Pick a future date and time (YYYY-MM-DD HH:MM, 24-hour time)",
      placeholder: "2026-04-02 09:00",
      confirmText: "Schedule Send",
      icon: Clock,
    });
    if (!input) return;

    const normalized = input.trim().replace(" ", "T");
    const parsed = new Date(normalized);

    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      toast({
        title: "Invalid Schedule",
        description: "Enter a future date and time, for example 2026-04-02 09:00.",
        variant: "destructive",
      });
      return;
    }

    const scheduleDraft = async () => {
      try {
        const toAddresses = to.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email }));
        const ccAddresses = cc ? cc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
        const bccAddresses = bcc ? bcc.split(/[,;]/).map((email) => email.trim()).filter(Boolean).map((email) => ({ email })) : undefined;
        const currentBodyHtml = (editorRef.current?.innerHTML || bodyHtml || "").trim();
        const bodyText = htmlToPlainText(currentBodyHtml).trim();

        await apiSaveDraft({
          trackOpens,
          toAddresses,
          ccAddresses,
          bccAddresses,
          subject,
          bodyHtml: currentBodyHtml,
          bodyText,
          scheduledFor: parsed.toISOString(),
          attachments,
        });

        toast({
          title: "Email Scheduled",
          description: `Your email is scheduled for ${parsed.toLocaleString()}.`,
        });
        onClose();
      } catch (error: unknown) {
        const message = getRequestErrorMessage(error, "Could not schedule the email.");
        toast({
          title: "Schedule Failed",
          description: message,
          variant: "destructive",
        });
      }
    };

    void scheduleDraft();
  };

  if (isMinimized) {
    return (
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="fixed bottom-0 right-6 w-72 bg-card rounded-t-xl card-shadow border border-[rgba(15,23,42,0.06)] z-50"
      >
        <div
          className="flex items-center justify-between p-3 bg-soft text-foreground rounded-t-xl cursor-pointer"
          onClick={() => setIsMinimized(false)}
        >
          <div className="flex items-center gap-2">
            <Edit size={16} />
            <span className="text-sm font-medium">New Message</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsMinimized(false);
              }}
              className="p-1 hover:bg-white/10 rounded"
            >
              <Maximize2 size={14} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-1 hover:bg-white/10 rounded"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[700px] p-0 rounded-md overflow-hidden max-h-[90vh]">
        <DialogHeader className="sr-only">
          <DialogTitle>{replyTo ? "Reply" : forwardEmail ? "Forward" : draftId ? "Edit Draft" : "New Message"}</DialogTitle>
          <DialogDescription>Compose and send an email</DialogDescription>
        </DialogHeader>
        {/* Header */}
        <div className="flex items-center justify-between p-4 pr-16 bg-soft text-foreground">
          <h2 className="font-semibold">
            {replyTo ? "Reply" : forwardEmail ? "Forward" : "New Message"}
          </h2>
          <div className="flex items-center gap-2 mr-3">
            <button
              onClick={() => setIsMinimized(true)}
              className="p-1.5 hover:bg-white/10 rounded-md transition-colors"
              aria-label="Minimize compose"
            >
              <Minimize2 size={16} />
            </button>
          </div>
        </div>

        {/* Form */}
        <div className="p-4 space-y-3">
          {/* To */}
          <div className="flex items-center gap-3">
            <Label className="w-12 text-sm text-muted-foreground">To:</Label>
            <div className="flex-1 flex items-center gap-2">
              <Input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="recipient@email.com"
                className="flex-1 h-9 border-0 border-b border-[rgba(15,23,42,0.06)] rounded-none px-0 focus-visible:ring-0 focus-visible:border-primary"
              />
              <div className="flex items-center gap-2">
                {!showCc && (
                  <button
                    type="button"
                    onClick={() => setShowCc(true)}
                    className="text-xs text-ink-2 hover:text-primary"
                  >
                    Cc
                  </button>
                )}
                {!showBcc && (
                  <button
                    type="button"
                    onClick={() => setShowBcc(true)}
                    className="text-xs text-ink-2 hover:text-primary"
                  >
                    Bcc
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Cc */}
          {showCc && (
            <div className="flex items-center gap-3">
              <Label className="w-12 text-sm text-muted-foreground">Cc:</Label>
              <div className="flex flex-1 items-center gap-2">
                <Input
                  value={cc}
                  onChange={(e) => setCc(e.target.value)}
                  placeholder="cc@email.com"
                  className="flex-1 h-9 border-0 border-b border-[rgba(15,23,42,0.06)] rounded-none px-0 focus-visible:ring-0 focus-visible:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCc("");
                    setShowCc(false);
                  }}
                  className="text-xs text-muted-foreground hover:text-ink-2"
                  aria-label="Remove cc"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Bcc */}
          {showBcc && (
            <div className="flex items-center gap-3">
              <Label className="w-12 text-sm text-muted-foreground">Bcc:</Label>
              <div className="flex flex-1 items-center gap-2">
                <Input
                  value={bcc}
                  onChange={(e) => setBcc(e.target.value)}
                  placeholder="bcc@email.com"
                  className="flex-1 h-9 border-0 border-b border-[rgba(15,23,42,0.06)] rounded-none px-0 focus-visible:ring-0 focus-visible:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    setBcc("");
                    setShowBcc(false);
                  }}
                  className="text-xs text-muted-foreground hover:text-ink-2"
                  aria-label="Remove bcc"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Subject */}
          <div className="flex items-center gap-3">
            <Label className="w-12 text-sm text-muted-foreground">Subject:</Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject"
              className="flex-1 h-9 border-0 border-b border-[rgba(15,23,42,0.06)] rounded-none px-0 focus-visible:ring-0 focus-visible:border-primary"
            />
          </div>

          {/* Body */}
          <div className="pt-2 relative">
            {!isEditorFocused && !htmlToPlainText(bodyHtml).trim() && (
              <span className="pointer-events-none absolute left-0 top-0 text-muted-foreground">
                Write your message here...
              </span>
            )}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              onInput={syncEditorState}
              onFocus={() => setIsEditorFocused(true)}
              onBlur={() => {
                setIsEditorFocused(false);
                syncEditorState();
              }}
              className="min-h-[288px] w-full border-0 p-0 outline-none text-ink-2 prose prose-sm max-w-none [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_p]:my-0"
            />
          </div>

          {/* Attachments */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[rgba(15,23,42,0.06)]">
              {attachments.map((file, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 px-3 py-1.5 bg-soft rounded-md text-sm"
                >
                  <Paperclip size={14} className="text-muted-foreground" />
                  <span className="text-foreground">{file.name}</span>
                  <button
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="text-ink-2 hover:text-red-500"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-[rgba(15,23,42,0.06)] bg-soft">
          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1">
            <TooltipProvider>
              {[
                { icon: Bold, label: "Bold", command: "bold" },
                { icon: Italic, label: "Italic", command: "italic" },
                { icon: Underline, label: "Underline", command: "underline" },
                { icon: List, label: "Bullet List", command: "insertUnorderedList" },
                { icon: ListOrdered, label: "Numbered List", command: "insertOrderedList" },
              ].map((tool) => (
                <Tooltip key={tool.label}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => applyEditorCommand(tool.command)}
                      className="p-2 rounded-md hover:bg-slate-200 text-muted-foreground transition-colors"
                    >
                      <tool.icon size={16} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{tool.label}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
              <Separator orientation="vertical" className="h-6 mx-1" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <label className="p-2 rounded-md hover:bg-slate-200 text-muted-foreground transition-colors cursor-pointer">
                    <Paperclip size={16} />
                    <input
                      type="file"
                      className="hidden"
                      multiple
                      onChange={(e) => {
                        if (e.target.files) {
                          setAttachments((prev) => [...prev, ...Array.from(e.target.files!)]);
                        }
                      }}
                    />
                  </label>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Attach Files</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={async () => {
                      const savedRange = captureEditorRange(editorRef.current);
                      const url = await zfPrompt({
                        title: "Insert Link",
                        label: "Enter a link URL",
                        placeholder: "https://example.com",
                        confirmText: "Insert Link",
                        icon: Link2,
                      });
                      if (!url) return;
                      editorRef.current?.focus();
                      restoreEditorRange(savedRange);
                      applyEditorCommand("createLink", url);
                    }}
                    className="p-2 rounded-md hover:bg-slate-200 text-muted-foreground transition-colors"
                  >
                    <Link2 size={16} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Insert Link</p>
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => applyEditorCommand("insertText", "🙂")}
                    className="p-2 rounded-md hover:bg-slate-200 text-muted-foreground transition-colors"
                  >
                    <Smile size={16} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Insert Emoji</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {/* Action Buttons */}
          <label className="inline-flex items-center gap-2 text-xs text-ink-2" title="Detect when the recipient's mail app loads an image; this does not confirm that the message was read.">
            <Checkbox checked={trackOpens} onCheckedChange={(checked) => setTrackOpens(checked === true)} />
            <Eye size={14} aria-hidden="true" />
            Track opens
          </label>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleSaveDraft}
              className="rounded-md"
            >
              Save Draft
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-md" onClick={handleSend} disabled={isSending}>
                  <Send size={16} className="mr-2" />
                  {isSending ? "Sending..." : "Send"}
                  <ChevronDown size={14} className="ml-2" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-md">
                <DropdownMenuItem onClick={handleSend} className="rounded-md" disabled={isSending}>
                  <Send size={14} className="mr-2" />
                  {isSending ? "Sending..." : "Send Now"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleScheduleSend} className="rounded-md">
                  <Clock size={14} className="mr-2" />
                  Schedule Send
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// LIST + READER (Planora template Inbox: ib-*)
// ============================================

/* Template icon for each roofing mail folder. */
const FOLDER_ICON: Record<string, string> = {
  inbox: "inbox",
  starred: "star",
  snoozed: "clock",
  important: "flag",
  sent: "send",
  drafts: "file",
  all: "layers",
  archive: "archive",
  spam: "shield",
  trash: "trash",
};

/* Linked CRM records (job, client, lead, estimate) as chips. */
const CRM_LINK_ICON: Record<CrmLink["kind"], string> = {
  job: "home",
  client: "user",
  lead: "target",
  estimate: "receipt",
};

const crmLinkHref = (link: CrmLink, demoMode: boolean) => `${demoMode ? "/demo" : ""}${link.path}`;

const listStamp = (email: Email) => (email.date === "Today" ? email.time : email.date) || email.time;

const counterpart = (email: Email) =>
  email.to.map((recipient) => recipient.name || recipient.email).filter(Boolean).join(", ") || "(no recipient)";

function Sender({ email, size = 40 }: { email: Email; size?: number }) {
  if (email.from.avatar) {
    return <img src={email.from.avatar} alt="" className="ib-photo" width={size} height={size} style={{ width: size, height: size }} />;
  }
  return <TplAvatar name={email.from.name} hue={hueOf(email.from.email || email.from.name)} size={size} />;
}

function CrmLinkChips({
  links,
  demoMode,
  onOpen,
  compact = false,
}: {
  links?: CrmLink[];
  demoMode: boolean;
  onOpen: (href: string) => void;
  compact?: boolean;
}) {
  if (!links?.length) return null;
  return (
    <>
      {links.map((link) => (
        <button
          key={`${link.kind}-${link.id}`}
          type="button"
          className={cx("chip sm lbx-job-chip", `lbx-job-${link.kind}`)}
          onClick={(event) => {
            event.stopPropagation();
            onOpen(crmLinkHref(link, demoMode));
          }}
          title={`Open linked ${link.label.toLowerCase()}`}
          data-testid="zodo-mail-job-chip"
        >
          <Icon name={CRM_LINK_ICON[link.kind]} size={compact ? 11 : 12} />
          {link.label}
        </button>
      ))}
    </>
  );
}

const MailRow = ({
  email,
  index,
  labels,
  isSelected,
  isActive,
  selecting,
  demoMode,
  onSelect,
  onClick,
  onStar,
  onMarkRead,
  onArchive,
  onDelete,
  onOpenLink,
}: {
  email: Email;
  index: number;
  labels: EmailLabel[];
  isSelected: boolean;
  isActive: boolean;
  selecting: boolean;
  demoMode: boolean;
  onSelect: () => void;
  onClick: () => void;
  onStar: () => void;
  onMarkRead: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onOpenLink: (href: string) => void;
}) => {
  const emailLabels = labels.filter((label) => email.labels.includes(label.id));
  const outgoing = email.folder === "sent" || email.folder === "drafts";
  return (
    <li style={{ "--i": Math.min(index, 20) } as React.CSSProperties}>
      <div
        role="button"
        tabIndex={0}
        className={cx("ib-item", !email.read && "unread", isActive && "on", isSelected && "picked")}
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onClick();
          }
        }}
        data-testid="zodo-mail-row"
        data-email-id={email.id}
        aria-current={isActive ? "true" : undefined}
      >
        <span className="ib-av">
          <Sender email={email} size={40} />
          <span className={cx("ib-pick", selecting && "show")}>
            <TplCheckbox checked={isSelected} onChange={onSelect} label={`Select email from ${email.from.name}`} />
          </span>
        </span>
        <div className="ib-item-main">
          <div className="ib-row1">
            <strong title={email.from.name}>{outgoing ? `To: ${counterpart(email)}` : email.from.name}</strong>
            <time>{listStamp(email)}</time>
          </div>
          <p className="ib-subj">{email.subject}</p>
          <p className="ib-prev">{email.preview}</p>
          <div className="ib-meta">
            {email.important ? (
              <Chip tone="red" className="sm">
                Important
              </Chip>
            ) : null}
            <CrmLinkChips links={email.links} demoMode={demoMode} onOpen={onOpenLink} compact />
            {emailLabels.slice(0, 2).map((label) => (
              <span key={label.id} className="chip sm ib-lchip" style={{ "--lt": label.color } as React.CSSProperties}>
                {label.name}
              </span>
            ))}
            {email.folder === "sent" && email.trackOpens ? (
              <span
                className={cx("ib-count ib-open", email.firstOpenedAt && "seen")}
                title={email.firstOpenedAt ? `Open detected ${new Date(email.firstOpenedAt).toLocaleString()}` : "No open detected yet"}
              >
                <Icon name="eye" size={12} /> {email.firstOpenedAt ? "Open detected" : "Not detected"}
              </span>
            ) : null}
            {email.hasAttachments ? (
              <span className="ib-count" aria-label="Has attachments">
                <Icon name="paperclip" size={12} /> {email.attachments?.length || ""}
              </span>
            ) : null}
            <button
              type="button"
              className={cx("ib-star", email.starred && "on")}
              onClick={(event) => {
                event.stopPropagation();
                onStar();
              }}
              aria-label={email.starred ? "Unstar email" : "Star email"}
              aria-pressed={email.starred}
            >
              <Icon name="star" size={16} />
            </button>
          </div>
        </div>
        <span className="ib-quick-acts">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onMarkRead();
            }}
            aria-label={email.read ? "Mark as unread" : "Mark as read"}
            data-tip={email.read ? "Mark unread" : "Mark read"}
          >
            <Icon name={email.read ? "mail" : "checkCircle"} size={15} />
          </button>
          {email.folder !== "archive" ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onArchive();
              }}
              aria-label="Archive"
              data-tip="Archive"
            >
              <Icon name="archive" size={15} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            aria-label="Delete"
            data-tip="Delete"
          >
            <Icon name="trash" size={15} />
          </button>
        </span>
      </div>
    </li>
  );
};

const MailReader = ({
  email,
  labels,
  narrow,
  demoMode,
  onClose,
  onReply,
  onReplyAll,
  onForward,
  onEditDraft,
  onStar,
  onArchive,
  onDelete,
  onMoveToSpam,
  onDeletePermanently,
  onMarkRead,
  onPrint,
  onDownload,
  onToggleLabel,
  onToggleImportant,
  onSnooze,
  onOpenLink,
}: {
  email: Email;
  labels: EmailLabel[];
  narrow: boolean;
  demoMode: boolean;
  onClose: () => void;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  onEditDraft: () => void;
  onStar: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onMoveToSpam: () => void;
  onDeletePermanently: () => void;
  onMarkRead: () => void;
  onPrint: () => void;
  onDownload: () => void;
  onToggleLabel: (labelId: string) => void;
  onToggleImportant: () => void;
  onSnooze: () => void;
  onOpenLink: (href: string) => void;
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const emailLabels = labels.filter((label) => email.labels.includes(label.id));
  // Mail bodies come from outside the CRM: render them only after sanitising.
  const safeBody = useMemo(() => sanitizeEmailHtmlForDisplay(email.body), [email.body]);
  const runMore = (action: () => void) => () => {
    closeMore();
    action();
  };

  return (
    <div className="ib-reader" data-testid="zodo-mail-reader">
      <header className="ib-rhead">
        <button type="button" className="icon-btn sm" onClick={onClose} aria-label={narrow ? "Back to list" : "Close reader"} data-tip={narrow ? "Back" : "Close"}>
          <Icon name={narrow ? "arrowLeft" : "close"} size={18} />
        </button>
        <div className="ib-rtools">
          <button
            type="button"
            className={cx("icon-btn sm ib-star", email.starred && "on")}
            onClick={onStar}
            aria-label={email.starred ? "Unstar email" : "Star email"}
            aria-pressed={email.starred}
            data-tip={email.starred ? "Starred" : "Star"}
          >
            <Icon name="star" size={18} />
          </button>
          <button type="button" className="icon-btn sm" onClick={onArchive} aria-label="Archive email" data-tip="Archive">
            <Icon name="archive" size={18} />
          </button>
          <button type="button" className="icon-btn sm" onClick={onMarkRead} aria-label={email.read ? "Mark unread" : "Mark read"} data-tip={email.read ? "Mark unread" : "Mark read"}>
            <Icon name={email.read ? "mail" : "checkCircle"} size={18} />
          </button>
          <button type="button" className="icon-btn sm danger" onClick={onDelete} aria-label="Delete email" data-tip="Delete">
            <Icon name="trash" size={18} />
          </button>
        </div>
        <button
          type="button"
          className="icon-btn sm lbx-bot-btn"
          onClick={() => window.dispatchEvent(new CustomEvent("zodo:shortcut-open-ai"))}
          aria-label="Ask ZodoBot about this email"
          data-tip="Ask ZodoBot"
        >
          <Icon name="sparkle" size={18} />
        </button>
        <button
          ref={moreRef}
          type="button"
          className={cx("dots-btn", moreOpen && "on")}
          onClick={() => setMoreOpen((open) => !open)}
          aria-label="More email actions"
          aria-haspopup="menu"
          aria-expanded={moreOpen}
        >
          <Icon name="dotsH" size={20} stroke={2.6} />
        </button>
        <TplPopover open={moreOpen} onClose={closeMore} anchor={moreRef} align="end" width={240}>
          <MenuItem icon="file" onClick={runMore(onPrint)}>Print</MenuItem>
          <MenuItem icon="download" onClick={runMore(onDownload)}>Download</MenuItem>
          <hr />
          <div className="pop-label">Labels</div>
          {labels.map((label) => (
            <MenuItem key={label.id} active={email.labels.includes(label.id)} onClick={runMore(() => onToggleLabel(label.id))}>
              <span className="ib-dot" style={{ "--lt": label.color } as React.CSSProperties} />
              {label.name}
            </MenuItem>
          ))}
          <hr />
          <MenuItem icon="flag" onClick={runMore(onToggleImportant)}>
            {email.important ? "Remove Important" : "Mark Important"}
          </MenuItem>
          <MenuItem icon="clock" onClick={runMore(onSnooze)}>Snooze</MenuItem>
          <MenuItem icon={email.folder === "spam" ? "inbox" : "shield"} onClick={runMore(onMoveToSpam)}>
            {email.folder === "spam" ? "Move to Inbox" : "Move to Spam"}
          </MenuItem>
          {email.folder === "trash" ? (
            <>
              <hr />
              <MenuItem icon="trash" tone="danger" onClick={runMore(onDeletePermanently)}>
                Delete Permanently
              </MenuItem>
            </>
          ) : null}
        </TplPopover>
      </header>

      <div className="ib-rbody">
        <h2 className="ib-subject">{email.subject}</h2>
        {email.important || emailLabels.length || email.links?.length ? (
          <div className="ib-rlabels">
            {email.important ? (
              <Chip tone="red" className="sm" dot>
                Important
              </Chip>
            ) : null}
            <CrmLinkChips links={email.links} demoMode={demoMode} onOpen={onOpenLink} />
            {emailLabels.map((label) => (
              <span key={label.id} className="chip sm ib-lchip" style={{ "--lt": label.color } as React.CSSProperties}>
                <span className="ib-dot" style={{ "--lt": label.color } as React.CSSProperties} />
                {label.name}
              </span>
            ))}
          </div>
        ) : null}
        {email.folder === "sent" && email.trackOpens ? (
          <p className="lbx-open-note" title="An image load can be automated or blocked; this does not confirm the message was read.">
            <Icon name="eye" size={14} />
            {email.firstOpenedAt ? `Open detected ${new Date(email.firstOpenedAt).toLocaleString()}` : "No open detected yet"}
          </p>
        ) : null}

        <article className="ib-msg">
          <div className="ib-from">
            <Sender email={email} size={42} />
            <div>
              <strong>{email.from.name}</strong>
              <small>{email.from.email}</small>
            </div>
            <time>
              {email.time}
              <em>{email.date}</em>
            </time>
          </div>
          {email.to.length || email.cc?.length ? (
            <dl className="ib-recips">
              {email.to.length ? (
                <div>
                  <dt>To</dt>
                  <dd>{email.to.map((recipient) => recipient.name && recipient.name !== recipient.email ? `${recipient.name} <${recipient.email}>` : recipient.email).join(", ")}</dd>
                </div>
              ) : null}
              {email.cc?.length ? (
                <div>
                  <dt>Cc</dt>
                  <dd>{email.cc.map((recipient) => recipient.email).join(", ")}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          <div className="ib-text">
            <div className="ib-html" dangerouslySetInnerHTML={{ __html: safeBody }} />
          </div>
        </article>

        {email.hasAttachments && email.attachments?.length ? (
          <div className="ib-atts">
            <p className="ib-sec">Attachments ({email.attachments.length})</p>
            <div className="ib-att-list">
              {email.attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  type="button"
                  className="ib-att"
                  onClick={() => attachment.url && window.open(attachment.url, "_blank", "noopener,noreferrer")}
                  disabled={!attachment.url}
                >
                  <span aria-hidden="true">
                    <Icon name={/image/i.test(attachment.type) ? "image" : "paperclip"} size={17} />
                  </span>
                  <span>
                    <strong>{attachment.name}</strong>
                    <small>{attachment.size}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <footer className="ib-compose lbx-reply-bar">
        {email.folder === "drafts" ? (
          <button type="button" className="btn accent" onClick={onEditDraft} disabled={demoMode}>
            <Icon name="edit" size={16} /> Edit and send
          </button>
        ) : (
          <>
            <button type="button" className="btn accent" onClick={onReply}>
              <Icon name="reply" size={16} /> Reply
            </button>
            <button type="button" className="btn outline" onClick={onReplyAll}>
              <Icon name="users" size={16} /> Reply All
            </button>
            <button type="button" className="btn outline" onClick={onForward}>
              <Icon name="arrowUpRight" size={16} /> Forward
            </button>
          </>
        )}
      </footer>
    </div>
  );
};

// ============================================
// MAIN LETTERBOX PAGE COMPONENT
// ============================================

type MailboxFormState = {
  smtpHost: string;
  smtpPort: string;
  smtpUsername: string;
  smtpPassword: string;
  smtpEncryption: "SSL/TLS" | "STARTTLS" | "NONE";
  senderName: string;
  senderEmail: string;
  imapHost: string;
  imapPort: string;
  imapUsername: string;
  imapPassword: string;
  imapEncryption: "SSL/TLS" | "STARTTLS" | "NONE";
};

type DeleteConfirmationState = {
  ids: string[];
  count: number;
} | null;

const EMPTY_MAILBOX_FORM: MailboxFormState = {
  smtpHost: "",
  smtpPort: "587",
  smtpUsername: "",
  smtpPassword: "",
  smtpEncryption: "STARTTLS",
  senderName: "",
  senderEmail: "",
  imapHost: "",
  imapPort: "993",
  imapUsername: "",
  imapPassword: "",
  imapEncryption: "SSL/TLS",
};

function normalizeSmtpEncryption(portValue: string | number, encryption: MailboxFormState["smtpEncryption"]): MailboxFormState["smtpEncryption"] {
  const port = Number(portValue || 0);
  if (port === 465) {
    return "SSL/TLS";
  }
  if (port === 587 || port === 25) {
    return encryption === "NONE" ? "NONE" : "STARTTLS";
  }
  return encryption;
}

function normalizeImapEncryption(portValue: string | number, encryption: MailboxFormState["imapEncryption"]): MailboxFormState["imapEncryption"] {
  const port = Number(portValue || 0);
  if (port === 993) {
    return "SSL/TLS";
  }
  if (port === 143) {
    return encryption === "NONE" ? "NONE" : "STARTTLS";
  }
  return encryption;
}

function mapMailboxSettingsToForm(settings: MailboxSettings | null): MailboxFormState {
  if (!settings) {
    return { ...EMPTY_MAILBOX_FORM };
  }

  const smtpPort = String(settings.smtp.port || 587);
  const imapPort = String(settings.imap.port || 993);

  return {
    smtpHost: settings.smtp.host || "",
    smtpPort,
    smtpUsername: settings.smtp.username || "",
    smtpPassword: settings.smtp.passwordMasked || "",
    smtpEncryption: normalizeSmtpEncryption(smtpPort, settings.smtp.encryption || "STARTTLS"),
    senderName: settings.smtp.senderName || "",
    senderEmail: settings.smtp.senderEmail || "",
    imapHost: settings.imap.host || "",
    imapPort,
    imapUsername: settings.imap.username || "",
    imapPassword: settings.imap.passwordMasked || "",
    imapEncryption: normalizeImapEncryption(imapPort, settings.imap.encryption || "SSL/TLS"),
  };
}

type MailboxSettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: MailboxFormState;
  onFormChange: (updater: (current: MailboxFormState) => MailboxFormState) => void;
  onSave: () => void;
  saving: boolean;
};

const MailboxSettingsDialog = ({
  open,
  onOpenChange,
  form,
  onFormChange,
  onSave,
  saving,
}: MailboxSettingsDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="mailbox-settings-dialog flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader className="shrink-0 px-6 pt-6 pr-12">
        <DialogTitle>My Mailbox</DialogTitle>
        <DialogDescription>
          Configure the mailbox this employee will use inside Zodo Mail.
        </DialogDescription>
      </DialogHeader>
      <div className="mailbox-settings-fields grid min-h-0 flex-1 gap-6 overflow-y-auto overscroll-contain px-6 py-2 sm:grid-cols-2">
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">SMTP</h3>
            <p className="text-xs text-muted-foreground">Used for sending emails from your own mailbox.</p>
          </div>
          <div className="space-y-2">
            <Label>SMTP Host</Label>
            <Input value={form.smtpHost} onChange={(event) => onFormChange((current) => ({ ...current, smtpHost: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>SMTP Port</Label>
            <Input
              type="number"
              value={form.smtpPort}
              onChange={(event) => onFormChange((current) => ({
                ...current,
                smtpPort: event.target.value,
                smtpEncryption: normalizeSmtpEncryption(event.target.value, current.smtpEncryption),
              }))}
            />
          </div>
          <div className="space-y-2">
            <Label>SMTP Username</Label>
            <Input value={form.smtpUsername} onChange={(event) => onFormChange((current) => ({ ...current, smtpUsername: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>SMTP Password</Label>
            <Input type="password" value={form.smtpPassword} onChange={(event) => onFormChange((current) => ({ ...current, smtpPassword: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>SMTP Encryption</Label>
            <Select value={form.smtpEncryption} onValueChange={(value) => onFormChange((current) => ({ ...current, smtpEncryption: value as MailboxFormState["smtpEncryption"] }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                <SelectItem value="NONE">NONE</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Sender Name</Label>
            <Input value={form.senderName} onChange={(event) => onFormChange((current) => ({ ...current, senderName: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>Sender Email</Label>
            <Input value={form.senderEmail} onChange={(event) => onFormChange((current) => ({ ...current, senderEmail: event.target.value }))} />
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">IMAP</h3>
            <p className="text-xs text-muted-foreground">Used for fetching incoming mail for this employee only.</p>
          </div>
          <div className="space-y-2">
            <Label>IMAP Host</Label>
            <Input value={form.imapHost} onChange={(event) => onFormChange((current) => ({ ...current, imapHost: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>IMAP Port</Label>
            <Input
              type="number"
              value={form.imapPort}
              onChange={(event) => onFormChange((current) => ({
                ...current,
                imapPort: event.target.value,
                imapEncryption: normalizeImapEncryption(event.target.value, current.imapEncryption),
              }))}
            />
          </div>
          <div className="space-y-2">
            <Label>IMAP Username</Label>
            <Input value={form.imapUsername} onChange={(event) => onFormChange((current) => ({ ...current, imapUsername: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>IMAP Password</Label>
            <Input type="password" value={form.imapPassword} onChange={(event) => onFormChange((current) => ({ ...current, imapPassword: event.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>IMAP Encryption</Label>
            <Select value={form.imapEncryption} onValueChange={(value) => onFormChange((current) => ({ ...current, imapEncryption: value as MailboxFormState["imapEncryption"] }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                <SelectItem value="NONE">NONE</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      <DialogFooter className="shrink-0 border-t px-6 py-4">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="button" onClick={onSave} disabled={saving}>
          {saving ? "Saving..." : "Save Mailbox"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const LetterBoxPage = () => {
  const profile = useWorkspaceProfile();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const demoMode = isDemoPath(location.pathname);
  // Template breakpoint: one column below 860px (list, then the reader).
  const narrowMail = useMedia("(max-width: 860px)");
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLButtonElement | null>(null);
  const closeSort = useCallback(() => setSortOpen(false), []);

  // State
  const [emails, setEmails] = useState<Email[]>([]);
  const [availableLabels, setAvailableLabels] = useState<EmailLabel[]>(DEFAULT_EMAIL_LABELS);
  const [selectedFolder, setSelectedFolder] = useState("inbox");
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [activeEmail, setActiveEmail] = useState<Email | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortPreference, setSortPreference] = useState<"date" | "sender" | "subject">("date");
  const [unreadFirst, setUnreadFirst] = useState(false);
  const [starredFirst, setStarredFirst] = useState(false);
  const [attachmentsOnly, setAttachmentsOnly] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  useEffect(() => {
    const openCompose = () => {
      setReplyToEmail(undefined);
      setForwardEmail(undefined);
      setShowCompose(true);
    };
    window.addEventListener("zodo:mail-compose", openCompose);
    return () => window.removeEventListener("zodo:mail-compose", openCompose);
  }, []);
  const [replyToEmail, setReplyToEmail] = useState<Email | undefined>(undefined);
  const [forwardEmail, setForwardEmail] = useState<Email | undefined>(undefined);
  const [editingDraftId, setEditingDraftId] = useState<string | undefined>(undefined);
  const [composePreset, setComposePreset] = useState<{ to?: string; cc?: string; bcc?: string; subject?: string; bodyHtml?: string } | undefined>(undefined);
  const [emailsLoading, setEmailsLoading] = useState(true);
  const [emailConfigured, setEmailConfigured] = useState<{ smtp: boolean; imap: boolean; mailboxAddress: string | null } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showMailboxSettings, setShowMailboxSettings] = useState(false);
  const [mailboxSettings, setMailboxSettings] = useState<MailboxSettings | null>(null);
  const [mailboxForm, setMailboxForm] = useState<MailboxFormState>({ ...EMPTY_MAILBOX_FORM });
  const [mailboxSaving, setMailboxSaving] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<DeleteConfirmationState>(null);
  const autoSyncAttemptedRef = useRef(false);
  // Last IMAP check result: "configured" is not "reachable".
  const [mailboxError, setMailboxError] = useState<string | null>(null);
  // "Connected" is only claimed after a sync has actually reached the mailbox.
  const [mailboxChecked, setMailboxChecked] = useState(false);
  const mailboxRefreshInFlightRef = useRef(false);

  const refreshMailboxState = useCallback(async () => {
    if (demoMode) {
      setEmailConfigured({ smtp: true, imap: true, mailboxAddress: "demo@yoursoftdigital.ca" });
      setMailboxSettings(null);
      setMailboxForm({ ...EMPTY_MAILBOX_FORM, senderName: "Demo Admin", senderEmail: "demo@yoursoftdigital.ca" });
      return;
    }
    try {
      const [status, settings] = await Promise.all([
        getEmailConfigStatus(),
        apiGetMailboxSettings(),
      ]);
      setEmailConfigured({
        smtp: status.smtpConfigured,
        imap: status.imapConfigured,
        mailboxAddress: status.mailboxAddress,
      });
      setMailboxSettings(settings);
      setMailboxForm(mapMailboxSettingsToForm(settings));
    } catch {
      setEmailConfigured({ smtp: false, imap: false, mailboxAddress: null });
      setMailboxSettings(null);
      setMailboxForm({ ...EMPTY_MAILBOX_FORM });
    }
  }, [demoMode]);

  useEffect(() => {
    void refreshMailboxState();
  }, [refreshMailboxState]);

  const loadLabels = useCallback(async () => {
    try {
      const nextLabels = await apiGetEmailLabels();
      if (Array.isArray(nextLabels) && nextLabels.length > 0) {
        setAvailableLabels(nextLabels.map((label) => ({
          id: label.id,
          name: label.name,
          color: label.color || "#94A3B8",
        })));
      } else {
        setAvailableLabels(DEFAULT_EMAIL_LABELS);
      }
    } catch {
      setAvailableLabels(DEFAULT_EMAIL_LABELS);
    }
  }, []);

  useEffect(() => {
    void loadLabels();
  }, [loadLabels]);

  const patchEmailInState = useCallback((emailId: string, updater: (email: Email) => Email) => {
    setEmails((prev) => prev.map((email) => (email.id === emailId ? updater(email) : email)));
    setActiveEmail((prev) => (prev?.id === emailId ? updater(prev) : prev));
  }, []);

  const mergeEmailResponse = useCallback((response: EmailResponse) => {
    const mapped = mapEmailResponseToEmail(response);

    setEmails((prev) =>
      prev.map((email) =>
        email.id === mapped.id
          ? {
              ...email,
              ...mapped,
              from: { ...email.from, ...mapped.from },
            }
          : email,
      ),
    );

    setActiveEmail((prev) =>
      prev?.id === mapped.id
        ? {
            ...prev,
            ...mapped,
            from: { ...prev.from, ...mapped.from },
          }
        : prev,
    );
  }, []);

  // Fetch emails from API
  const loadEmails = useCallback(async (silent = false) => {
    try {
      if (!silent) setEmailsLoading(true);
      const selectedApiFolder = folderToApiFolder(selectedFolder);
      const [allEmailsData, selectedFolderData] = await Promise.all([
        apiGetEmails({ limit: 200 }),
        selectedApiFolder
          ? apiGetEmails({ folder: selectedApiFolder, limit: 200 })
          : Promise.resolve([]),
      ]);
      const mappedAll: Email[] = (Array.isArray(allEmailsData) ? allEmailsData : []).map((email) =>
        mapEmailResponseToEmail(email as EmailResponse),
      );
      const mappedSelected: Email[] = (Array.isArray(selectedFolderData) ? selectedFolderData : []).map((email) =>
        mapEmailResponseToEmail(email as EmailResponse),
      );
      const refreshed = mergeEmailCollections(mappedAll, mappedSelected);
      setEmails(refreshed);
      setActiveEmail((current) => {
        if (!current) return current;
        const latest = refreshed.find((email) => email.id === current.id);
        if (!latest || (current.trackOpens === latest.trackOpens && current.firstOpenedAt === latest.firstOpenedAt)) return current;
        return { ...current, trackOpens: latest.trackOpens, firstOpenedAt: latest.firstOpenedAt };
      });
    } catch (err) {
      console.error('Failed to load emails:', err);
    } finally {
      setEmailsLoading(false);
    }
  }, [selectedFolder]);

  // Initial load
  useEffect(() => {
    void loadEmails();
  }, [loadEmails]);

  // Keep the visible mailbox current without interrupting reading or composing.
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState === "hidden" || mailboxRefreshInFlightRef.current) return;

      mailboxRefreshInFlightRef.current = true;
      try {
        await loadEmails(true);
      } finally {
        mailboxRefreshInFlightRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    const interval = window.setInterval(() => void refresh(), 3000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadEmails]);

  // When IMAP is configured, sync once silently on open; this also tells us whether the mailbox is reachable.
  useEffect(() => {
    if (demoMode || !emailConfigured?.imap || emailsLoading || autoSyncAttemptedRef.current) {
      return;
    }

    autoSyncAttemptedRef.current = true;
    let cancelled = false;

    const syncMailbox = async () => {
      setIsRefreshing(true);
      try {
        const result = await fetchEmailsNow();
        if (cancelled) return;
        setMailboxError(result.error || null);

        await loadEmails(true);
        if (cancelled || result.fetched <= 0) return;

        toast({
          title: "Mailbox Synced",
          description: `${result.fetched} email(s) imported into Zodo Mail.`,
        });
      } catch (err) {
        if (!cancelled) setMailboxError(getRequestErrorMessage(err, "Could not reach the mailbox."));
      } finally {
        if (!cancelled) {
          setIsRefreshing(false);
          setMailboxChecked(true);
        }
      }
    };

    void syncMailbox();

    return () => {
      cancelled = true;
    };
  }, [demoMode, emailConfigured, emailsLoading, loadEmails, toast]);

  // Filtered emails
  const filteredEmails = useMemo(() => {
    let result = emails.filter((e) => {
      if (selectedFolder === "snoozed") return isEmailSnoozed(e);
      if (isEmailSnoozed(e)) return false;
      if (selectedFolder === "starred") return e.starred;
      if (selectedFolder === "important") return e.important;
      if (selectedFolder === "all") return e.folder !== "trash" && e.folder !== "spam";
      return e.folder === selectedFolder;
    });

    if (selectedLabelId) {
      result = result.filter((email) => email.labels.includes(selectedLabelId));
    }

    if (attachmentsOnly) {
      result = result.filter((email) => email.hasAttachments);
    }

    if (searchTerm) {
      result = result.filter(
        (e) =>
          e.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.from.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.preview.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    return [...result].sort((a, b) => {
      if (unreadFirst && a.read !== b.read) {
        return Number(a.read) - Number(b.read);
      }

      if (starredFirst && a.starred !== b.starred) {
        return Number(b.starred) - Number(a.starred);
      }

      if (sortPreference === "sender") {
        return a.from.name.localeCompare(b.from.name);
      }

      if (sortPreference === "subject") {
        return a.subject.localeCompare(b.subject);
      }

      return (b.sortAt || 0) - (a.sortAt || 0);
    });
  }, [attachmentsOnly, emails, searchTerm, selectedFolder, selectedLabelId, sortPreference, starredFirst, unreadFirst]);

  // Unread count
  const unreadCount = useMemo(() => {
    return emails.filter((e) => !e.read && e.folder === "inbox" && !isEmailSnoozed(e)).length;
  }, [emails]);

  // Folder counts
  const folderCounts = useMemo(() => {
    return folders.map((f) => ({
      ...f,
      count:
        f.id === "inbox"
          ? unreadCount
          : f.id === "starred"
            ? emails.filter((e) => e.starred && !isEmailSnoozed(e)).length
            : f.id === "snoozed"
              ? emails.filter((e) => isEmailSnoozed(e)).length
            : f.id === "important"
              ? emails.filter((e) => e.important && !isEmailSnoozed(e)).length
              : f.id === "all"
                ? emails.filter((e) => e.folder !== "trash" && e.folder !== "spam" && !isEmailSnoozed(e)).length
              : emails.filter((e) => e.folder === f.id).length,
    }));
  }, [emails, unreadCount]);

  const notifyDemoBlocked = useCallback(() => {
    toast({
      title: "Demo action blocked",
      description: BLOCKED_MESSAGE,
      variant: "destructive",
    });
  }, [toast]);

  // Handlers
  const handleSelectEmail = (emailId: string) => {
    setSelectedEmails((prev) =>
      prev.includes(emailId)
        ? prev.filter((id) => id !== emailId)
        : [...prev, emailId]
    );
  };

  const handleSelectAll = () => {
    if (filteredEmails.length === 0 || selectedEmails.length === filteredEmails.length) {
      setSelectedEmails([]);
    } else {
      setSelectedEmails(filteredEmails.map((e) => e.id));
    }
  };

  const handleStarEmail = async (emailId: string) => {
    const email = emails.find((e) => e.id === emailId);
    if (!email) return;

    const newStarred = !email.starred;
    patchEmailInState(emailId, (current) => ({ ...current, starred: newStarred }));
    if (demoMode) return;
    try {
      const updated = await apiToggleStar(emailId, newStarred);
      mergeEmailResponse(updated);
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, starred: email.starred }));
    }
  };

  const handleReadStatus = async (emailId: string, isRead: boolean) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    patchEmailInState(emailId, (current) => ({ ...current, read: isRead }));
    if (demoMode) return;
    try {
      const updated = await apiUpdateReadStatus(emailId, isRead);
      mergeEmailResponse(updated);
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, read: email.read }));
    }
  };

  const handleArchiveEmail = async (emailId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    patchEmailInState(emailId, (current) => ({ ...current, folder: "archive" }));
    if (activeEmail?.id === emailId) {
      setActiveEmail(null);
    }
    if (demoMode) {
      toast({ title: "Sample email archived", description: "The demo mailbox was updated locally." });
      return;
    }
    try {
      const updated = await apiMoveToFolder(emailId, 'ARCHIVE');
      mergeEmailResponse(updated);
      toast({ title: "Email Archived", description: "The email has been moved to archive." });
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, folder: email.folder }));
      toast({ title: "Archive Failed", description: "Could not archive the email.", variant: "destructive" });
    }
  };

  const requestDeleteConfirmation = (ids: string[]) => {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    setDeleteConfirmation({ ids: uniqueIds, count: uniqueIds.length });
  };

  const handleDeleteEmail = async (emailId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;
    if (demoMode) {
      notifyDemoBlocked();
      return;
    }
    const previousActiveEmail = activeEmail;

    if (email.folder === "trash") {
      requestDeleteConfirmation([emailId]);
      return;
    }

    patchEmailInState(emailId, (current) => ({ ...current, folder: "trash" }));
    if (activeEmail?.id === emailId && selectedFolder !== "trash") {
      setActiveEmail(null);
    }

    try {
      const updated = await apiMoveToFolder(emailId, "TRASH");
      mergeEmailResponse(updated);
      toast({
        title: "Moved to Trash",
        description: "The email has been moved to trash.",
      });
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, folder: email.folder }));
      setActiveEmail(previousActiveEmail);
      toast({
        title: "Delete Failed",
        description: "Could not move the email to trash.",
        variant: "destructive",
      });
    }
  };

  const handleMoveToSpam = async (emailId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    const targetFolder = email.folder === "spam" ? "inbox" : "spam";
    patchEmailInState(emailId, (current) => ({ ...current, folder: targetFolder }));
    if (activeEmail?.id === emailId && targetFolder !== selectedFolder) {
      setActiveEmail(null);
    }
    if (demoMode) {
      toast({ title: targetFolder === "spam" ? "Moved to sample spam" : "Moved to sample inbox", description: "The demo mailbox was updated locally." });
      return;
    }

    try {
      const updated = await apiMoveToFolder(emailId, targetFolder === "spam" ? "SPAM" : "INBOX");
      mergeEmailResponse(updated);
      toast({
        title: targetFolder === "spam" ? "Moved to Spam" : "Moved to Inbox",
        description: targetFolder === "spam"
          ? "The email has been moved to spam."
          : "The email has been removed from spam.",
      });
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, folder: email.folder }));
      toast({
        title: "Update Failed",
        description: targetFolder === "spam" ? "Could not move the email to spam." : "Could not move the email back to inbox.",
        variant: "destructive",
      });
    }
  };

  const handlePermanentlyDeleteEmail = (emailId: string) => {
    if (demoMode) {
      notifyDemoBlocked();
      return;
    }
    requestDeleteConfirmation([emailId]);
  };

  const confirmDeleteEmails = async () => {
    const ids = deleteConfirmation?.ids || [];
    if (ids.length === 0) return;

    const previousEmails = emails;
    const previousActiveEmail = activeEmail;
    const previousSelectedEmails = selectedEmails;

    setEmails((prev) => prev.filter((email) => !ids.includes(email.id)));
    if (activeEmail && ids.includes(activeEmail.id)) {
      setActiveEmail(null);
    }
    setSelectedEmails((prev) => prev.filter((id) => !ids.includes(id)));
    setDeleteConfirmation(null);

    try {
      await Promise.all(ids.map((id) => apiPermanentlyDeleteEmail(id)));
      toast({
        title: ids.length === 1 ? "Email Deleted" : "Emails Deleted",
        description: ids.length === 1
          ? "The email has been permanently deleted and cannot be recovered."
          : `${ids.length} emails have been permanently deleted and cannot be recovered.`,
      });
    } catch {
      setEmails(previousEmails);
      setActiveEmail(previousActiveEmail);
      setSelectedEmails(previousSelectedEmails);
      toast({
        title: "Delete Failed",
        description: "Could not permanently delete the selected email.",
        variant: "destructive",
      });
      void loadEmails(true);
    }
  };

  const handleBulkAction = async (action: "archive" | "delete" | "read" | "unread" | "spam" | "inbox" | "permanentDelete") => {
    const ids = [...selectedEmails];
    if (ids.length === 0) return;

    if (demoMode && (action === "delete" || action === "permanentDelete")) {
      notifyDemoBlocked();
      return;
    }

    if (action === "permanentDelete") {
      requestDeleteConfirmation(ids);
      return;
    }

    if (action === "delete") {
      const selectedEntries = emails.filter((email) => ids.includes(email.id));
      const allInTrash = selectedEntries.length > 0 && selectedEntries.every((email) => email.folder === "trash");

      if (allInTrash) {
        requestDeleteConfirmation(ids);
        return;
      }

      const previousEmails = emails;
      const previousActiveEmail = activeEmail;

      setEmails((prev) => prev.map((email) => (
        ids.includes(email.id)
          ? { ...email, folder: "trash" }
          : email
      )));
      setSelectedEmails([]);
      if (activeEmail && ids.includes(activeEmail.id) && selectedFolder !== "trash") {
        setActiveEmail(null);
      }

      toast({
        title: "Moved to Trash",
        description: `${ids.length} email(s) moved to trash.`,
      });

      try {
        const updatedEmails = await Promise.all(ids.map((id) => apiMoveToFolder(id, "TRASH")));
        updatedEmails.forEach(mergeEmailResponse);
      } catch {
        setEmails(previousEmails);
        setActiveEmail(previousActiveEmail);
        toast({
          title: "Delete Failed",
          description: "Could not move the selected emails to trash.",
          variant: "destructive",
        });
        void loadEmails(true);
      }
      return;
    }

    // Optimistic local update
    setEmails((prev) => prev.map((e) => {
      if (!ids.includes(e.id)) return e;
      switch (action) {
        case "archive":
          return { ...e, folder: "archive" };
        case "spam":
          return { ...e, folder: "spam" };
        case "inbox":
          return { ...e, folder: "inbox" };
        case "read":
          return { ...e, read: true };
        case "unread":
          return { ...e, read: false };
        default:
          return e;
      }
    }));
    setSelectedEmails([]);
    toast({
      title: "Action Completed",
      description: `${ids.length} email(s) updated.`,
    });
    if (demoMode) return;

    // Persist to backend
    try {
      await Promise.all(ids.map((id) => {
        switch (action) {
          case "archive": return apiMoveToFolder(id, 'ARCHIVE');
          case "spam": return apiMoveToFolder(id, 'SPAM');
          case "inbox": return apiMoveToFolder(id, 'INBOX');
          case "read": return apiUpdateReadStatus(id, true);
          case "unread": return apiUpdateReadStatus(id, false);
        }
      }));
    } catch {
      // If persisting fails, reload to get correct state
      void loadEmails(true);
    }
  };

  const handleBulkStarSelected = async () => {
    const ids = [...selectedEmails];
    if (ids.length === 0) return;

    setEmails((prev) => prev.map((email) => (
      ids.includes(email.id) ? { ...email, starred: true } : email
    )));
    if (demoMode) {
      toast({ title: "Sample emails starred", description: `${ids.length} demo email(s) updated locally.` });
      return;
    }

    try {
      await Promise.all(ids.map((id) => apiToggleStar(id, true)));
      toast({ title: "Emails Starred", description: `${ids.length} email(s) starred.` });
    } catch {
      void loadEmails(true);
      toast({ title: "Update Failed", description: "Could not star the selected emails.", variant: "destructive" });
    }
  };

  const handleBulkMarkImportant = async () => {
    const ids = [...selectedEmails];
    if (ids.length === 0) return;

    setEmails((prev) => prev.map((email) => (
      ids.includes(email.id) ? { ...email, important: true } : email
    )));
    if (demoMode) {
      toast({ title: "Sample emails updated", description: `${ids.length} demo email(s) marked important.` });
      return;
    }

    try {
      await Promise.all(ids.map((id) => apiToggleImportant(id, true)));
      toast({ title: "Emails Updated", description: `${ids.length} email(s) marked as important.` });
    } catch {
      void loadEmails(true);
      toast({ title: "Update Failed", description: "Could not update the selected emails.", variant: "destructive" });
    }
  };

  const handleOpenEmail = async (email: Email) => {
    setActiveEmail(email);
    if (!email.read) {
      patchEmailInState(email.id, (current) => ({ ...current, read: true }));
      if (demoMode) return;
      try {
        const updated = await apiUpdateReadStatus(email.id, true);
        mergeEmailResponse(updated);
      } catch {
        patchEmailInState(email.id, (current) => ({ ...current, read: email.read }));
      }
    }
  };

  const handleReply = () => {
    if (activeEmail) {
      setComposePreset(undefined);
      setForwardEmail(undefined);
      setReplyToEmail(activeEmail);
      setShowCompose(true);
    }
  };

  const handleReplyAll = () => {
    if (!activeEmail) return;

    const ownAddresses = new Set(
      [emailConfigured?.mailboxAddress, mailboxForm.senderEmail]
        .filter(Boolean)
        .map((email) => String(email).trim().toLowerCase()),
    );

    const toRecipients = [activeEmail.from.email, ...activeEmail.to.map((recipient) => recipient.email)]
      .filter(Boolean)
      .filter((email) => !ownAddresses.has(email.trim().toLowerCase()));
    const uniqueToRecipients = Array.from(new Set(toRecipients));

    const ccRecipients = (activeEmail.cc || [])
      .map((recipient) => recipient.email)
      .filter(Boolean)
      .filter((email) => !ownAddresses.has(email.trim().toLowerCase()) && !uniqueToRecipients.includes(email));

    const quotedReply = plainTextToHtml(
      `\n\nOn ${activeEmail.date} at ${activeEmail.time}, ${activeEmail.from.name} <${activeEmail.from.email}> wrote:\n${htmlToPlainText(activeEmail.body)}`,
    );

    setReplyToEmail(undefined);
    setForwardEmail(undefined);
    setComposePreset({
      to: uniqueToRecipients.join(", "),
      cc: Array.from(new Set(ccRecipients)).join(", "),
      subject: `Re: ${activeEmail.subject}`,
      bodyHtml: quotedReply,
    });
    setShowCompose(true);
  };

  const handleEditDraft = () => {
    if (!activeEmail) return;
    const join = (list?: { email: string }[]) => (list || []).map((recipient) => recipient.email).filter(Boolean).join(", ");
    setReplyToEmail(undefined);
    setForwardEmail(undefined);
    setEditingDraftId(activeEmail.id);
    setComposePreset({
      to: join(activeEmail.to),
      cc: join(activeEmail.cc),
      bcc: join(activeEmail.bcc),
      subject: activeEmail.subject === "(Draft)" ? "" : activeEmail.subject,
      bodyHtml: activeEmail.body,
    });
    setShowCompose(true);
  };

  const handleForward = () => {
    if (activeEmail) {
      setComposePreset(undefined);
      setReplyToEmail(undefined);
      setForwardEmail(activeEmail);
      setShowCompose(true);
    }
  };

  const handleToggleImportant = async (emailId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    const nextImportant = !email.important;
    patchEmailInState(emailId, (current) => ({ ...current, important: nextImportant }));
    if (demoMode) return;

    try {
      const updated = await apiToggleImportant(emailId, nextImportant);
      mergeEmailResponse(updated);
      toast({
        title: nextImportant ? "Marked Important" : "Importance Removed",
        description: nextImportant ? "The email is now marked as important." : "The email is no longer marked as important.",
      });
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, important: email.important }));
      toast({ title: "Update Failed", description: "Could not update email importance.", variant: "destructive" });
    }
  };

  const handleToggleLabel = async (emailId: string, labelId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    const labelIds = email.labels.includes(labelId)
      ? email.labels.filter((id) => id !== labelId)
      : [...email.labels, labelId];

    patchEmailInState(emailId, (current) => ({ ...current, labels: labelIds }));
    if (demoMode) return;

    try {
      const updated = await apiSetEmailLabels(emailId, labelIds);
      mergeEmailResponse(updated);
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, labels: email.labels }));
      toast({ title: "Label Update Failed", description: "Could not update email labels.", variant: "destructive" });
    }
  };

  const handleSnoozeEmail = async (emailId: string) => {
    const email = emails.find((entry) => entry.id === emailId);
    if (!email) return;

    const snoozedUntil = getTomorrowMorningIso();
    patchEmailInState(emailId, (current) => ({ ...current, snoozedUntil }));

    if (activeEmail?.id === emailId) {
      setActiveEmail(null);
    }
    if (demoMode) {
      toast({ title: "Sample email snoozed", description: "The demo mailbox was updated locally." });
      return;
    }

    try {
      const updated = await apiSnoozeEmail(emailId, snoozedUntil);
      mergeEmailResponse(updated);
      toast({
        title: "Email Snoozed",
        description: "The email will return to your inbox tomorrow morning.",
      });
    } catch {
      patchEmailInState(emailId, (current) => ({ ...current, snoozedUntil: email.snoozedUntil ?? null }));
      toast({ title: "Snooze Failed", description: "Could not snooze the email.", variant: "destructive" });
    }
  };

  const handlePrintEmail = useCallback((email: Email) => {
    void printEmailDocument({
      subject: email.subject,
      from: email.from,
      to: email.to,
      cc: email.cc,
      bcc: email.bcc,
      dateLabel: `${email.date} ${email.time}`,
      bodyHtml: email.body,
      attachments: (email.attachments || []).map((attachment) => ({
        name: attachment.name,
        size: attachment.size,
        type: attachment.type,
      })),
    }).catch(() => {
      toast({
        title: "Print Failed",
        description: "Could not open the email for printing.",
        variant: "destructive",
      });
    });
  }, [toast]);

  const handleDownloadEmail = useCallback((email: Email) => {
    const html = `
      <html>
        <head><meta charset="utf-8" /><title>${escapeHtml(email.subject)}</title></head>
        <body>
          <h1>${escapeHtml(email.subject)}</h1>
          <p><strong>From:</strong> ${escapeHtml(email.from.name)} &lt;${escapeHtml(email.from.email)}&gt;</p>
          <p><strong>To:</strong> ${escapeHtml(email.to.map((recipient) => recipient.email).join(", "))}</p>
          <p><strong>Date:</strong> ${escapeHtml(`${email.date} ${email.time}`)}</p>
          <hr />
          <div>${email.body}</div>
        </body>
      </html>
    `;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${email.subject.replace(/[^a-z0-9-_]+/gi, "_").slice(0, 80) || "email"}.html`;
    anchor.click();
    window.URL.revokeObjectURL(url);
  }, []);

  const handleCreateLabel = async () => {
    const name = await zfPrompt({
      title: "New Label",
      label: "Enter a new label name",
      placeholder: "e.g. Roofing Quotes",
      confirmText: "Create Label",
      icon: Tag,
    });
    if (!name || !name.trim()) return;

    const color = NEW_LABEL_COLORS[availableLabels.length % NEW_LABEL_COLORS.length];
    if (demoMode) {
      const created = {
        id: `demo-label-${availableLabels.length + 1}`,
        name: name.trim(),
        color,
      };
      setAvailableLabels((prev) => [...prev, created]);
      toast({ title: "Sample label created", description: `${created.name} was added to this demo session.` });
      return;
    }

    try {
      const created = await apiCreateEmailLabel({ name: name.trim(), color });
      setAvailableLabels((prev) => [...prev, {
        id: created.id,
        name: created.name,
        color: created.color || color,
      }]);
      toast({ title: "Label Created", description: `${created.name} is now available in Zodo Mail.` });
    } catch {
      toast({ title: "Label Creation Failed", description: "Could not create the label.", variant: "destructive" });
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (demoMode) {
      window.setTimeout(() => {
        setIsRefreshing(false);
        toast({ title: "Sample mailbox refreshed", description: "Demo messages are up to date." });
      }, 450);
      return;
    }
    toast({ title: "Refreshing", description: "Fetching new emails from server..." });
    try {
      const result = await fetchEmailsNow();
      setMailboxError(result.error || null);
      await loadEmails(true);
      if (result.error) {
        toast({ title: "Mailbox unreachable", description: result.error, variant: "destructive" });
      } else if (result.fetched > 0) {
        toast({ title: "New Emails", description: `${result.fetched} new email(s) received.` });
      } else {
        toast({ title: "Up to Date", description: "No new emails found." });
      }
    } catch (error: unknown) {
      const message = getRequestErrorMessage(error, "Could not fetch emails.");
      setMailboxError(message);
      toast({ title: "Refresh Failed", description: message, variant: "destructive" });
    } finally {
      setIsRefreshing(false);
      setMailboxChecked(true);
    }
  };

  useEffect(() => {
    const handleMailboxShortcuts = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        isEditableElement(event.target) ||
        showCompose ||
        showMailboxSettings ||
        Boolean(deleteConfirmation)
      ) {
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (filteredEmails.length === 0) return;

        event.preventDefault();

        const currentIndex = activeEmail
          ? filteredEmails.findIndex((email) => email.id === activeEmail.id)
          : -1;
        const nextIndex = event.key === "ArrowDown"
          ? Math.min(currentIndex + 1, filteredEmails.length - 1)
          : currentIndex <= 0
            ? 0
            : currentIndex - 1;

        const nextEmail = filteredEmails[nextIndex];
        if (nextEmail) {
          void handleOpenEmail(nextEmail);
        }
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "r" && activeEmail) {
        event.preventDefault();
        handleReply();
        return;
      }

      if (key === "e" && activeEmail) {
        event.preventDefault();
        void handleArchiveEmail(activeEmail.id);
      }
    };

    window.addEventListener("keydown", handleMailboxShortcuts);
    return () => window.removeEventListener("keydown", handleMailboxShortcuts);
  }, [
    activeEmail,
    deleteConfirmation,
    filteredEmails,
    showCompose,
    showMailboxSettings,
  ]);

  const handleSaveMailboxSettings = async () => {
    const smtpHost = mailboxForm.smtpHost.trim();
    const smtpUsername = mailboxForm.smtpUsername.trim();
    const senderEmail = mailboxForm.senderEmail.trim();
    const imapHost = mailboxForm.imapHost.trim();
    const imapUsername = mailboxForm.imapUsername.trim();

    if (!smtpHost || !smtpUsername || !senderEmail || !imapHost || !imapUsername) {
      toast({
        title: "Missing Mailbox Fields",
        description: "SMTP and IMAP host, username, and sender email are required.",
        variant: "destructive",
      });
      return;
    }

    setMailboxSaving(true);
    try {
      const smtpPort = Number(mailboxForm.smtpPort || 587);
      const imapPort = Number(mailboxForm.imapPort || 993);
      const payload: UpdateMailboxSettingsPayload = {
        smtp: {
          host: smtpHost,
          port: smtpPort,
          username: smtpUsername,
          password: mailboxForm.smtpPassword,
          encryption: normalizeSmtpEncryption(smtpPort, mailboxForm.smtpEncryption),
          senderName: mailboxForm.senderName.trim(),
          senderEmail,
        },
        imap: {
          host: imapHost,
          port: imapPort,
          username: imapUsername,
          password: mailboxForm.imapPassword,
          encryption: normalizeImapEncryption(imapPort, mailboxForm.imapEncryption),
        },
      };

      const settings = await apiUpdateMailboxSettings(payload);
      setMailboxSettings(settings);
      setMailboxForm(mapMailboxSettingsToForm(settings));
      setEmailConfigured({
        smtp: settings.smtp.configured,
        imap: settings.imap.configured,
        mailboxAddress: settings.mailboxAddress,
      });
      autoSyncAttemptedRef.current = false;
      setShowMailboxSettings(false);
      let reachError: string | null = null;
      if (settings.imap.configured) {
        reachError = await fetchEmailsNow()
          .then((result) => result.error || null)
          .catch((error: unknown) => getRequestErrorMessage(error, "Could not reach the mailbox."));
        autoSyncAttemptedRef.current = true;
      }
      setMailboxError(reachError);
      toast(reachError
        ? { title: "Settings saved, mailbox not reachable", description: reachError, variant: "destructive" }
        : { title: "Mailbox Connected", description: "Your personal Zodo Mail settings were saved successfully." });
      await loadEmails(true);
    } catch (error: unknown) {
      toast({
        title: "Mailbox Save Failed",
        description: getRequestErrorMessage(error, "Could not save mailbox settings."),
        variant: "destructive",
      });
    } finally {
      setMailboxSaving(false);
    }
  };

  const mailboxDialog = (
    <MailboxSettingsDialog
      open={showMailboxSettings}
      onOpenChange={setShowMailboxSettings}
      form={mailboxForm}
      onFormChange={(updater) => setMailboxForm((current) => updater(current))}
      onSave={() => void handleSaveMailboxSettings()}
      saving={mailboxSaving}
    />
  );

  const mailboxAddress = emailConfigured?.mailboxAddress || mailboxForm.senderEmail || "";
  const canSendMail = Boolean(emailConfigured?.smtp);
  const canReceiveMail = Boolean(emailConfigured?.imap);
  const connectionLabel = !emailConfigured
    ? "Checking mailbox…"
    : canReceiveMail && mailboxError
      ? "Error"
    : canReceiveMail && !mailboxChecked && !demoMode
      ? "Checking connection…"
    : canSendMail && canReceiveMail
      ? "Connected"
      : canSendMail
        ? "Sending only"
        : canReceiveMail
          ? "Receiving only"
          : "Not connected";
  const connectionTone = !emailConfigured || (canReceiveMail && !mailboxChecked && !mailboxError && !demoMode)
    ? "muted"
    : canReceiveMail && mailboxError ? "red" : canSendMail && canReceiveMail ? "green" : "amber";

  // Config guard: show setup prompt if email not configured
  if (emailConfigured && !emailConfigured.smtp && !emailConfigured.imap) {
    return (
      <div className="pl-tpl lbx zodo-mail-reference" data-testid="zodo-mail-workspace">
        <div className="ib-page">
          <PageHead eyebrow="Communication" title="Zodo Mail" sub="Connect your own mailbox to send and receive client email.">
            <div className="lbx-head" data-testid="zodo-mail-header">
              <Chip tone="amber" dot>
                Not connected
              </Chip>
            </div>
          </PageHead>
          <Card className="lbx-setup" d={0}>
            <div className="lbx-setup-art rv" style={{ "--i": 0 } as React.CSSProperties}>
              <Illustration name="house" />
            </div>
            <h2 className="rv" style={{ "--i": 1 } as React.CSSProperties}>Set Up Your Mailbox</h2>
            <p className="rv" style={{ "--i": 2 } as React.CSSProperties}>
              Each employee uses their own mailbox in Zodo Mail. Connect your personal SMTP and IMAP settings here to send and receive only your own email.
            </p>
            <div className="lbx-setup-notes rv" style={{ "--i": 3 } as React.CSSProperties}>
              <Chip tone="amber" className="sm" dot>
                SMTP not configured — cannot send emails
              </Chip>
              <Chip tone="amber" className="sm" dot>
                IMAP not configured — cannot receive emails
              </Chip>
            </div>
            <button type="button" className="btn accent rv" style={{ "--i": 4 } as React.CSSProperties} onClick={() => setShowMailboxSettings(true)}>
              <Icon name="gear" size={17} /> Set Up My Mailbox
            </button>
          </Card>
        </div>
        {mailboxDialog}
      </div>
    );
  }

  const inboxTotal = emails.filter((email) => email.folder === "inbox" && !isEmailSnoozed(email)).length;
  const readPct = inboxTotal ? ((inboxTotal - unreadCount) / inboxTotal) * 100 : 100;
  const importantCount = emails.filter((email) => email.important && !isEmailSnoozed(email)).length;
  const folderLabel = folders.find((folder) => folder.id === selectedFolder)?.name ?? "Inbox";
  const activeLabel = availableLabels.find((label) => label.id === selectedLabelId);
  const selecting = selectedEmails.length > 0;
  const allSelected = filteredEmails.length > 0 && selectedEmails.length === filteredEmails.length;
  const showList = !narrowMail || !activeEmail;
  const showReader = !narrowMail || Boolean(activeEmail);
  const filtersOn = sortPreference !== "date" || unreadFirst || starredFirst || attachmentsOnly;
  const openCompose = () => {
    setComposePreset(undefined);
    setReplyToEmail(undefined);
    setForwardEmail(undefined);
    setShowCompose(true);
  };
  const changeFolder = (folderId: string) => {
    setSelectedFolder(folderId);
    setSelectedEmails([]);
    setActiveEmail(null);
  };
  const openLinkedRecord = (href: string) => navigate(href);
  const sub = unreadCount
    ? `${unreadCount} unread email${unreadCount === 1 ? "" : "s"} and ${importantCount} important from clients and crews.`
    : "Inbox zero — every client email is handled.";

  return (
    <div className="pl-tpl lbx zodo-mail-reference" data-testid="zodo-mail-workspace">
      <div className="ib-page">
        <PageHead eyebrow="Communication" title="Zodo Mail" sub={sub}>
          <div className="lbx-head" data-testid="zodo-mail-header">
            <span className="lbx-conn-pill" title={mailboxError || mailboxAddress || connectionLabel}>
              <Chip tone={connectionTone} className="sm" dot>
                {connectionLabel}
              </Chip>
              {mailboxAddress ? <span className="lbx-conn-addr">{mailboxAddress}</span> : null}
            </span>
            <button type="button" className="btn outline" onClick={() => void handleRefresh()} disabled={isRefreshing} aria-label="Refresh inbox">
              <Icon name="refresh" size={17} className={isRefreshing ? "spin" : ""} />
              <span className="lbx-hide-sm">Refresh</span>
            </button>
            <button type="button" className="fm-profile" onClick={() => setShowMailboxSettings(true)} aria-label="Open mailbox settings">
              <span className="header-avatar fm-avatar">{profile.initials}</span>
              <span className="fm-profile-info">
                <span className="fm-profile-name max-w-40 truncate" title={profile.name}>{profile.name}</span>
                <span className="fm-profile-role max-w-40 truncate" title={profile.role}>{profile.role}</span>
              </span>
            </button>
          </div>
        </PageHead>

        <div className={cx("ib lbx-grid", narrowMail && activeEmail && "reading")}>
          <Card className="ib-folders" d={0}>
            <button type="button" className="btn accent block rv" style={{ "--i": 0 } as React.CSSProperties} onClick={openCompose}>
              <Icon name="edit" size={17} /> New email
            </button>
            <nav className="ib-fnav" aria-label="Zodo Mail folders">
              {folderCounts.map((folder, i) => (
                <button
                  key={folder.id}
                  type="button"
                  className={cx("ib-folder rv", selectedFolder === folder.id && "on")}
                  style={{ "--i": i + 1 } as React.CSSProperties}
                  onClick={() => changeFolder(folder.id)}
                  aria-current={selectedFolder === folder.id ? "page" : undefined}
                  data-testid={`zodo-mail-folder-${folder.id}`}
                >
                  <Icon name={FOLDER_ICON[folder.id] ?? "inbox"} size={18} />
                  <span>{folder.name}</span>
                  {folder.count > 0 ? <em className={cx(folder.id === "inbox" && "hot")}>{folder.count}</em> : null}
                </button>
              ))}
            </nav>
            <p className="ib-sec ib-sec-row rv" style={{ "--i": 12 } as React.CSSProperties}>
              Labels
              <button type="button" className="ib-sec-add" onClick={() => void handleCreateLabel()} aria-label="Add label" data-tip="New label">
                <Icon name="plus" size={14} stroke={2.4} />
              </button>
            </p>
            <div className="ib-labels">
              {availableLabels.map((label, i) => (
                <button
                  key={label.id}
                  type="button"
                  className={cx("ib-label rv", selectedLabelId === label.id && "on")}
                  style={{ "--i": 13 + i, "--lt": label.color } as React.CSSProperties}
                  onClick={() => setSelectedLabelId((current) => (current === label.id ? null : label.id))}
                  aria-pressed={selectedLabelId === label.id}
                >
                  <i />
                  <span>{label.name}</span>
                  <em>{emails.filter((email) => !isEmailSnoozed(email) && email.labels.includes(label.id)).length}</em>
                </button>
              ))}
            </div>
            <div className="ib-health rv" style={{ "--i": 20 } as React.CSSProperties}>
              <div>
                <small>Inbox zero</small>
                <strong>{Math.round(readPct)}%</strong>
              </div>
              <Progress value={readPct} color="var(--green)" />
            </div>
            <div className="lbx-conn rv" style={{ "--i": 21 } as React.CSSProperties}>
              <small>Mailbox</small>
              <strong title={mailboxAddress}>{mailboxAddress || "Your mailbox"}</strong>
              <span>
                <Chip tone={canSendMail ? "green" : "amber"} className="sm" dot>
                  {canSendMail ? "Sending on" : "Sending off"}
                </Chip>
                <Chip tone={canReceiveMail ? "green" : "amber"} className="sm" dot>
                  {canReceiveMail ? "Receiving on" : "Receiving off"}
                </Chip>
              </span>
            </div>
            <button type="button" className="ib-folder ib-settings rv" style={{ "--i": 22 } as React.CSSProperties} onClick={() => setShowMailboxSettings(true)}>
              <Icon name="gear" size={18} />
              <span>Mailbox settings</span>
              <Icon name="chevRight" size={15} />
            </button>
            <div className="lbx-bot rv" style={{ "--i": 23 } as React.CSSProperties} data-inline-ai-launcher>
              <button
                type="button"
                className="lbx-bot-launch"
                onClick={() => window.dispatchEvent(new CustomEvent("zodo:shortcut-open-ai"))}
                aria-label="Ask ZodoBot"
                title="Ask ZodoBot"
              >
                <Icon name="sparkle" size={18} />
              </button>
              <span>
                <strong>Need help?</strong>
                <small>Ask ZodoBot to draft a reply</small>
              </span>
            </div>
          </Card>

          {showList ? (
            <Card className={cx("ib-list zm-inbox-card", selecting && "selecting")} d={80} data-testid="zodo-mail-list">
              <header className="ib-lhead rv" style={{ "--i": 0 } as React.CSSProperties}>
                <div>
                  <h3>{activeLabel ? `${folderLabel} · ${activeLabel.name}` : folderLabel}</h3>
                  <small>
                    {filteredEmails.length} conversation{filteredEmails.length === 1 ? "" : "s"}
                    {isRefreshing ? " · syncing…" : ""}
                  </small>
                </div>
                <div className="ib-fsel">
                  <TplSelect
                    value={selectedFolder}
                    onChange={changeFolder}
                    options={folderCounts.map((folder) => ({
                      value: folder.id,
                      label: `${folder.name}${folder.count ? ` (${folder.count})` : ""}`,
                      icon: FOLDER_ICON[folder.id] ?? "inbox",
                    }))}
                    align="end"
                  />
                </div>
                <button
                  ref={sortRef}
                  type="button"
                  className={cx("dots-btn", (sortOpen || filtersOn) && "on")}
                  onClick={() => setSortOpen((open) => !open)}
                  aria-label="Filter and sort emails"
                  aria-haspopup="menu"
                  aria-expanded={sortOpen}
                >
                  <Icon name="sliders" size={18} />
                </button>
                <TplPopover open={sortOpen} onClose={closeSort} anchor={sortRef} align="end" width={230}>
                  <div className="pop-label">Sort by</div>
                  <MenuItem icon="clock" active={sortPreference === "date"} onClick={() => setSortPreference("date")}>Date</MenuItem>
                  <MenuItem icon="user" active={sortPreference === "sender"} onClick={() => setSortPreference("sender")}>Sender</MenuItem>
                  <MenuItem icon="file" active={sortPreference === "subject"} onClick={() => setSortPreference("subject")}>Subject</MenuItem>
                  <hr />
                  <div className="pop-label">Show</div>
                  <MenuItem icon="mail" active={unreadFirst} onClick={() => setUnreadFirst((current) => !current)}>Unread first</MenuItem>
                  <MenuItem icon="star" active={starredFirst} onClick={() => setStarredFirst((current) => !current)}>Starred first</MenuItem>
                  <MenuItem icon="paperclip" active={attachmentsOnly} onClick={() => setAttachmentsOnly((current) => !current)}>With attachments</MenuItem>
                </TplPopover>
                <Menu
                  label="Mailbox actions"
                  items={[
                    { label: allSelected ? "Clear selection" : "Select all", icon: "checkCircle", run: handleSelectAll },
                    { label: "Refresh", icon: "refresh", run: () => void handleRefresh() },
                    { label: "Mailbox settings", icon: "gear", run: () => setShowMailboxSettings(true) },
                  ]}
                />
              </header>
              <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Search in emails…" className="rv ib-search" />

              {selecting ? (
                <div className="bulkbar ib-bulk">
                  <TplCheckbox checked={allSelected} mixed={!allSelected} onChange={handleSelectAll} label={allSelected ? "Clear selection" : "Select all emails"} />
                  <span>{selectedEmails.length} selected</span>
                  <span className="grow" />
                  <button type="button" className="icon-btn sm" onClick={() => void handleBulkAction("archive")} aria-label="Archive selected emails" data-tip="Archive">
                    <Icon name="archive" size={16} />
                  </button>
                  <button type="button" className="icon-btn sm danger" onClick={() => void handleBulkAction("delete")} aria-label="Delete selected emails" data-tip="Delete">
                    <Icon name="trash" size={16} />
                  </button>
                  <Menu
                    label="More bulk actions"
                    items={[
                      { label: "Mark as read", icon: "checkCircle", run: () => void handleBulkAction("read") },
                      { label: "Mark as unread", icon: "mail", run: () => void handleBulkAction("unread") },
                      "divider",
                      { label: "Star selected", icon: "star", run: () => void handleBulkStarSelected() },
                      { label: "Mark important", icon: "flag", run: () => void handleBulkMarkImportant() },
                      "divider",
                      selectedFolder === "spam"
                        ? { label: "Move to Inbox", icon: "inbox", run: () => void handleBulkAction("inbox") }
                        : { label: "Move to Spam", icon: "shield", run: () => void handleBulkAction("spam") },
                      ...(selectedFolder === "trash"
                        ? [{ label: "Delete permanently", icon: "trash", tone: "danger", run: () => void handleBulkAction("permanentDelete") }]
                        : []),
                    ]}
                  />
                  <button type="button" className="icon-btn sm" onClick={() => setSelectedEmails([])} aria-label="Clear selection">
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ) : null}

              {emailsLoading ? (
                <Empty icon="refresh" title="Loading mailbox…" body="Fetching the latest client and crew email." />
              ) : filteredEmails.length ? (
                <ul className="ib-items">
                  {filteredEmails.map((email, i) => (
                    <MailRow
                      key={email.id}
                      email={email}
                      index={i}
                      labels={availableLabels}
                      isSelected={selectedEmails.includes(email.id)}
                      isActive={activeEmail?.id === email.id}
                      selecting={selecting}
                      demoMode={demoMode}
                      onSelect={() => handleSelectEmail(email.id)}
                      onClick={() => void handleOpenEmail(email)}
                      onStar={() => void handleStarEmail(email.id)}
                      onMarkRead={() => void handleReadStatus(email.id, !email.read)}
                      onArchive={() => void handleArchiveEmail(email.id)}
                      onDelete={() => void handleDeleteEmail(email.id)}
                      onOpenLink={openLinkedRecord}
                    />
                  ))}
                </ul>
              ) : (
                <div className="lbx-empty">
                  <Illustration name={searchTerm ? "inspection" : "house"} />
                  <strong>{searchTerm ? "No emails found" : "No emails here"}</strong>
                  <p>{searchTerm ? `No emails match "${searchTerm}". Try a client name, address or subject.` : `Your ${folderLabel.toLowerCase()} is empty.`}</p>
                </div>
              )}
            </Card>
          ) : null}

          {showReader ? (
            <Card className="ib-read" d={160} aria-label="Email reader">
              {activeEmail ? (
                <MailReader
                  key={activeEmail.id}
                  email={activeEmail}
                  labels={availableLabels}
                  narrow={narrowMail}
                  demoMode={demoMode}
                  onClose={() => setActiveEmail(null)}
                  onReply={handleReply}
                  onReplyAll={handleReplyAll}
                  onForward={handleForward}
                  onEditDraft={handleEditDraft}
                  onStar={() => void handleStarEmail(activeEmail.id)}
                  onArchive={() => void handleArchiveEmail(activeEmail.id)}
                  onDelete={() => void handleDeleteEmail(activeEmail.id)}
                  onMoveToSpam={() => void handleMoveToSpam(activeEmail.id)}
                  onDeletePermanently={() => handlePermanentlyDeleteEmail(activeEmail.id)}
                  onMarkRead={() => void handleReadStatus(activeEmail.id, !activeEmail.read)}
                  onPrint={() => handlePrintEmail(activeEmail)}
                  onDownload={() => handleDownloadEmail(activeEmail)}
                  onToggleLabel={(labelId) => void handleToggleLabel(activeEmail.id, labelId)}
                  onToggleImportant={() => void handleToggleImportant(activeEmail.id)}
                  onSnooze={() => void handleSnoozeEmail(activeEmail.id)}
                  onOpenLink={openLinkedRecord}
                />
              ) : (
                <div className="ib-none" data-testid="zodo-mail-empty-reader">
                  <span className="lbx-none-art rv" style={{ "--i": 0 } as React.CSSProperties}>
                    <Illustration name="house" />
                  </span>
                  <h3 className="rv" style={{ "--i": 1 } as React.CSSProperties}>Select an email to read</h3>
                  <p className="rv" style={{ "--i": 2 } as React.CSSProperties}>
                    {unreadCount
                      ? `You have ${unreadCount} unread email${unreadCount === 1 ? "" : "s"} from clients and crews.`
                      : "Choose an email from the list to view its contents here."}
                  </p>
                  <div className="ib-none-btns rv" style={{ "--i": 3 } as React.CSSProperties}>
                    {unreadCount ? (
                      <button
                        type="button"
                        className="btn accent"
                        onClick={() => {
                          const next = emails
                            .filter((email) => email.folder === "inbox" && !email.read && !isEmailSnoozed(email))
                            .sort((a, b) => (b.sortAt || 0) - (a.sortAt || 0))[0];
                          if (!next) return;
                          if (selectedFolder !== "inbox") changeFolder("inbox");
                          void handleOpenEmail(next);
                        }}
                      >
                        <Icon name="mail" size={17} /> Read latest unread
                      </button>
                    ) : null}
                    <button type="button" className="btn soft" onClick={openCompose}>
                      <Icon name="edit" size={17} /> New email
                    </button>
                  </div>
                  <p className="ib-keys rv" style={{ "--i": 4 } as React.CSSProperties}>
                    <span>
                      <Kbd>↑</Kbd>
                      <Kbd>↓</Kbd> Navigate
                    </span>
                    <span>
                      <Kbd>R</Kbd> Reply
                    </span>
                    <span>
                      <Kbd>E</Kbd> Archive
                    </span>
                  </p>
                </div>
              )}
            </Card>
          ) : null}
        </div>
      </div>

      {mailboxDialog}

      {/* Compose Email Dialog */}
      <ComposeEmailDialog
        isOpen={showCompose}
        onClose={() => {
          setShowCompose(false);
          setReplyToEmail(undefined);
          setForwardEmail(undefined);
          setComposePreset(undefined);
          setEditingDraftId(undefined);
          void loadEmails();
        }}
        replyTo={replyToEmail}
        forwardEmail={forwardEmail}
        preset={composePreset}
        draftId={editingDraftId}
      />

      <AlertDialog open={Boolean(deleteConfirmation)} onOpenChange={(open) => !open && setDeleteConfirmation(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteConfirmation?.count === 1 ? "Delete this email permanently?" : `Delete ${deleteConfirmation?.count || 0} emails permanently?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteConfirmation?.count === 1
                ? "Do you really want to delete this email? It cannot be recovered after this action and will be removed from Inbox, Spam, Trash, and every other folder."
                : `Do you really want to delete these ${deleteConfirmation?.count || 0} emails? They cannot be recovered after this action and will be removed from every folder.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void confirmDeleteEmails();
              }}
              className="bg-destructive text-white hover:bg-[#B91C1C]"
            >
              Yes, Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default LetterBoxPage;
