// src/pages/LetterBox.tsx

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import "@/styles/zodo-mail-reference.css";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { NotificationBell } from "@/components/NotificationBell";
import { useToast } from "@/components/ui/use-toast";
import { zfPrompt, captureEditorRange, restoreEditorRange } from "@/components/forms/ZfPrompt";
import { cn } from "@/lib/utils";
import useIsMobile from "@/hooks/useIsMobile";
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
import {
  Bell,
  Search,
  Inbox,
  Send,
  FileText,
  Archive,
  Trash2,
  Edit,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  StarOff,
  Mail,
  MailOpen,
  MailPlus,
  Reply,
  ReplyAll,
  Forward,
  MoreVertical,
  MoreHorizontal,
  Paperclip,
  Image as ImageIcon,
  Link2,
  Smile,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  AlignLeft,
  X,
  Check,
  CheckCheck,
  Clock,
  Calendar,
  Tag,
  Tags,
  Flag,
  AlertCircle,
  Circle,
  CircleDot,
  Folder,
  FolderPlus,
  Settings,
  RefreshCw,
  Filter,
  SlidersHorizontal,
  Download,
  Printer,
  ExternalLink,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Users,
  UserPlus,
  AtSign,
  Hash,
  Sparkles,
  Zap,
  Bot,
  Cloud,
  CheckCircle2,
  ArrowUpRight,
  ArrowLeft,
  CornerUpLeft,
  CornerUpRight,
  Maximize2,
  Minimize2,
  Move,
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
}: {
  isOpen: boolean;
  onClose: () => void;
  replyTo?: Email;
  forwardEmail?: Email;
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
          <DialogTitle>{replyTo ? "Reply" : forwardEmail ? "Forward" : "New Message"}</DialogTitle>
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
                <Button className="bg-primary hover:bg-primary/90 text-white rounded-md" onClick={handleSend} disabled={isSending}>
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
// EMAIL LIST ITEM COMPONENT
// ============================================

const ZODO_MAIL_CATEGORY_STYLES: Record<string, { background: string; color: string }> = {
  clients: { background: "hsl(var(--success-soft))", color: "hsl(var(--success-ink))" },
  finance: { background: "hsl(var(--info-soft))", color: "hsl(var(--info-ink))" },
  marketing: { background: "hsl(var(--warning-soft))", color: "hsl(var(--warning-ink))" },
  personal: { background: "hsl(var(--pink-soft))", color: "hsl(var(--pink))" },
  projects: { background: "hsl(var(--warning-soft))", color: "hsl(var(--warning-ink))" },
  social: { background: "hsl(var(--pink-soft))", color: "hsl(var(--pink))" },
  urgent: { background: "hsl(var(--destructive-soft))", color: "hsl(var(--destructive-ink))" },
  work: { background: "hsl(var(--primary-soft))", color: "hsl(var(--primary))" },
  updates: { background: "hsl(var(--success-soft))", color: "hsl(var(--success-ink))" },
};

const ZodoMailSidebarArtwork = () => (
  <svg viewBox="0 0 160 90" fill="none" aria-hidden="true">
    <g fill="#efeaff"><ellipse cx="30" cy="20" rx="20" ry="6" /><ellipse cx="140" cy="30" rx="18" ry="5" /></g>
    <g transform="translate(10, 15) rotate(-15)">
      <path d="M10 20 L40 5 L25 30 Z" fill="#b3a0fc" />
      <path d="M25 30 L40 5 L15 35 Z" fill="#7c5cf0" />
    </g>
    <g transform="translate(45, 18)">
      <rect x="0" y="16" width="70" height="46" rx="6" fill="#8a6cf6" />
      <rect x="8" y="0" width="54" height="36" rx="4" fill="#fff" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.1))" />
      <rect x="14" y="8" width="42" height="3" rx="1.5" fill="#d9d2f6" />
      <rect x="14" y="15" width="42" height="3" rx="1.5" fill="#d9d2f6" />
      <rect x="14" y="22" width="28" height="3" rx="1.5" fill="#d9d2f6" />
      <path d="M0 22 L35 44 L70 22" stroke="#6c5ce7" strokeWidth="2.5" />
    </g>
    <path d="M135 15 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 Z" fill="#f5c542" />
    <path d="M30 65 l1.5 3 l3 1.5 l-3 1.5 l-1.5 3 l-1.5 -3 l-3 -1.5 l3 -1.5 Z" fill="#f5c542" />
  </svg>
);

const ZodoMailStorageArtwork = () => (
  <svg viewBox="0 0 60 50" fill="none" aria-hidden="true">
    <rect x="10" y="8" width="40" height="34" rx="6" fill="#8a6cf6" />
    <ellipse cx="30" cy="8" rx="20" ry="5" fill="#b3a0fc" />
    <rect x="14" y="16" width="32" height="4" rx="2" fill="#c3b4f9" />
    <rect x="14" y="26" width="32" height="4" rx="2" fill="#c3b4f9" />
    <circle cx="42" cy="34" r="3" fill="#f5c542" />
  </svg>
);

const ZodoMailHeroArtwork = () => (
  <svg viewBox="0 0 220 100" fill="none" aria-hidden="true">
    <g fill="#efeaff"><ellipse cx="40" cy="20" rx="30" ry="8" /><ellipse cx="190" cy="30" rx="26" ry="7" /></g>
    <g transform="translate(170, 15) rotate(-20)">
      <path d="M0 15 L25 0 L15 22 Z" fill="#b3a0fc" />
      <path d="M15 22 L25 0 L8 25 Z" fill="#7c5cf0" />
    </g>
    <g transform="translate(80, 20)">
      <rect x="0" y="24" width="90" height="60" rx="8" fill="#7c5cf0" filter="drop-shadow(0 6px 14px rgba(108,92,231,0.3))" />
      <rect x="10" y="4" width="70" height="46" rx="5" fill="#fff" />
      <g fill="#d9d2f6"><rect x="18" y="14" width="54" height="4" rx="2" /><rect x="18" y="22" width="54" height="4" rx="2" /><rect x="18" y="30" width="36" height="4" rx="2" /></g>
      <circle cx="72" cy="40" r="4" fill="#f5c542" />
      <path d="M0 32 L45 58 L90 32" stroke="#5845eb" strokeWidth="3" />
    </g>
    <g transform="translate(20, 50)">
      <path d="M12 25 q -2 -16 8 -24 q 4 14 -8 24 Z" fill="#4ecb8d" />
      <path d="M15 25 q 8 -12 18 -14 q -4 12 -18 14 Z" fill="#2eb877" />
      <path d="M8 25 h20 l-3 16 h-14 Z" fill="#8a6cf6" />
    </g>
  </svg>
);

const ZodoMailEmptyArtwork = () => (
  <svg viewBox="0 0 200 150" fill="none" aria-hidden="true">
    <g fill="#efeaff"><ellipse cx="30" cy="20" rx="20" ry="6" /><ellipse cx="170" cy="30" rx="25" ry="7" /></g>
    <g transform="translate(30, 25)">
      <rect width="140" height="95" rx="10" fill="#fff" stroke="#e2e8f0" strokeWidth="2" filter="drop-shadow(0 10px 20px rgba(108,92,231,0.15))" />
      <rect x="8" y="8" width="124" height="79" rx="6" fill="#f8f6ff" />
      <g transform="translate(32, 18)">
        <rect y="14" width="60" height="40" rx="5" fill="#7c5cf0" />
        <path d="M0 14 L30 32 L60 14" stroke="#5845eb" strokeWidth="2.5" />
        <circle cx="50" cy="10" r="8" fill="#6c5ce7" />
        <text x="50" y="13" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="bold">@</text>
      </g>
      <path d="M60 95 h20 l4 14 h-28 Z" fill="#cbd5e1" />
      <rect x="46" y="109" width="48" height="5" rx="2.5" fill="#94a3b8" />
    </g>
    <g transform="translate(10, 80)">
      <path d="M12 30 q -2 -20 10 -30 q 4 18 -10 30 Z" fill="#4ecb8d" />
      <path d="M15 30 q 10 -15 22 -18 q -4 15 -22 18 Z" fill="#2eb877" />
      <path d="M8 30 h20 l-3 18 h-14 Z" fill="#8a6cf6" />
    </g>
    <path d="M175 60 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#f5c542" />
  </svg>
);

const ZodoBotArtwork = () => (
  <svg viewBox="0 0 120 100" fill="none" aria-hidden="true">
    <path d="M10 20 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 Z" fill="#ffd700" />
    <path d="M100 15 l1.5 3 l3 1.5 l-3 1.5 l-1.5 3 l-1.5 -3 l-3 -1.5 l3 -1.5 Z" fill="#6366f1" />
    <g transform="translate(30, 20)">
      <rect x="10" y="10" width="50" height="38" rx="16" fill="#fff" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.12))" />
      <rect x="16" y="16" width="38" height="24" rx="10" fill="#1e1e38" />
      <circle cx="28" cy="28" r="4.5" fill="#00cfe8" /><circle cx="42" cy="28" r="4.5" fill="#00cfe8" />
      <path d="M30 34 Q35 38 40 34" stroke="#00cfe8" strokeWidth="2" strokeLinecap="round" />
      <rect x="33" y="2" width="4" height="9" rx="2" fill="#6c5ce7" /><circle cx="35" cy="2" r="3.5" fill="#00cfe8" />
      <path d="M18 50 C18 42 52 42 52 50 V70 H18 Z" fill="#fff" />
      <rect x="24" y="52" width="22" height="12" rx="4" fill="#6c5ce7" />
      <g transform="translate(50, 48) rotate(-30)"><rect width="10" height="22" rx="5" fill="#fff" stroke="#e2e8f0" /><circle cx="5" cy="22" r="5" fill="#6c5ce7" /></g>
    </g>
  </svg>
);

const EmailListItem = ({
  email,
  labels,
  isSelected,
  isActive,
  isMobile = false,
  onSelect,
  onClick,
  onStar,
  onMarkRead,
  onArchive,
  onDelete,
}: {
  email: Email;
  labels: EmailLabel[];
  isSelected: boolean;
  isActive: boolean;
  isMobile?: boolean;
  onSelect: () => void;
  onClick: () => void;
  onStar: () => void;
  onMarkRead: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) => {
  const emailLabels = labels.filter((l) => email.labels.includes(l.id));

  if (!isMobile) {
    const category = emailLabels[0]?.name || (email.important ? "Urgent" : "Updates");
    const categoryStyle =
      ZODO_MAIL_CATEGORY_STYLES[category.toLowerCase()] ||
      ZODO_MAIL_CATEGORY_STYLES.updates;

    return (
      <motion.div
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn("zm-email-row", isActive && "active", !email.read && "unread")}
        onClick={onClick}
        data-testid="zodo-mail-row"
        data-email-id={email.id}
      >
        <div className="zm-email-left" onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            className="email-check"
            checked={isSelected}
            onChange={onSelect}
            aria-label={`Select email from ${email.from.name}`}
          />
          <button
            type="button"
            className={cn("zm-star-icon", email.starred && "starred")}
            onClick={onStar}
            aria-label={email.starred ? "Unstar email" : "Star email"}
          >
            <Star size={14} fill={email.starred ? "currentColor" : "none"} />
          </button>
          {email.from.avatar ? (
            <img
              src={email.from.avatar}
              alt=""
              className="zm-sender-avatar object-cover"
            />
          ) : (
            <div className="zm-sender-avatar">{getInitials(email.from.name)}</div>
          )}
        </div>
        <div className="zm-sender-info" title={email.from.name}>
          <span className="truncate">{email.from.name}</span>
          <CheckCircle2 className="zm-verified-badge shrink-0" size={12} aria-label="Verified sender" />
        </div>
        <div className="zm-email-body-preview">
          <span className="zm-email-subj">{email.subject}</span>
          <span className="zm-email-snippet">- {email.preview}</span>
        </div>
        <div className="zm-email-right">
          {email.folder === "sent" && email.trackOpens ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-2" title={email.firstOpenedAt ? `Open detected ${new Date(email.firstOpenedAt).toLocaleString()}` : "No open detected yet"}>
              <Eye size={12} aria-hidden="true" />
              {email.firstOpenedAt ? "Open detected" : "Not detected"}
            </span>
          ) : null}
          {email.hasAttachments ? <Paperclip size={12} className="text-muted-foreground" aria-label="Has attachments" /> : null}
          <span className="zm-cat-tag" style={categoryStyle}>{category}</span>
          <span className="zm-email-time">{email.time || email.date}</span>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      className={cn(
        "flex items-center gap-3 px-4 py-3 cursor-pointer border-b border-[rgba(15,23,42,0.06)] transition-all group",
        isActive
          ? "bg-primary/10 border-l-4 border-l-[#8b5cf6]"
          : "hover:bg-soft",
        !email.read && "bg-blue-50/50"
      )}
      onClick={onClick}
    >
      {/* Checkbox & Star */}
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {!isMobile ? (
          <Checkbox
            checked={isSelected}
            onCheckedChange={onSelect}
            className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
          />
        ) : null}
        <button
          onClick={onStar}
          className="p-1 rounded-md hover:bg-slate-200 transition-colors"
        >
          {email.starred ? (
            <Star size={16} className="text-warning-ink fill-[#FBBF24]" />
          ) : (
            <Star size={16} className="text-ink-2 group-hover:text-ink-2" />
          )}
        </button>
        {email.important && (
          <Flag size={14} className="text-red-500 fill-red-500" />
        )}
      </div>

      {/* Avatar */}
      {email.from.avatar ? (
        <img
          src={email.from.avatar}
          alt={email.from.name}
          className="w-10 h-10 rounded-full object-cover flex-shrink-0"
        />
      ) : (
        <div className="w-10 h-10 rounded-full bg-soft flex items-center justify-center text-foreground text-sm font-bold flex-shrink-0">
          {getInitials(email.from.name)}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={cn(
            "font-medium truncate",
            !email.read ? "text-foreground font-semibold" : "text-ink-2"
          )}>
            {email.from.name}
          </span>
          {!email.read && (
            <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className={cn(
            "truncate",
            !email.read ? "text-foreground font-medium" : "text-muted-foreground"
          )}>
            {email.subject}
          </span>
        </div>
        <p className="text-sm text-ink-2 truncate">{email.preview}</p>
      </div>

      {/* Meta */}
      <div className="flex flex-col items-end gap-1 flex-shrink-0">
        <span className={cn(
          "text-xs whitespace-nowrap",
          !email.read ? "text-primary font-semibold" : "text-ink-2"
        )}>
          {email.date}, {email.time}
        </span>
        <div className="flex items-center gap-1">
          {email.hasAttachments && (
            <Paperclip size={12} className="text-ink-2" />
          )}
          {emailLabels.slice(0, 2).map((label) => (
            <span
              key={label.id}
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: label.color }}
            />
          ))}
        </div>
      </div>

      {/* Quick Actions (on hover) */}
      {!isMobile ? (
      <div
        className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={(e) => e.stopPropagation()}
      >
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={onArchive}
                className="p-1.5 rounded-md hover:bg-slate-200 text-ink-2 transition-colors"
              >
                <Archive size={14} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Archive</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={onDelete}
                className="p-1.5 rounded-md hover:bg-red-100 text-ink-2 hover:text-red-500 transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Delete</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={onMarkRead}
                className="p-1.5 rounded-md hover:bg-slate-200 text-ink-2 transition-colors"
              >
                {email.read ? <Mail size={14} /> : <MailOpen size={14} />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{email.read ? "Mark as Unread" : "Mark as Read"}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      ) : null}
    </motion.div>
  );
};

// ============================================
// EMAIL DETAIL VIEW COMPONENT
// ============================================

const EmailDetailView = ({
  email,
  labels,
  isMobile = false,
  onClose,
  onReply,
  onReplyAll,
  onForward,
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
}: {
  email: Email;
  labels: EmailLabel[];
  isMobile?: boolean;
  onClose: () => void;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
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
}) => {
  const emailLabels = labels.filter((l) => email.labels.includes(l.id));

  if (!isMobile) {
    return (
      <motion.div
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 12 }}
        className="zm-reader-content show"
        data-testid="zodo-mail-reader"
      >
        <div className="zm-reader-top-actions">
          <button type="button" className="zm-reader-btn" onClick={onClose} aria-label="Close reader">
            <X size={14} />
          </button>
          <div className="zm-reader-btn-group">
            <button
              type="button"
              className="zm-reader-btn"
              onClick={() => window.dispatchEvent(new CustomEvent("zodo:shortcut-open-ai"))}
              aria-label="Ask ZodoBot"
              title="Ask ZodoBot"
            >
              <Bot size={13} />
            </button>
            <button type="button" className="zm-reader-btn" onClick={onArchive} aria-label="Archive email">
              <Archive size={13} />
            </button>
            <button type="button" className="zm-reader-btn" onClick={onDelete} aria-label="Delete email">
              <Trash2 size={13} />
            </button>
            <button type="button" className="zm-reader-btn" onClick={onMarkRead} aria-label={email.read ? "Mark unread" : "Mark read"}>
              {email.read ? <Mail size={13} /> : <MailOpen size={13} />}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="zm-reader-btn" aria-label="More email actions">
                  <MoreHorizontal size={13} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-lg">
                <DropdownMenuItem onClick={onPrint}>
                  <Printer size={14} className="mr-2" /> Print
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDownload}>
                  <Download size={14} className="mr-2" /> Download
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Tag size={14} className="mr-2" /> Labels
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {labels.map((label) => (
                      <DropdownMenuItem key={label.id} onClick={() => onToggleLabel(label.id)}>
                        <span className="mr-2 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: label.color }} />
                        {label.name}
                        {email.labels.includes(label.id) ? <Check size={14} className="ml-auto" /> : null}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onToggleImportant}>
                  <Flag size={14} className="mr-2" />
                  {email.important ? "Remove Important" : "Mark Important"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onSnooze}>
                  <Clock size={14} className="mr-2" /> Snooze
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMoveToSpam}>
                  <AlertCircle size={14} className="mr-2" />
                  {email.folder === "spam" ? "Move to Inbox" : "Move to Spam"}
                </DropdownMenuItem>
                {email.folder === "trash" ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onDeletePermanently} className="text-red-600 focus:text-red-600">
                      <Trash2 size={14} className="mr-2" /> Delete Permanently
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <h3 className="zm-reader-subject">{email.subject}</h3>
        {email.folder === "sent" && email.trackOpens ? (
          <p className="mb-2 inline-flex items-center gap-1 text-xs text-ink-2" title="An image load can be automated or blocked; this does not confirm the message was read.">
            <Eye size={13} aria-hidden="true" />
            {email.firstOpenedAt ? `Open detected ${new Date(email.firstOpenedAt).toLocaleString()}` : "No open detected yet"}
          </p>
        ) : null}
        <div className="zm-reader-sender-row">
          {email.from.avatar ? (
            <img src={email.from.avatar} alt="" className="zm-reader-avatar object-cover" />
          ) : (
            <div className="zm-reader-avatar">{getInitials(email.from.name)}</div>
          )}
          <div className="zm-reader-sender-meta">
            <div className="zm-reader-name">
              <span>{email.from.name}</span>
              <CheckCircle2 className="zm-verified-badge" size={12} aria-label="Verified sender" />
            </div>
            <div className="zm-reader-email">{email.from.email}</div>
          </div>
          <span className="zm-reader-date">{email.time || email.date}</span>
        </div>

        <div className="zm-reader-body" dangerouslySetInnerHTML={{ __html: email.body }} />

        {email.hasAttachments && email.attachments?.length ? (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-[11px] font-bold text-muted-foreground">Attachments ({email.attachments.length})</p>
            {email.attachments.map((attachment) => (
              <button
                key={attachment.id}
                type="button"
                onClick={() => attachment.url && window.open(attachment.url, "_blank", "noopener,noreferrer")}
                className="flex w-full items-center gap-2 rounded-lg border border-border bg-soft px-3 py-2 text-left"
              >
                <Paperclip size={13} className="text-primary" />
                <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink-2">{attachment.name}</span>
                <span className="text-[10px] text-muted-foreground">{attachment.size}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="zm-reader-bottom-actions">
          <button type="button" className="zm-reply-btn" onClick={onReply}>
            <Reply size={13} /> Reply
          </button>
          <button type="button" className="zm-outline-btn inline-flex items-center gap-1.5" onClick={onReplyAll}>
            <ReplyAll size={13} /> Reply All
          </button>
          <button type="button" className="zm-outline-btn inline-flex items-center gap-1.5" onClick={onForward}>
            <Forward size={13} /> Forward
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 50 }}
      className="h-full flex flex-col bg-card"
    >
      {/* Header */}
      <div className={cn("flex items-center justify-between border-b border-[rgba(15,23,42,0.06)]", isMobile ? "p-3" : "p-4")}>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className={cn("h-9 w-9 rounded-md", isMobile ? "inline-flex" : "lg:hidden")}
          >
            <ArrowLeft size={18} />
          </Button>
          <h2 className={cn("font-semibold text-foreground truncate", isMobile ? "max-w-[190px] text-base" : "max-w-[400px] text-lg")}>
            {email.subject}
          </h2>
        </div>

        {email.folder === "sent" && email.trackOpens ? (
          <p className="px-3 py-2 text-xs text-ink-2" title="An image load does not confirm the message was read.">
            {email.firstOpenedAt ? `Open detected ${new Date(email.firstOpenedAt).toLocaleString()}` : "No open detected yet"}
          </p>
        ) : null}

        <div className="flex items-center gap-1">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onArchive}
                  className="h-9 w-9 rounded-md"
                >
                  <Archive size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Archive</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onDelete}
                  className="h-9 w-9 rounded-md text-red-500 hover:text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onMarkRead}
                  className="h-9 w-9 rounded-md"
                >
                  {email.read ? <Mail size={18} /> : <MailOpen size={18} />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{email.read ? "Mark as Unread" : "Mark as Read"}</TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-md">
                  <MoreVertical size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-md">
                <DropdownMenuItem onClick={onPrint} className="rounded-md">
                  <Printer size={14} className="mr-2" />
                  Print
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDownload} className="rounded-md">
                  <Download size={14} className="mr-2" />
                  Download
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="rounded-md">
                    <Tag size={14} className="mr-2" />
                    Labels
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="rounded-md">
                    {labels.map((label) => (
                      <DropdownMenuItem key={label.id} onClick={() => onToggleLabel(label.id)} className="rounded-md">
                        <span
                          className="w-3 h-3 rounded-full mr-2"
                          style={{ backgroundColor: label.color }}
                        />
                        {label.name}
                        {email.labels.includes(label.id) ? <Check size={14} className="ml-auto" /> : null}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onMoveToSpam} className="rounded-md">
                  <AlertCircle size={14} className="mr-2" />
                  {email.folder === "spam" ? "Move to Inbox" : "Move to Spam"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onToggleImportant} className="rounded-md">
                  <Flag size={14} className="mr-2" />
                  {email.important ? "Remove Important" : "Mark as Important"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onSnooze} className="rounded-md">
                  <Clock size={14} className="mr-2" />
                  Snooze
                </DropdownMenuItem>
                {email.folder === "trash" ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onDeletePermanently} className="rounded-md text-red-600 focus:text-red-600">
                      <Trash2 size={14} className="mr-2" />
                      Delete Permanently
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </TooltipProvider>
        </div>
      </div>

      {/* Email Content */}
      <div className={cn("flex-1 overflow-y-auto", isMobile ? "p-4" : "p-6")}>
        {/* Sender Info */}
        <div className={cn("mb-6", isMobile ? "space-y-4" : "flex items-start justify-between")}>
          <div className="flex items-start gap-4">
            {email.from.avatar ? (
              <img
                src={email.from.avatar}
                alt={email.from.name}
                className="w-12 h-12 rounded-full object-cover"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-soft flex items-center justify-center text-foreground font-bold">
                {getInitials(email.from.name)}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{email.from.name}</span>
                <button onClick={onStar}>
                  {email.starred ? (
                    <Star size={16} className="text-warning-ink fill-[#FBBF24]" />
                  ) : (
                    <Star size={16} className="text-ink-2 hover:text-ink-2" />
                  )}
                </button>
              </div>
              <p className="text-sm text-muted-foreground">{email.from.email}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs text-ink-2">to me</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="text-xs text-ink-2 hover:text-ink-2">
                      <ChevronDown size={12} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64 rounded-md p-3">
                    <div className="space-y-2 text-sm">
                      <div>
                        <span className="text-ink-2">From:</span>{" "}
                        <span className="text-ink-2">{email.from.email}</span>
                      </div>
                      <div>
                        <span className="text-ink-2">To:</span>{" "}
                        <span className="text-ink-2">{email.to.map((t) => t.email).join(", ")}</span>
                      </div>
                      {email.cc && email.cc.length > 0 && (
                        <div>
                          <span className="text-ink-2">Cc:</span>{" "}
                          <span className="text-ink-2">{email.cc.map((recipient) => recipient.email).join(", ")}</span>
                        </div>
                      )}
                      {email.bcc && email.bcc.length > 0 && (
                        <div>
                          <span className="text-ink-2">Bcc:</span>{" "}
                          <span className="text-ink-2">{email.bcc.map((recipient) => recipient.email).join(", ")}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-ink-2">Date:</span>{" "}
                        <span className="text-ink-2">{email.date} at {email.time}</span>
                      </div>
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
          <div className={cn(isMobile ? "space-y-2" : "text-right")}>
            <span className="text-sm text-muted-foreground">{email.date}, {email.time}</span>
            <div className={cn("flex items-center gap-1 mt-2", isMobile ? "justify-start flex-wrap" : "justify-end")}>
              {emailLabels.map((label) => (
                <span
                  key={label.id}
                  className="px-2 py-0.5 rounded-md text-xs font-medium text-foreground"
                  style={{ backgroundColor: label.color }}
                >
                  {label.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Email Body */}
        <div
          className="prose prose-sm max-w-none text-ink-2"
          dangerouslySetInnerHTML={{ __html: email.body }}
        />

        {/* Attachments */}
        {email.hasAttachments && email.attachments && (
          <div className="mt-8 pt-6 border-t border-[rgba(15,23,42,0.06)]">
            <h4 className="text-sm font-semibold text-foreground mb-3">
              Attachments ({email.attachments.length})
            </h4>
            <div className={cn("flex flex-wrap gap-3", isMobile && "flex-col")}>
              {email.attachments.map((attachment) => (
                <motion.div
                  key={attachment.id}
                  whileHover={{ y: -2 }}
                  onClick={() => {
                    if (attachment.url) {
                      window.open(attachment.url, "_blank", "noopener,noreferrer");
                    }
                  }}
                  className="flex items-center gap-3 px-4 py-3 bg-soft rounded-md border border-[rgba(15,23,42,0.06)] hover:border-primary/30 hover:shadow-md transition-all cursor-pointer group"
                >
                  <span className="text-2xl">{getAttachmentIcon(attachment.type)}</span>
                  <div>
                    <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                      {attachment.name}
                    </p>
                    <p className="text-xs text-ink-2">{attachment.size}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (attachment.url) {
                        window.open(attachment.url, "_blank", "noopener,noreferrer");
                      }
                    }}
                  >
                    <Download size={14} />
                  </Button>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Reply Actions */}
      <div className="p-4 border-t border-[rgba(15,23,42,0.06)] bg-soft">
        <div className={cn("flex items-center gap-3", isMobile && "grid grid-cols-1")}>
          <Button
            onClick={onReply}
            variant="outline"
            className="flex-1 rounded-md border-[rgba(15,23,42,0.06)] hover:border-primary hover:text-primary"
          >
            <CornerUpLeft size={16} className="mr-2" />
            Reply
          </Button>
          <Button
            onClick={onReplyAll}
            variant="outline"
            className="flex-1 rounded-md border-[rgba(15,23,42,0.06)] hover:border-primary hover:text-primary"
          >
            <ReplyAll size={16} className="mr-2" />
            Reply All
          </Button>
          <Button
            onClick={onForward}
            variant="outline"
            className="flex-1 rounded-md border-[rgba(15,23,42,0.06)] hover:border-primary hover:text-primary"
          >
            <CornerUpRight size={16} className="mr-2" />
            Forward
          </Button>
        </div>
      </div>
    </motion.div>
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
  const { isMobile, width } = useIsMobile();
  const { toast } = useToast();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const compactMailView = !isMobile && width <= 1200;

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

  // If IMAP is configured but we have no imported emails yet, try one silent sync.
  useEffect(() => {
    if (!emailConfigured?.imap || emailsLoading || emails.length > 0 || autoSyncAttemptedRef.current) {
      return;
    }

    autoSyncAttemptedRef.current = true;
    let cancelled = false;

    const syncMailbox = async () => {
      setIsRefreshing(true);
      try {
        const result = await fetchEmailsNow();
        if (cancelled) return;

        await loadEmails(true);
        if (cancelled || result.fetched <= 0) return;

        toast({
          title: "Mailbox Synced",
          description: `${result.fetched} email(s) imported into Zodo Mail.`,
        });
      } catch (err) {
        console.error("Initial mailbox sync failed:", err);
      } finally {
        if (!cancelled) {
          setIsRefreshing(false);
        }
      }
    };

    void syncMailbox();

    return () => {
      cancelled = true;
    };
  }, [emailConfigured, emailsLoading, emails.length, loadEmails, toast]);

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
      await loadEmails(true);
      if (result.fetched > 0) {
        toast({ title: "New Emails", description: `${result.fetched} new email(s) received.` });
      } else {
        toast({ title: "Up to Date", description: "No new emails found." });
      }
    } catch {
      toast({ title: "Refresh Failed", description: "Could not fetch emails.", variant: "destructive" });
    } finally {
      setIsRefreshing(false);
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
      if (settings.imap.configured) {
        await fetchEmailsNow();
      }
      toast({
        title: "Mailbox Connected",
        description: "Your personal Zodo Mail settings were saved successfully.",
      });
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

  // Config guard: show setup prompt if email not configured
  if (emailConfigured && !emailConfigured.smtp && !emailConfigured.imap) {
    return (
      <div className="flex h-screen items-center justify-center bg-soft">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full mx-4"
        >
          <div className="bg-card rounded-2xl card-shadow p-8 text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Settings size={28} className="text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">Set Up Your Mailbox</h2>
            <p className="text-muted-foreground text-sm mb-6">
              Each employee uses their own mailbox in Zodo Mail. Connect your personal SMTP and IMAP settings here to send and receive only your own email.
            </p>
            <div className="space-y-3 text-left mb-6">
              <div className="flex items-center gap-3 px-4 py-3 bg-[#FF7B36]/5 rounded-lg border border-[#FF7B36]/20 text-sm text-[#FF7B36]">
                <AlertCircle size={16} className="flex-shrink-0" />
                <span>SMTP not configured — cannot send emails</span>
              </div>
              <div className="flex items-center gap-3 px-4 py-3 bg-[#FF7B36]/5 rounded-lg border border-[#FF7B36]/20 text-sm text-[#FF7B36]">
                <AlertCircle size={16} className="flex-shrink-0" />
                <span>IMAP not configured — cannot receive emails</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMailboxSettings(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-xl font-medium text-sm hover:bg-primary/90 transition-colors"
            >
              <Settings size={16} />
              Set Up My Mailbox
            </button>
          </div>
        </motion.div>
        <MailboxSettingsDialog
          open={showMailboxSettings}
          onOpenChange={setShowMailboxSettings}
          form={mailboxForm}
          onFormChange={(updater) => setMailboxForm((current) => updater(current))}
          onSave={() => void handleSaveMailboxSettings()}
          saving={mailboxSaving}
        />
      </div>
    );
  }

  return (
    <div className="zodo-mail-reference flex h-screen overflow-hidden bg-[#f0f2f8]" data-testid="zodo-mail-workspace">

      <main
        className={cn(
          "flex-1 flex flex-col overflow-hidden transition-all duration-300"
        )}
      >
        {/* Header */}
        <header className={cn("crm-module-header sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-[rgba(15,23,42,0.06)]", !isMobile && "hidden")}>
          <div className={cn(isMobile ? "px-3 py-3" : "px-6 py-4")}>
            <div className="crm-toolbar-row gap-3">
              {/* Title & Breadcrumb */}
              <div className="crm-toolbar-meta">
                <div className="crm-toolbar-breadcrumb hidden sm:flex mb-1">
                  <span>Dashboard</span>
                  <ChevronRight size={14} />
                  <span className="crm-toolbar-breadcrumb-current">Zodo Mail</span>
                </div>
                <h1 className="crm-toolbar-title">Zodo Mail</h1>
              </div>

              {/* Header Actions */}
              <div className={cn("crm-toolbar-actions", isMobile && "gap-2")}>
                {emailConfigured?.mailboxAddress ? (
                  <Badge variant="outline" className="hidden md:inline-flex border-[rgba(15,23,42,0.08)] bg-card text-foreground">
                    {emailConfigured.mailboxAddress}
                  </Badge>
                ) : null}

                <Button
                  variant="outline"
                  onClick={() => setShowMailboxSettings(true)}
                  className="crm-toolbar-button crm-toolbar-button-secondary hidden sm:inline-flex"
                >
                  <Settings size={16} className="mr-2" />
                  My Mailbox
                </Button>

                <NotificationBell
                  buttonClassName={cn("border-0 bg-white/5 hover:bg-slate-200", isMobile ? "p-2" : "p-2.5")}
                  iconClassName="text-ink-2"
                  iconSize={isMobile ? 18 : 20}
                />

                <div className={cn("flex items-center gap-3 pl-3 border-l border-[rgba(15,23,42,0.06)]", isMobile && "gap-2 pl-2")}>
                  <div className="h-10 w-10 rounded-md bg-soft flex items-center justify-center text-foreground font-bold ">
                    {profile.initials}
                  </div>
                  <div className="hidden sm:block">
                    <p className="max-w-40 truncate text-sm font-semibold text-foreground" title={profile.name}>{profile.name}</p>
                    <p className="max-w-40 truncate text-xs text-muted-foreground" title={profile.role}>{profile.role}</p>
                  </div>
                  <ChevronDown size={16} className="text-ink-2" />
                </div>
              </div>
            </div>
          </div>
        </header>

        {!isMobile ? (
          <header className="top-header zm-top-header" data-testid="zodo-mail-header">
            <div className="zm-header-left">
              <div className="zm-search-box">
                <Search className="zm-search-icon" size={14} />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search emails, contacts, files..."
                  aria-label="Search emails, contacts, files"
                />
                <span className="zm-shortcut-tag">Ctrl + K</span>
              </div>
            </div>
            <div className="zm-header-right">
              <button type="button" className="fm-sync-btn" onClick={() => void handleRefresh()} disabled={isRefreshing}>
                <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} /> Refresh
              </button>
              <button
                type="button"
                className="sp-live-btn active"
                onClick={() => setShowMailboxSettings(true)}
                title={emailConfigured?.mailboxAddress || "Open mailbox settings"}
              >
                <RefreshCw size={13} /> Live Sync
              </button>
              <button
                type="button"
                className="zm-top-compose-btn"
                onClick={() => {
                  setReplyToEmail(undefined);
                  setForwardEmail(undefined);
                  setShowCompose(true);
                }}
                data-testid="zodo-mail-compose"
              >
                <Edit size={14} /> Compose <ChevronDown size={11} />
              </button>
              <NotificationBell
                buttonClassName="border-0 bg-transparent p-2 hover:bg-soft"
                iconClassName="text-muted-foreground"
                iconSize={18}
              />
              <button type="button" className="fm-profile" onClick={() => setShowMailboxSettings(true)} aria-label="Open mailbox settings">
                <span className="header-avatar fm-avatar">{profile.initials}</span>
                <span className="fm-profile-info">
                  <span className="fm-profile-name max-w-40 truncate" title={profile.name}>{profile.name}</span>
                  <span className="fm-profile-role max-w-40 truncate" title={profile.role}>{profile.role}</span>
                </span>
              </button>
            </div>
          </header>
        ) : null}

        {/* Main Layout */}
        {isMobile ? (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {activeEmail ? (
              <div className="zodo-mail-mobile-reader flex-1 bg-card">
                <EmailDetailView
                  email={activeEmail}
                  labels={availableLabels}
                  isMobile
                  onClose={() => setActiveEmail(null)}
                  onReply={handleReply}
                  onReplyAll={handleReplyAll}
                  onForward={handleForward}
                  onStar={() => handleStarEmail(activeEmail.id)}
                  onArchive={() => handleArchiveEmail(activeEmail.id)}
                  onDelete={() => handleDeleteEmail(activeEmail.id)}
                  onMoveToSpam={() => handleMoveToSpam(activeEmail.id)}
                  onDeletePermanently={() => handlePermanentlyDeleteEmail(activeEmail.id)}
                  onMarkRead={() => handleReadStatus(activeEmail.id, !activeEmail.read)}
                  onPrint={() => handlePrintEmail(activeEmail)}
                  onDownload={() => handleDownloadEmail(activeEmail)}
                  onToggleLabel={(labelId) => handleToggleLabel(activeEmail.id, labelId)}
                  onToggleImportant={() => handleToggleImportant(activeEmail.id)}
                  onSnooze={() => handleSnoozeEmail(activeEmail.id)}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col bg-card">
                <div className="space-y-3 border-b border-[rgba(15,23,42,0.06)] p-3">
                  <div className="flex items-center gap-2">
                    <Select
                      value={selectedFolder}
                      onValueChange={(value) => {
                        setSelectedFolder(value);
                        setSelectedEmails([]);
                        setActiveEmail(null);
                      }}
                    >
                      <SelectTrigger className="h-10 flex-1 rounded-md border-[rgba(15,23,42,0.06)]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {folderCounts.map((folder) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            {folder.name} {folder.count > 0 ? `(${folder.count})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleRefresh}
                      disabled={isRefreshing}
                      className="h-10 w-10 rounded-md border-[rgba(15,23,42,0.06)]"
                    >
                      <RefreshCw size={16} className={isRefreshing ? "animate-spin" : ""} />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setShowMailboxSettings(true)}
                      className="h-10 w-10 rounded-md border-[rgba(15,23,42,0.06)]"
                    >
                      <Settings size={16} />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                      <Input
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder="Search emails..."
                        className="h-10 rounded-md border-[rgba(15,23,42,0.06)] pl-9"
                      />
                    </div>
                    <Button
                      className="h-10 rounded-md bg-primary px-4 text-white hover:bg-primary/90"
                      onClick={() => {
                        setReplyToEmail(undefined);
                        setForwardEmail(undefined);
                        setShowCompose(true);
                      }}
                    >
                      <MailPlus size={16} className="mr-2" />
                      Compose
                    </Button>
                  </div>

                  {selectedEmails.length > 0 ? (
                    <div className="flex items-center gap-2 overflow-x-auto">
                      <span className="text-xs font-medium text-ink-2">{selectedEmails.length} selected</span>
                      <Button variant="outline" size="sm" onClick={() => handleBulkAction("archive")} className="rounded-md">
                        <Archive size={14} className="mr-1" />
                        Archive
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleBulkAction("delete")} className="rounded-md text-red-600 border-red-200 hover:bg-red-50">
                        <Trash2 size={14} className="mr-1" />
                        Delete
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="zodo-mail-mobile-list flex-1 overflow-y-auto">
                  {filteredEmails.length > 0 ? (
                    <AnimatePresence>
                      {filteredEmails.map((email) => (
                        <EmailListItem
                          key={email.id}
                          email={email}
                          labels={availableLabels}
                          isSelected={selectedEmails.includes(email.id)}
                          isActive={activeEmail?.id === email.id}
                          isMobile
                          onSelect={() => handleSelectEmail(email.id)}
                          onClick={() => void handleOpenEmail(email)}
                          onStar={() => handleStarEmail(email.id)}
                          onMarkRead={() => handleReadStatus(email.id, !email.read)}
                          onArchive={() => handleArchiveEmail(email.id)}
                          onDelete={() => handleDeleteEmail(email.id)}
                        />
                      ))}
                    </AnimatePresence>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex h-full flex-col items-center justify-center px-6 py-20 text-center"
                    >
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-soft">
                        <Inbox size={30} className="text-ink-2" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground">
                        {searchTerm ? "No emails found" : "No emails here"}
                      </h3>
                      <p className="mt-2 max-w-xs text-sm text-muted-foreground">
                        {searchTerm
                          ? `No emails match "${searchTerm}". Try a different search.`
                          : `Your ${selectedFolder} is empty.`}
                      </p>
                    </motion.div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="zm-workspace">
            {compactMailView && activeEmail ? (
              <div className="zm-tablet-reader-overlay">
                <div className="zm-reader-card">
                  <EmailDetailView
                    email={activeEmail}
                    labels={availableLabels}
                    onClose={() => setActiveEmail(null)}
                    onReply={handleReply}
                    onReplyAll={handleReplyAll}
                    onForward={handleForward}
                    onStar={() => handleStarEmail(activeEmail.id)}
                    onArchive={() => handleArchiveEmail(activeEmail.id)}
                    onDelete={() => handleDeleteEmail(activeEmail.id)}
                    onMoveToSpam={() => handleMoveToSpam(activeEmail.id)}
                    onDeletePermanently={() => handlePermanentlyDeleteEmail(activeEmail.id)}
                    onMarkRead={() => handleReadStatus(activeEmail.id, !activeEmail.read)}
                    onPrint={() => handlePrintEmail(activeEmail)}
                    onDownload={() => handleDownloadEmail(activeEmail)}
                    onToggleLabel={(labelId) => handleToggleLabel(activeEmail.id, labelId)}
                    onToggleImportant={() => handleToggleImportant(activeEmail.id)}
                    onSnooze={() => handleSnoozeEmail(activeEmail.id)}
                  />
                </div>
              </div>
            ) : null}

            <aside className="zm-mail-sidebar" aria-label="Zodo Mail folders">
              <button
                type="button"
                className="zm-compose-big-btn"
                aria-label="New email"
                onClick={() => {
                  setReplyToEmail(undefined);
                  setForwardEmail(undefined);
                  setShowCompose(true);
                }}
              >
                <Edit size={15} /> Compose
              </button>

              <div className="zm-sidebar-art"><ZodoMailSidebarArtwork /></div>

              <nav className="zm-folder-nav">
                {folderCounts.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    className={cn("zm-folder-item", selectedFolder === folder.id && "active")}
                    onClick={() => {
                      setSelectedFolder(folder.id);
                      setSelectedEmails([]);
                      setActiveEmail(null);
                    }}
                    data-testid={`zodo-mail-folder-${folder.id}`}
                  >
                    <span className="zm-folder-left">
                      <folder.icon className="zm-folder-icon" size={15} />
                      <span>{folder.name}</span>
                    </span>
                    {folder.count > 0 ? (
                      <span className={cn("zm-folder-badge", selectedFolder === folder.id ? "zm-badge-purple" : "zm-badge-gray")}>
                        {folder.count}
                      </span>
                    ) : null}
                  </button>
                ))}
              </nav>

              <div className="zm-section-title-row">
                <span>FOLDERS</span>
                <button type="button" className="zm-add-btn" onClick={() => void handleCreateLabel()} aria-label="Add folder">
                  <FolderPlus size={12} />
                </button>
              </div>
              <div className="zm-folder-nav">
                {availableLabels.slice(0, 4).map((label) => (
                  <button
                    key={`folder-${label.id}`}
                    type="button"
                    className={cn("zm-dot-item", selectedLabelId === label.id && "active")}
                    onClick={() => setSelectedLabelId((current) => current === label.id ? null : label.id)}
                  >
                    <span className="zm-color-dot" style={{ backgroundColor: label.color }} />
                    {label.name}
                  </button>
                ))}
              </div>

              <div className="zm-section-title-row">
                <span>LABELS</span>
                <button type="button" className="zm-add-btn" onClick={() => void handleCreateLabel()} aria-label="Add label">
                  <FolderPlus size={12} />
                </button>
              </div>
              <div className="zm-folder-nav">
                {availableLabels.slice(4).map((label) => (
                  <button
                    key={`label-${label.id}`}
                    type="button"
                    className={cn("zm-dot-item", selectedLabelId === label.id && "active")}
                    onClick={() => setSelectedLabelId((current) => current === label.id ? null : label.id)}
                  >
                    <span className="zm-color-dot" style={{ backgroundColor: label.color }} />
                    {label.name}
                  </button>
                ))}
              </div>

              <div className="zm-storage-card">
                <div className="zm-storage-art"><ZodoMailStorageArtwork /></div>
                <span className="zm-storage-title">Storage Used</span>
                <span className="zm-storage-sub">View mailbox settings</span>
                <button type="button" className="zm-storage-btn" onClick={() => setShowMailboxSettings(true)}>
                  Manage Storage
                </button>
              </div>
            </aside>

            <main className="zm-main-area">
              <div className="zm-dashboard-banner">
                <div className="zm-dash-left">
                  <div className="zm-greeting-text">
                    <h2 className="break-words">Good Morning, {profile.firstName || profile.name}! <span aria-hidden="true">👋</span></h2>
                    <p>You have {unreadCount} unread emails and {emails.filter((email) => email.important).length} important messages today.</p>
                  </div>
                  <div className="zm-stats-grid">
                    <div className="zm-stat-box">
                      <div className="zm-stat-icon-box zm-ico-purple"><Mail size={14} /></div>
                      <div className="zm-stat-info">
                        <span className="zm-stat-title">Inbox</span>
                        <span className="zm-stat-val-row"><span className="zm-stat-num">{unreadCount}</span></span>
                      </div>
                    </div>
                    <div className="zm-stat-box">
                      <div className="zm-stat-icon-box zm-ico-pink"><Star size={14} /></div>
                      <div className="zm-stat-info">
                        <span className="zm-stat-title">Important</span>
                        <span className="zm-stat-val-row"><span className="zm-stat-num">{emails.filter((email) => email.important).length}</span></span>
                      </div>
                    </div>
                    <div className="zm-stat-box">
                      <div className="zm-stat-icon-box zm-ico-blue"><Send size={14} /></div>
                      <div className="zm-stat-info">
                        <span className="zm-stat-title">Sent</span>
                        <span className="zm-stat-val-row"><span className="zm-stat-num">{emails.filter((email) => email.folder === "sent").length}</span></span>
                      </div>
                    </div>
                    <div className="zm-stat-box">
                      <div className="zm-stat-icon-box zm-ico-orange"><Cloud size={14} /></div>
                      <div className="zm-stat-info">
                        <span className="zm-stat-title">Storage</span>
                        <span className="zm-stat-val-row"><span className="zm-stat-num text-[14px]">Settings</span></span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="zm-dash-right-art"><ZodoMailHeroArtwork /></div>
              </div>

              <div className="zm-email-toolbar">
                <div className="zm-tb-left">
                  <div className="zm-tb-select-wrap">
                    <input
                      type="checkbox"
                      checked={filteredEmails.length > 0 && selectedEmails.length === filteredEmails.length}
                      onChange={handleSelectAll}
                      aria-label="Select all emails"
                    />
                    <ChevronDown size={10} />
                  </div>
                  <button type="button" className="zm-tb-icon-btn" onClick={() => void handleRefresh()} disabled={isRefreshing} aria-label="Refresh email list">
                    <RefreshCw size={12} className={isRefreshing ? "animate-spin" : ""} />
                  </button>
                  <span className="zm-toolbar-label">{selectedEmails.length > 0 ? `${selectedEmails.length} Selected` : "Select All"}</span>
                  {selectedEmails.length > 0 ? (
                    <>
                      <button type="button" className="zm-tb-icon-btn" onClick={() => void handleBulkAction("archive")} aria-label="Archive selected emails">
                        <Archive size={12} />
                      </button>
                      <button type="button" className="zm-tb-icon-btn" onClick={() => void handleBulkAction("delete")} aria-label="Delete selected emails">
                        <Trash2 size={12} />
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="zm-tb-right">
                  <div className="zm-list-search">
                    <Search size={12} />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Search in emails..."
                      aria-label="Search in emails"
                    />
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="zm-tb-icon-btn" aria-label="Filter and sort emails">
                        <SlidersHorizontal size={12} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52 rounded-lg">
                      <DropdownMenuItem onClick={() => setSortPreference("date")}><Clock size={14} className="mr-2" />Sort by Date {sortPreference === "date" ? "✓" : ""}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSortPreference("sender")}><AtSign size={14} className="mr-2" />Sort by Sender {sortPreference === "sender" ? "✓" : ""}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSortPreference("subject")}><FileText size={14} className="mr-2" />Sort by Subject {sortPreference === "subject" ? "✓" : ""}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setUnreadFirst((current) => !current)}><Mail size={14} className="mr-2" />{unreadFirst ? "Disable Unread First" : "Unread First"}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setStarredFirst((current) => !current)}><Star size={14} className="mr-2" />{starredFirst ? "Disable Starred First" : "Starred First"}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setAttachmentsOnly((current) => !current)}><Paperclip size={14} className="mr-2" />{attachmentsOnly ? "Show All Emails" : "With Attachments"}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <div className="zm-inbox-card" data-testid="zodo-mail-list">
                {emailsLoading ? (
                  <div className="zm-mail-empty-list"><RefreshCw size={22} className="animate-spin text-primary" /><span>Loading mailbox...</span></div>
                ) : filteredEmails.length > 0 ? (
                  <AnimatePresence>
                    {filteredEmails.map((email) => (
                      <EmailListItem
                        key={email.id}
                        email={email}
                        labels={availableLabels}
                        isSelected={selectedEmails.includes(email.id)}
                        isActive={activeEmail?.id === email.id}
                        onSelect={() => handleSelectEmail(email.id)}
                        onClick={() => void handleOpenEmail(email)}
                        onStar={() => void handleStarEmail(email.id)}
                        onMarkRead={() => void handleReadStatus(email.id, !email.read)}
                        onArchive={() => void handleArchiveEmail(email.id)}
                        onDelete={() => void handleDeleteEmail(email.id)}
                      />
                    ))}
                  </AnimatePresence>
                ) : (
                  <div className="zm-mail-empty-list">
                    <Inbox size={28} className="text-muted-foreground" />
                    <strong>{searchTerm ? "No emails found" : "No emails here"}</strong>
                    <span>{searchTerm ? `No emails match "${searchTerm}".` : `Your ${selectedFolder} is empty.`}</span>
                  </div>
                )}
              </div>
            </main>

            <aside className={cn("zm-right-panel", activeEmail && "zm-right-panel-reading")} aria-label="Email reader">
              <div className="zm-reader-card">
                <AnimatePresence mode="wait">
                  {activeEmail ? (
                    <EmailDetailView
                      key={activeEmail.id}
                      email={activeEmail}
                      labels={availableLabels}
                      onClose={() => setActiveEmail(null)}
                      onReply={handleReply}
                      onReplyAll={handleReplyAll}
                      onForward={handleForward}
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
                    />
                  ) : (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="zm-empty-state-wrap" data-testid="zodo-mail-empty-reader">
                      <div className="zm-empty-art-box"><ZodoMailEmptyArtwork /></div>
                      <h3 className="zm-empty-title">Select an email to read</h3>
                      <p className="zm-empty-desc">Choose an email from the list to view its contents here.</p>
                      <div className="zm-shortcuts-bar">
                        <span className="zm-shortcut-item"><span>↑↓</span> Navigate</span>
                        <span className="zm-shortcut-item"><span>R</span> Reply</span>
                        <span className="zm-shortcut-item"><span>E</span> Archive</span>
                        <span className="zm-shortcut-item"><span>S</span> Star</span>
                        <span className="zm-shortcut-item"><span>U</span> Unread</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="zm-zodobot-card" data-inline-ai-launcher>
                <button
                  type="button"
                  className="zm-bot-grid-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent("zodo:shortcut-open-ai"))}
                  aria-label="Ask ZodoBot"
                  title="Ask ZodoBot"
                >
                  <Bot size={18} />
                </button>
                <div className="zm-zodobot-left">
                  <div className="zm-bot-speech-bubble"><Bot size={13} /> Need Help?</div>
                  <div className="zm-bot-sub">Ask ZodoBot!</div>
                </div>
                <div className="zm-bot-robot-art"><ZodoBotArtwork /></div>
              </div>
            </aside>
          </div>
        )}
      </main>

      <MailboxSettingsDialog
        open={showMailboxSettings}
        onOpenChange={setShowMailboxSettings}
        form={mailboxForm}
        onFormChange={(updater) => setMailboxForm((current) => updater(current))}
        onSave={() => void handleSaveMailboxSettings()}
        saving={mailboxSaving}
      />

      {/* Compose Email Dialog */}
      <ComposeEmailDialog
        isOpen={showCompose}
        onClose={() => {
          setShowCompose(false);
          setReplyToEmail(undefined);
          setForwardEmail(undefined);
          setComposePreset(undefined);
          void loadEmails();
        }}
        replyTo={replyToEmail}
        forwardEmail={forwardEmail}
        preset={composePreset}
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
