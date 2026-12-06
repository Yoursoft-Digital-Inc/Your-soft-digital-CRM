// src/pages/Support.tsx
// Support tickets, knowledge base and FAQ, laid out with the Planora template
// (Inbox folders + ticket queue, Contacts card grid, template cards/chips).
import { useState, useMemo, useEffect, useCallback, type CSSProperties, type DragEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Chip, Progress } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Icon, TplAlert, TplEmpty, TplHead, TplKpis, TplPage } from "@/pages/workspace-tpl/parts";
import "./support-planora.css";
import { TicketAttachments } from "@/components/support/TicketAttachments";
import { supportArticles, supportFaqs, supportFaqCategories, getSupportTicketCounts, type SupportArticle } from "@/components/support/help-content";
import { isValidTicketPageUrl } from "@/lib/support-ticket-url";
import {
  getTickets as apiGetTickets,
  getTicketById as apiGetTicketById,
  createTicket as apiCreateTicket,
  createTicketWithAttachments as apiCreateTicketWithAttachments,
  updateTicketStatus as apiUpdateStatus,
  addTicketMessage as apiAddMessage,
  deleteTicket as apiDeleteTicket,
  downloadTicketAttachment,
  type SupportTicket as ApiTicket,
} from "@/services/supportTicketsService";
import { createSupportTicketsRealtimeStream } from "@/services/supportTicketsRealtime";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";

// ============================================
// TYPES
// ============================================
interface Ticket {
  id: string; ticketNumber: string; subject: string; description: string;
  pageUrl?: string | null;
  status: "open" | "in-progress" | "waiting" | "resolved" | "closed";
  priority: "low" | "medium" | "high" | "urgent";
  category: string; requester: string; requesterEmail: string; assignee?: string;
  messagesCount: number; internalNotesCount: number;
  createdAt: string; updatedAt: string; resolvedAt?: string;
  messages: { id: string; sender: string; message: string; timestamp: string; isStaff: boolean }[];
  attachments: { name: string; url: string; type?: string; size?: string }[];
  activity: { id: string; type: "created" | "reply" | "internal_note"; actor: string; content: string; createdAt: string }[];
  tags: string[];
}

// Map API ticket to frontend format
const mapTicket = (t: ApiTicket): Ticket => ({
  id: t.id,
  ticketNumber: t.ticketNumber,
  subject: t.subject,
  description: t.description,
  pageUrl: t.pageUrl,
  status: t.status.toLowerCase().replace('_', '-') as Ticket["status"],
  priority: t.priority.toLowerCase() as Ticket["priority"],
  category: t.category,
  requester: t.requesterName,
  requesterEmail: t.requesterEmail,
  assignee: t.assignedToName || t.assignedTo || undefined,
  messagesCount: t.messagesCount,
  internalNotesCount: t.internalNotesCount,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  resolvedAt: t.resolvedAt || undefined,
  messages: (t.messages || []).map(m => ({
    id: m.id,
    sender: m.sender,
    message: m.message,
    timestamp: m.createdAt,
    isStaff: m.isStaff,
  })),
  attachments: (t.attachments || []).map((attachment) => ({
    name: attachment.name,
    url: attachment.url,
    type: attachment.type,
    size: attachment.size,
  })),
  activity: (t.activity || []).map((activity) => ({
    id: activity.id,
    type: activity.type,
    actor: activity.actor,
    content: activity.content,
    createdAt: activity.createdAt,
  })),
  tags: t.tags || [],
});

const upsertTicket = (items: Ticket[], nextTicket: Ticket): Ticket[] => {
  const nextItems = [...items];
  const existingIndex = nextItems.findIndex(ticket => ticket.id === nextTicket.id);

  if (existingIndex === -1) {
    nextItems.unshift(nextTicket);
  } else {
    nextItems[existingIndex] = nextTicket;
  }

  return nextItems.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
};

const getCurrentRequester = () => {
  try {
    const raw = JSON.parse(localStorage.getItem("user") || "{}");
    const name = [raw.firstName, raw.lastName].filter(Boolean).join(" ").trim() || raw.name || "Workspace User";
    const email = typeof raw.email === "string" ? raw.email : "";
    return { name, email };
  } catch {
    return { name: "Workspace User", email: "" };
  }
};

const getApiErrorMessage = (error: unknown, fallback: string) => {
  const payload = (error as {
    response?: {
      data?: {
        message?: string;
        details?: {
          errors?: Record<string, string[]>;
        };
      };
    };
  })?.response?.data;

  const fieldErrors = payload?.details?.errors
    ? Object.values(payload.details.errors).flat().filter(Boolean)
    : [];

  if (fieldErrors.length > 0) {
    return fieldErrors[0];
  }

  return payload?.message || fallback;
};

// Map frontend status to API status
const toApiStatus = (s: string) => s.toUpperCase().replace('-', '_') as ApiTicket["status"];

type TicketStatus = Ticket["status"];
type TicketPriority = Ticket["priority"];

const STATUS_ORDER: TicketStatus[] = ["open", "in-progress", "waiting", "resolved", "closed"];

const STATUS_META: Record<TicketStatus, { label: string; tone: string; icon: string }> = {
  open: { label: "Open", tone: "amber", icon: "info" },
  "in-progress": { label: "In Progress", tone: "blue", icon: "clock" },
  waiting: { label: "Waiting", tone: "accent", icon: "pause" },
  resolved: { label: "Resolved", tone: "green", icon: "checkCircle" },
  closed: { label: "Closed", tone: "muted", icon: "archive" },
};

const PRIORITY_META: Record<TicketPriority, { label: string; tone: string }> = {
  low: { label: "Low", tone: "muted" },
  medium: { label: "Medium", tone: "blue" },
  high: { label: "High", tone: "amber" },
  urgent: { label: "Urgent", tone: "red" },
};

const TONE_VAR: Record<string, string> = {
  amber: "var(--amber)", blue: "var(--blue)", accent: "var(--accent)", green: "var(--green)",
  muted: "var(--muted)", red: "var(--red)", teal: "var(--teal)", pink: "var(--pink)",
};

const ARTICLE_STYLE: Record<string, { icon: string; tone: string; art: string }> = {
  "Getting Started": { icon: "rocket", tone: "accent", art: "house" },
  Roofing: { icon: "home", tone: "amber", art: "inspection" },
  Jobs: { icon: "briefcase", tone: "teal", art: "crewLadder" },
  Finance: { icon: "receipt", tone: "green", art: "estimateSheet" },
  Support: { icon: "chat", tone: "blue", art: "stormShield" },
  Account: { icon: "shield", tone: "pink", art: "house" },
  Files: { icon: "image", tone: "blue", art: "roofMeasure" },
};
const articleStyle = (category: string) => ARTICLE_STYLE[category] ?? { icon: "file", tone: "accent", art: "house" };

const FAQ_ICONS: Record<string, string> = {
  all: "layers", jobs: "briefcase", insurance: "shield", billing: "receipt", account: "user", general: "info",
};

const TICKET_VIEWS = [
  { id: "list" as const, label: "List", icon: "rows" },
  { id: "compact" as const, label: "Compact", icon: "list" },
  { id: "grid" as const, label: "Grid", icon: "grid" },
  { id: "kanban" as const, label: "Kanban", icon: "board" },
];

const formatDate = (d: string) => new Date(d).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
const timeAgo = (d: string) => {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 3600) return `${Math.max(0, Math.floor(diff / 60))}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};
const initialsOf = (name: string) => (name || "?").split(" ").filter(Boolean).map(part => part[0]).join("").toUpperCase().slice(0, 2) || "?";

// ============================================
// MAIN COMPONENT
// ============================================
const SupportPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const initialTab = location.pathname.includes("tickets") ? "tickets" : location.pathname.includes("knowledge-base") ? "kb" : "faq";
  // NOTE: the order of the first useState calls is relied on by tests/support-content.test.mjs
  // (tickets = slot 1, isDetailOpen = slot 11, currentTicket = slot 12).
  const [activeTab, setActiveTab] = useState<"tickets" | "kb" | "faq">(initialTab);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedArticle, setSelectedArticle] = useState<SupportArticle | null>(null);
  const [downloadingAttachment, setDownloadingAttachment] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [kbCategory, setKbCategory] = useState("all");
  const [ticketViewMode, setTicketViewMode] = useState<"list" | "compact" | "grid" | "kanban">("list");
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [draggedTicket, setDraggedTicket] = useState<Ticket | null>(null);
  const [dropTarget, setDropTarget] = useState<TicketStatus | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [statusAction, setStatusAction] = useState<"close" | "reopen" | null>(null);
  const [statusComment, setStatusComment] = useState("");
  const [statusPageUrl, setStatusPageUrl] = useState("");
  const [statusFiles, setStatusFiles] = useState<File[]>([]);
  const [isStatusSubmitting, setIsStatusSubmitting] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);
  const [faqCategory, setFaqCategory] = useState("all");
  const [streamState, setStreamState] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const articles = supportArticles;
  const faqs = supportFaqs;
  const currentTicketId = currentTicket?.id ?? null;
  // Form state
  const currentRequester = useMemo(() => getCurrentRequester(), []);
  const canCreateTickets = useCanPerformAction("support", "create");
  const canUpdateTickets = useCanPerformAction("support", "update");
  const canDeleteTickets = useCanPerformAction("support", "delete");
  const [formData, setFormData] = useState({ subject: "", description: "", pageUrl: "", priority: "medium" as TicketPriority, category: "Technical" });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const trimmedSubject = formData.subject.trim();
  const trimmedDescription = formData.description.trim();
  const canSubmitTicket = trimmedSubject.length >= 3 && trimmedDescription.length >= 10 && isValidTicketPageUrl(formData.pageUrl);
  const demoPrefix = location.pathname.startsWith("/demo/") ? "/demo" : "";

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const contact = params.get("contact");
    if (!contact || !["message", "callback", "feedback"].includes(contact)) return;
    if (canCreateTickets) {
      setActiveTab("tickets");
      setFormData({
        subject: contact === "callback" ? "Support callback request" : contact === "feedback" ? "Help Center feedback" : "",
        description: contact === "feedback" ? params.get("feedback") || "" : "",
        pageUrl: "",
        priority: "medium",
        category: "General",
      });
      setIsFormOpen(true);
    } else {
      toast({ title: "Permission denied", description: "Contact your workspace administrator or email support@zodo.ca.", variant: "destructive" });
    }
    params.delete("contact");
    params.delete("feedback");
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }, [location.search, location.pathname, canCreateTickets, navigate, toast]);

  const showPermissionDenied = useCallback((description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  }, [toast]);

  // Load tickets from API
  const loadTickets = useCallback(async () => {
    try {
      setIsLoading(true);
      const result = await apiGetTickets();
      setTickets(result.data.map(mapTicket));
    } catch (err) {
      console.error('Failed to load tickets:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const openTicketDetail = useCallback(async (ticket: Ticket) => {
    setCurrentTicket(ticket);
    setReplyText("");
    setIsDetailOpen(true);
    setIsDetailLoading(true);

    try {
      const fullTicket = await apiGetTicketById(ticket.id);
      setCurrentTicket(mapTicket(fullTicket));
    } catch (error) {
      toast({
        title: "Could not load full ticket",
        description: getApiErrorMessage(error, "Showing the latest ticket data we already had."),
        variant: "destructive",
      });
    } finally {
      setIsDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    const refresh = () => void loadTickets();
    const openNewTicket = () => {
      setActiveTab("tickets");
      setIsFormOpen(true);
    };
    window.addEventListener("zodo:support-refresh", refresh);
    window.addEventListener("zodo:support-new-ticket", openNewTicket);
    return () => {
      window.removeEventListener("zodo:support-refresh", refresh);
      window.removeEventListener("zodo:support-new-ticket", openNewTicket);
    };
  }, [loadTickets]);

  useEffect(() => {
    const stopRealtime = createSupportTicketsRealtimeStream({
      onConnected: () => setStreamState("live"),
      onDisconnected: () => setStreamState("reconnecting"),
      onEvent: (event, payload) => {
        const data = payload as { ticket?: ApiTicket; id?: string };

        if ((event === "ticket_created" || event === "ticket_updated") && data.ticket) {
          const nextTicket = mapTicket(data.ticket);
          setTickets(prev => upsertTicket(prev, nextTicket));
          setCurrentTicket(prev => (prev?.id === nextTicket.id ? nextTicket : prev));
        }

        if (event === "ticket_deleted" && data.id) {
          setTickets(prev => prev.filter(ticket => ticket.id !== data.id));
          setCurrentTicket(prev => (prev?.id === data.id ? null : prev));
          if (currentTicketId === data.id) {
            setIsDetailOpen(false);
          }
        }
      },
    });

    const pollInterval = window.setInterval(() => {
      loadTickets();
    }, 30000);

    return () => {
      stopRealtime();
      window.clearInterval(pollInterval);
    };
  }, [currentTicketId, loadTickets]);

  // Stats
  const stats = useMemo(() => ({
    ...getSupportTicketCounts(tickets),
    totalArticles: articles.length,
    totalFaqs: faqs.length,
  }), [tickets, articles, faqs]);

  const ticketAlerts = useMemo(() => {
    const alerts: { text: string; type: "danger" | "warning" }[] = [];
    const urgentOpen = tickets.filter(t => t.status === "open" && (t.priority === "urgent" || t.priority === "high")).length;
    if (urgentOpen > 0) alerts.push({ text: `${urgentOpen} high/urgent ticket${urgentOpen > 1 ? "s" : ""} need immediate attention.`, type: "danger" });
    const waitingLong = tickets.filter(t => t.status === "waiting" && (Date.now() - new Date(t.updatedAt).getTime()) > 86400000).length;
    if (waitingLong > 0) alerts.push({ text: `${waitingLong} waiting ticket${waitingLong > 1 ? "s" : ""} last updated more than 24h ago.`, type: "warning" });
    return alerts;
  }, [tickets]);

  const ticketCategories = useMemo(
    () => Array.from(new Set(tickets.map(ticket => ticket.category).filter(Boolean))),
    [tickets],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: tickets.length };
    for (const status of STATUS_ORDER) counts[status] = tickets.filter(ticket => ticket.status === status).length;
    return counts;
  }, [tickets]);

  // Filtered tickets
  const filteredTickets = useMemo(() => {
    let result = [...tickets];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => t.subject.toLowerCase().includes(q) || t.requester.toLowerCase().includes(q) || t.ticketNumber.toLowerCase().includes(q));
    }
    if (statusFilter !== "all" && ticketViewMode !== "kanban") result = result.filter(t => t.status === statusFilter);
    if (priorityFilter) result = result.filter(t => t.priority === priorityFilter);
    if (categoryFilter) result = result.filter(t => t.category === categoryFilter);
    return result;
  }, [tickets, searchQuery, statusFilter, priorityFilter, categoryFilter, ticketViewMode]);

  const articleCategories = useMemo(
    () => Array.from(new Set(articles.map(article => article.category))),
    [articles],
  );

  const filteredArticles = useMemo(() => {
    let result = kbCategory === "all" ? articles : articles.filter(article => article.category === kbCategory);
    if (!searchQuery) return result;
    const q = searchQuery.toLowerCase();
    result = result.filter(a => a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q));
    return result;
  }, [articles, kbCategory, searchQuery]);

  const filteredFaqs = useMemo(() => {
    let result = faqCategory === "all"
      ? faqs
      : faqs.filter(faq => faq.category.toLowerCase() === faqCategory);
    if (!searchQuery) return result;
    const q = searchQuery.toLowerCase();
    result = result.filter(f => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q));
    return result;
  }, [faqs, faqCategory, searchQuery]);

  const canReopenTicket = useCallback((ticket: Ticket | null) => {
    return Boolean(ticket && canUpdateTickets && (ticket.status === "closed" || ticket.status === "resolved"));
  }, [canUpdateTickets]);

  const beginStatusAction = (ticket: Ticket, action: "close" | "reopen") => {
    setCurrentTicket(ticket);
    setStatusComment("");
    setStatusPageUrl(ticket.pageUrl || "");
    setStatusFiles([]);
    setStatusAction(action);
  };

  const requestTicketMove = useCallback((ticket: Ticket, nextStatus: TicketStatus) => {
    if (!canUpdateTickets) {
      showPermissionDenied("You no longer have permission to update support tickets.");
      return;
    }

    if (ticket.status === nextStatus) return;

    if (nextStatus === "open" && (ticket.status === "closed" || ticket.status === "resolved")) {
      setCurrentTicket(ticket);
      setStatusComment("");
      setStatusPageUrl(ticket.pageUrl || "");
      setStatusFiles([]);
      setStatusAction("reopen");
      return;
    }

    if (nextStatus === "closed") {
      setCurrentTicket(ticket);
      setStatusComment("");
      setStatusAction("close");
      return;
    }

    toast({
      title: "Status managed by support",
      description: "You can close a ticket, or reopen a resolved ticket with a comment. Support manages the remaining workflow stages.",
      variant: "destructive",
    });
  }, [canUpdateTickets, showPermissionDenied, toast]);

  const handleTicketDrop = useCallback((event: DragEvent<HTMLDivElement>, nextStatus: TicketStatus) => {
    event.preventDefault();
    const ticket = draggedTicket;
    setDraggedTicket(null);
    setDropTarget(null);
    if (ticket) requestTicketMove(ticket, nextStatus);
  }, [draggedTicket, requestTicketMove]);

  // Handlers
  const handleCreateTicket = async () => {
    if (isSubmitting) return;
    if (!canCreateTickets) {
      showPermissionDenied("You no longer have permission to create support tickets.");
      return;
    }

    if (!canSubmitTicket) {
      toast({
        title: "Validation Error",
        description: trimmedSubject.length < 3 ? "Subject must be at least 3 characters." : trimmedDescription.length < 10 ? "Description must be at least 10 characters." : "Enter the affected page's http:// or https:// URL.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = {
        subject: trimmedSubject,
        description: trimmedDescription,
        pageUrl: formData.pageUrl.trim(),
        priority: formData.priority.toUpperCase() as ApiTicket["priority"],
        category: formData.category,
      };

      let result;
      if (selectedFiles.length > 0) {
        result = await apiCreateTicketWithAttachments(payload, selectedFiles);
      } else {
        result = await apiCreateTicket(payload);
      }
      setTickets(prev => upsertTicket(prev, mapTicket(result)));
      setIsFormOpen(false);
      setFormData({ subject: "", description: "", pageUrl: "", priority: "medium", category: "Technical" });
      setSelectedFiles([]);
      toast({ title: "Ticket created", description: result.emailNotification?.sent === false
        ? `${result.ticketNumber} was saved. ${result.emailNotification.error || "The email notification could not be sent."}`
        : `${result.ticketNumber} is now in your support inbox. You can follow its progress and reply there.`, variant: "success" });
    } catch (err) {
      toast({
        title: "Error",
        description: getApiErrorMessage(err, "Failed to create ticket."),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReply = async () => {
    if (!canUpdateTickets) {
      showPermissionDenied("You no longer have permission to reply to support tickets.");
      return;
    }

    if (!currentTicket || !replyText.trim()) return;
    try {
      const updated = await apiAddMessage(currentTicket.id, { message: replyText });
      const nextTicket = mapTicket(updated);
      setTickets(prev => upsertTicket(prev, nextTicket));
      setCurrentTicket(nextTicket);
      setReplyText("");
      toast({ title: "Reply Sent" });
    } catch (err) {
      toast({ title: "Error", description: "Failed to send reply.", variant: "destructive" });
    }
  };

  const updateTicketStatus = async (id: string, status: TicketStatus, comment?: string, details?: { pageUrl?: string; files?: File[] }): Promise<boolean> => {
    if (!canUpdateTickets) {
      showPermissionDenied("You no longer have permission to update support tickets.");
      return false;
    }

    try {
      const updated = await apiUpdateStatus(id, toApiStatus(status), comment, details);
      const nextTicket = mapTicket(updated);
      setTickets(prev => upsertTicket(prev, nextTicket));
      setCurrentTicket(prev => (prev?.id === id ? nextTicket : prev));
      toast({ title: "Status Updated", description: `Ticket status changed to ${status}.` });
      return true;
    } catch (err) {
      toast({ title: "Error", description: getApiErrorMessage(err, "Failed to update status."), variant: "destructive" });
      return false;
    }
  };

  const submitStatusAction = async () => {
    if (!currentTicket || !statusAction || isStatusSubmitting) return;
    const nextStatus = statusAction === "close" ? "closed" : "open";

    if (statusAction === "reopen" && !statusComment.trim()) {
      toast({ title: "Comment required", description: "Tell support why this ticket still needs attention.", variant: "destructive" });
      return;
    }
    if (statusAction === "reopen" && !isValidTicketPageUrl(statusPageUrl)) {
      toast({ title: "Page URL required", description: "Enter the affected page's http:// or https:// URL.", variant: "destructive" });
      return;
    }
    setIsStatusSubmitting(true);
    try {
      const didUpdate = await updateTicketStatus(currentTicket.id, nextStatus, statusComment,
        statusAction === "reopen" ? { pageUrl: statusPageUrl.trim(), files: statusFiles } : undefined);
      if (didUpdate) {
        setStatusAction(null); setStatusComment(""); setStatusFiles([]); setStatusPageUrl("");
      }
    } finally { setIsStatusSubmitting(false); }
  };

  const cancelStatusAction = () => {
    if (isStatusSubmitting) return;
    setStatusAction(null); setStatusComment(""); setStatusFiles([]); setStatusPageUrl("");
  };

  const handleDelete = async () => {
    if (!canDeleteTickets) {
      showPermissionDenied("You no longer have permission to delete support tickets.");
      return;
    }

    if (!deleteId) return;
    try {
      await apiDeleteTicket(deleteId);
      setTickets(prev => prev.filter(t => t.id !== deleteId));
      setDeleteId(null);
      setIsDetailOpen(false);
      toast({ title: "Ticket Deleted" });
    } catch (err) {
      toast({ title: "Error", description: "Failed to delete ticket.", variant: "destructive" });
    }
  };

  const tabs = [
    { id: "tickets" as const, label: "Tickets", icon: "inbox", count: tickets.filter(t => t.status === "open" || t.status === "in-progress").length },
    { id: "kb" as const, label: "Knowledge Base", icon: "file", count: stats.totalArticles },
    { id: "faq" as const, label: "FAQ", icon: "help", count: stats.totalFaqs },
  ];

  const selectTab = (tab: "tickets" | "kb" | "faq") => {
    setActiveTab(tab);
    setSearchQuery("");
    setStatusFilter("all");
    setPriorityFilter("");
    setCategoryFilter("");
  };

  const faqCategories = supportFaqCategories;
  const helpTopics = articles.slice(0, 4);
  const resolvedShare = tickets.length ? Math.round((stats.resolved / tickets.length) * 100) : 0;
  const folderLabel = statusFilter === "all" ? "All tickets" : STATUS_META[statusFilter as TicketStatus]?.label ?? "Tickets";
  const hasTicketFilters = Boolean(searchQuery || priorityFilter || categoryFilter || statusFilter !== "all");

  const handleAttachmentDownload = async (attachment: Ticket["attachments"][number]) => {
    setDownloadingAttachment(attachment.url);
    try {
      await downloadTicketAttachment(attachment);
    } catch {
      toast({ title: "Download unavailable", description: "The attachment could not be downloaded. Check your access and try again.", variant: "destructive" });
    } finally {
      setDownloadingAttachment(null);
    }
  };

  const openArticlePage = () => {
    if (!selectedArticle) return;
    const route = selectedArticle.route;
    setSelectedArticle(null);
    if (route === "/support/tickets") { selectTab("tickets"); }
    else navigate(`${demoPrefix}${route}`);
  };

  const closeDetail = () => { setIsDetailOpen(false); setReplyText(""); setIsDetailLoading(false); };
  const closeForm = () => { if (!isSubmitting) { setIsFormOpen(false); setSelectedFiles([]); } };
  const contactSupport = () => navigate(`${location.pathname}?contact=message`);

  const head = activeTab === "tickets"
    ? { title: "Support Tickets", sub: `${stats.open} open · ${stats.inProgress} in progress · ${stats.waiting} waiting on you` }
    : activeTab === "kb"
      ? { title: "Knowledge Base", sub: `${stats.totalArticles} guides for roofing jobs, inspections, claims and quotes` }
      : { title: "Frequently Asked Questions", sub: `${stats.totalFaqs} quick answers about your roofing workspace` };

  // ---------- render helpers (plain functions, so the page stays one component) ----------
  const renderTicketMenu = (ticket: Ticket) => {
    if (!canUpdateTickets) return null;
    const reopen = canReopenTicket(ticket);
    const close = ticket.status !== "closed";
    if (!reopen && !close) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="icon-btn sm rsp-move" aria-label="Move ticket" onClick={event => event.stopPropagation()}>
            <Icon name="dotsH" size={16} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={event => event.stopPropagation()}>
          {reopen && (
            <DropdownMenuItem onClick={() => beginStatusAction(ticket, "reopen")}>
              <Icon name="refresh" size={14} /> Reopen Ticket
            </DropdownMenuItem>
          )}
          {close && (
            <DropdownMenuItem onClick={() => beginStatusAction(ticket, "close")}>
              <Icon name="checkCircle" size={14} /> Close Ticket
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderTicketRow = (ticket: Ticket, index: number) => {
    const status = STATUS_META[ticket.status];
    const priority = PRIORITY_META[ticket.priority];
    return (
      <li key={ticket.id} style={{ "--i": index } as CSSProperties}>
        <div
          className={cn("rsp-ticket", `p-${ticket.priority}`)}
          role="button"
          tabIndex={0}
          data-id={ticket.ticketNumber}
          data-status={ticket.status}
          data-priority={ticket.priority}
          onClick={() => { void openTicketDetail(ticket); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              void openTicketDetail(ticket);
            }
          }}
        >
          <span className="rsp-ticket-ic" style={{ "--kc": TONE_VAR[status.tone] } as CSSProperties}>
            <Icon name={status.icon} size={18} />
          </span>
          <div className="rsp-ticket-main">
            <div className="rsp-ticket-row1">
              <span className="rsp-ticket-no">{ticket.ticketNumber}</span>
              <time>{timeAgo(ticket.updatedAt)}</time>
            </div>
            <h3 className="rsp-ticket-subj">{ticket.subject}</h3>
            <p className="rsp-ticket-prev">{ticket.description}</p>
            <div className="rsp-ticket-meta">
              <Chip tone={status.tone} dot className="sm">{status.label}</Chip>
              <Chip tone={priority.tone} className="sm">{priority.label}</Chip>
              {ticket.category ? <span className="rsp-ticket-cat"><Icon name="tag" size={12} /> {ticket.category}</span> : null}
              <span className="rsp-ticket-who"><span className="rsp-ini" aria-hidden="true">{initialsOf(ticket.requester)}</span>{ticket.requester}</span>
              {ticket.messagesCount > 0 ? <span className="rsp-ticket-count"><Icon name="comment" size={12} /> {ticket.messagesCount}</span> : null}
              {ticket.assignee ? <span className="rsp-ticket-cat"><Icon name="user" size={12} /> {ticket.assignee}</span> : null}
            </div>
          </div>
          <span className="rsp-ticket-acts" onClick={event => event.stopPropagation()}>
            {renderTicketMenu(ticket)}
            {canDeleteTickets && (
              <button type="button" className="icon-btn sm danger" aria-label={`Delete ${ticket.ticketNumber}`} onClick={() => setDeleteId(ticket.id)}>
                <Icon name="trash" size={15} />
              </button>
            )}
          </span>
        </div>
      </li>
    );
  };

  const renderKanban = () => (
    <div className="rsp-board-wrap">
      <div className="rsp-board">
        {STATUS_ORDER.map((status) => {
          const meta = STATUS_META[status];
          const columnTickets = filteredTickets.filter((ticket) => ticket.status === status);
          return (
            <div
              key={status}
              className={cn("rsp-lane", dropTarget === status && "drop")}
              style={{ "--kc": TONE_VAR[meta.tone] } as CSSProperties}
              onDragOver={(event) => { event.preventDefault(); setDropTarget(status); }}
              onDragLeave={() => setDropTarget((current) => current === status ? null : current)}
              onDrop={(event) => handleTicketDrop(event, status)}
            >
              <header className="rsp-lane-head">
                <span className="rsp-lane-dot" aria-hidden="true" />
                <strong>{meta.label}</strong>
                <em>{columnTickets.length}</em>
              </header>
              <div className="rsp-lane-body">
                {columnTickets.map((ticket) => (
                  <article
                    key={ticket.id}
                    draggable
                    className={cn("rsp-kcard", draggedTicket?.id === ticket.id && "dragging")}
                    onDragStart={(event?: DragEvent<HTMLElement>) => { event?.dataTransfer?.setData?.("text/plain", ticket.id); setDraggedTicket(ticket); }}
                    onDragEnd={() => { setDraggedTicket(null); setDropTarget(null); }}
                    onClick={() => { void openTicketDetail(ticket); }}
                  >
                    <div className="rsp-kcard-top">
                      <span className="rsp-ticket-no">{ticket.ticketNumber}</span>
                      <Chip tone={PRIORITY_META[ticket.priority].tone} className="sm">{PRIORITY_META[ticket.priority].label}</Chip>
                    </div>
                    <h3 className="rsp-ticket-subj">{ticket.subject}</h3>
                    <p className="rsp-ticket-prev">{ticket.description}</p>
                    <div className="rsp-kcard-foot">
                      <span className="rsp-ticket-who"><span className="rsp-ini" aria-hidden="true">{initialsOf(ticket.requester)}</span>{ticket.requester}</span>
                      <time>{timeAgo(ticket.updatedAt)}</time>
                      <span onClick={event => event.stopPropagation()}>{renderTicketMenu(ticket)}</span>
                    </div>
                  </article>
                ))}
                {columnTickets.length === 0 ? <p className="rsp-lane-empty">Drop a ticket here</p> : null}
              </div>
            </div>
          );
        })}
      </div>
      <p className="rsp-hint">Drag tickets between columns. Reopening a resolved or closed ticket requires a comment; support manages all other workflow-stage changes.</p>
    </div>
  );

  const renderSearch = (label: string, placeholder: string, id: string) => (
    <label className="search-input rsp-search" htmlFor={id}>
      <Icon name="search" size={17} />
      <input
        id={id}
        type="text"
        value={searchQuery}
        onChange={event => setSearchQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      {searchQuery ? (
        <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search">
          <Icon name="close" size={14} />
        </button>
      ) : null}
    </label>
  );

  return (
    <TplPage rootClass="rsp" testId="support-page">
      <TplHead title={head.title} eyebrow="Support" sub={head.sub}>
        <Chip tone={streamState === "live" ? "green" : "amber"} dot>
          {streamState === "live" ? "Live Sync" : isLoading ? "Loading..." : "Reconnecting..."}
        </Chip>
      </TplHead>

      {/* Section switcher */}
      <div className="rsp-tabs-row">
        <div className="seg rsp-tabs" role="tablist" aria-label="Support sections">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              id={`support-tab-${tab.id}`}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`support-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              className={cn(activeTab === tab.id && "on")}
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const index = tabs.findIndex((item) => item.id === tab.id);
                const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
                selectTab(tabs[next].id);
                document.getElementById(`support-tab-${tabs[next].id}`)?.focus();
              }}
              onClick={() => selectTab(tab.id)}
            >
              <Icon name={tab.icon} size={16} />
              <span>{tab.label}</span>
              <em>{tab.count}</em>
            </button>
          ))}
        </div>
      </div>

      {/* ===== TICKETS ===== */}
      {activeTab === "tickets" && (
        <section className="rsp-panel" id="support-panel-tickets" role="tabpanel" aria-labelledby="support-tab-tickets">
          <TplKpis
            tiles={[
              { id: "open", label: "Open Tickets", value: stats.open, icon: "info", tone: "amber", note: "waiting for a first answer", onClick: () => setStatusFilter("open") },
              { id: "progress", label: "In Progress", value: stats.inProgress, icon: "clock", tone: "blue", note: "being worked on", onClick: () => setStatusFilter("in-progress") },
              { id: "waiting", label: "Waiting", value: stats.waiting, icon: "pause", tone: "accent", note: "waiting on your reply", onClick: () => setStatusFilter("waiting") },
              { id: "resolved", label: "Resolved", value: stats.resolved, icon: "checkCircle", tone: "green", note: "resolved or closed", onClick: () => setStatusFilter("resolved") },
            ]}
          />

          {ticketAlerts.map((alert) => (
            <TplAlert key={alert.text} tone={alert.type === "danger" ? "red" : "amber"}>{alert.text}</TplAlert>
          ))}

          <div className="rsp-desk">
            {/* Folders (template Inbox › .ib-folders) */}
            <section className="card rsp-folders">
              <nav className="ib-fnav" aria-label="Filter tickets by status">
                {["all", ...STATUS_ORDER].map((status) => {
                  const meta = status === "all" ? { label: "All tickets", icon: "inbox" } : STATUS_META[status as TicketStatus];
                  return (
                    <button
                      key={status}
                      type="button"
                      className={cn("ib-folder", statusFilter === status && "on")}
                      aria-pressed={statusFilter === status}
                      onClick={() => { setStatusFilter(status); if (ticketViewMode === "kanban") setTicketViewMode("list"); }}
                    >
                      <Icon name={meta.icon} size={18} />
                      <span>{meta.label}</span>
                      {statusCounts[status] ? <em className={cn(status === "open" && "hot")}>{statusCounts[status]}</em> : null}
                    </button>
                  );
                })}
              </nav>
              <p className="ib-sec">Priority</p>
              <div className="ib-labels">
                {(Object.keys(PRIORITY_META) as TicketPriority[]).map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    className={cn("ib-label", priorityFilter === priority && "on")}
                    style={{ "--lt": TONE_VAR[PRIORITY_META[priority].tone] } as CSSProperties}
                    aria-pressed={priorityFilter === priority}
                    onClick={() => setPriorityFilter(current => current === priority ? "" : priority)}
                  >
                    <i />
                    <span>{PRIORITY_META[priority].label}</span>
                    <em>{tickets.filter(ticket => ticket.priority === priority).length}</em>
                  </button>
                ))}
              </div>
              {ticketCategories.length > 0 && (
                <>
                  <p className="ib-sec">Category</p>
                  <div className="ib-labels">
                    {ticketCategories.map((category) => (
                      <button
                        key={category}
                        type="button"
                        className={cn("ib-label", categoryFilter === category && "on")}
                        style={{ "--lt": "var(--accent)" } as CSSProperties}
                        aria-pressed={categoryFilter === category}
                        onClick={() => setCategoryFilter(current => current === category ? "" : category)}
                      >
                        <i />
                        <span>{category}</span>
                        <em>{tickets.filter(ticket => ticket.category === category).length}</em>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="ib-health">
                <div>
                  <small>Resolved</small>
                  <strong>{resolvedShare}%</strong>
                </div>
                <Progress value={resolvedShare} color="var(--green)" />
              </div>
            </section>

            {/* Queue (template Inbox › .ib-list) */}
            <section className="card rsp-queue">
              <header className="rsp-queue-head">
                <div>
                  <h3>{ticketViewMode === "kanban" ? "Ticket board" : folderLabel}</h3>
                  <small>{filteredTickets.length} ticket{filteredTickets.length === 1 ? "" : "s"}{isLoading ? " · refreshing" : ""}</small>
                </div>
                <div className="seg sm rsp-views" role="group" aria-label="Ticket view">
                  {TICKET_VIEWS.map((view) => (
                    <button
                      key={view.id}
                      type="button"
                      className={cn(ticketViewMode === view.id && "on")}
                      aria-pressed={ticketViewMode === view.id}
                      aria-label={view.label}
                      onClick={() => { setTicketViewMode(view.id); if (view.id === "kanban") setStatusFilter("all"); }}
                    >
                      <Icon name={view.icon} size={15} />
                      <span>{view.label}</span>
                    </button>
                  ))}
                </div>
              </header>
              <div className="rsp-queue-tools">
                {renderSearch("Search tickets", "Search tickets, requesters, numbers...", "rsp-ticket-search")}
                {hasTicketFilters && (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => { setStatusFilter("all"); setPriorityFilter(""); setCategoryFilter(""); setSearchQuery(""); }}
                  >
                    <Icon name="close" size={13} /> Clear filters
                  </button>
                )}
              </div>

              {ticketViewMode === "kanban" ? renderKanban() : filteredTickets.length > 0 ? (
                <ul className={cn("rsp-tickets", ticketViewMode === "grid" && "grid", ticketViewMode === "compact" && "compact")} id="sp-ticket-list">
                  {filteredTickets.map(renderTicketRow)}
                </ul>
              ) : (
                <div className="rsp-empty">
                  <Illustration name="crewLadder" className="rsp-empty-art" />
                  <TplEmpty
                    icon="inbox"
                    title={tickets.length === 0 ? "No support tickets yet" : "No tickets match your filters"}
                    body={tickets.length === 0 ? "When something in your roofing workspace is not working, open a ticket and support will follow up here." : "Try another status, priority or search."}
                  />
                </div>
              )}
            </section>
          </div>
        </section>
      )}

      {/* ===== KNOWLEDGE BASE ===== */}
      {activeTab === "kb" && (
        <section className="rsp-panel" id="support-panel-kb" role="tabpanel" aria-labelledby="support-tab-kb">
          <section className="card rsp-hero" aria-label="Knowledge Base">
            <div className="rsp-hero-body">
              <span className="page-eyebrow">Roofing guides</span>
              <h2>Find the right workflow for every roof</h2>
              <p>Step-by-step guides for leads, inspections, insurance claims, quotes and crews.</p>
              {renderSearch("Search articles", "Search articles...", "sp-kb-search")}
              <div className="rsp-chips" role="group" aria-label="Article topics">
                <button type="button" className={cn("filter-chip", kbCategory === "all" && "on")} aria-pressed={kbCategory === "all"} onClick={() => setKbCategory("all")}>
                  All Topics
                </button>
                {articleCategories.map(category => (
                  <button
                    key={category}
                    type="button"
                    className={cn("filter-chip", kbCategory === category && "on")}
                    aria-pressed={kbCategory === category}
                    onClick={() => setKbCategory(current => current === category ? "all" : category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>
            <div className="rsp-hero-art" aria-hidden="true">
              <Illustration name="inspection" />
            </div>
          </section>

          {filteredArticles.length > 0 ? (
            <div className="rsp-articles" id="sp-kb-articles">
              {filteredArticles.map((article, index) => {
                const look = articleStyle(article.category);
                return (
                  <button
                    key={article.id}
                    type="button"
                    className="card rsp-article"
                    style={{ "--i": index, "--kc": TONE_VAR[look.tone] } as CSSProperties}
                    aria-label={`Open ${article.title}`}
                    onClick={() => setSelectedArticle(article)}
                  >
                    <span className="rsp-article-band" aria-hidden="true" />
                    <span className="rsp-article-top">
                      <span className="rsp-article-ic"><Icon name={look.icon} size={19} /></span>
                      <Chip tone="muted" className="sm">{article.category}</Chip>
                      <span className="rsp-article-go" aria-hidden="true"><Icon name="arrowUpRight" size={16} /></span>
                    </span>
                    <h3>{article.title}</h3>
                    <p>{article.content}</p>
                    {article.tags.length > 0 && (
                      <span className="rsp-tags">
                        {article.tags.map(tag => <span key={tag}>#{tag}</span>)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <section className="card">
              <TplEmpty icon="file" title="No articles match your search" body="Try a different keyword or topic." />
            </section>
          )}
        </section>
      )}

      {/* ===== FAQ ===== */}
      {activeTab === "faq" && (
        <section className="rsp-panel" id="support-panel-faq" role="tabpanel" aria-labelledby="support-tab-faq">
          <section className="card rsp-hero">
            <div className="rsp-hero-body">
              <span className="page-eyebrow">Quick answers</span>
              <h2>Questions crews and office staff ask most</h2>
              <p>Answers about inspections, insurance claims, quotes, access and support tickets.</p>
              {renderSearch("Search FAQs, articles, and guides", "Search FAQs, articles, and guides...", "sp-faq-search")}
            </div>
            <div className="rsp-hero-art" aria-hidden="true">
              <Illustration name="stormShield" />
            </div>
          </section>

          <div className="rsp-faq">
            <aside className="rsp-faq-side">
              <section className="card rsp-folders">
                <nav className="ib-fnav" aria-label="FAQ categories">
                  {faqCategories.map(category => (
                    <button
                      key={category.id}
                      type="button"
                      className={cn("ib-folder", faqCategory === category.id && "on")}
                      aria-pressed={faqCategory === category.id}
                      onClick={() => setFaqCategory(category.id)}
                    >
                      <Icon name={FAQ_ICONS[category.id] ?? "info"} size={18} />
                      <span>{category.label}</span>
                      <em>{category.count}</em>
                    </button>
                  ))}
                </nav>
              </section>

              <section className="card rsp-side-card">
                <header className="card-head">
                  <div><h3>Popular guides</h3><p>Open a guide in place</p></div>
                  <div className="card-actions">
                    <button type="button" className="link-btn" onClick={() => selectTab("kb")}>View all</button>
                  </div>
                </header>
                <ul className="wtp-list">
                  {helpTopics.map((topic) => {
                    const look = articleStyle(topic.category);
                    return (
                      <li key={topic.id}>
                        <button type="button" className="wtp-item wtp-item-btn" onClick={() => setSelectedArticle(topic)}>
                          <span className="rsp-article-ic sm" style={{ "--kc": TONE_VAR[look.tone] } as CSSProperties}><Icon name={look.icon} size={15} /></span>
                          <div><strong>{topic.title}</strong><small>{topic.category}</small></div>
                          <Icon name="chevRight" size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </aside>

            <div className="rsp-faq-main">
              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>Frequently Asked Questions</h3>
                    <p>{filteredFaqs.length} answer{filteredFaqs.length === 1 ? "" : "s"}</p>
                  </div>
                </header>
                {filteredFaqs.length === 0 ? (
                  <TplEmpty icon="help" title="No FAQs match your search." body="Try another keyword or category." />
                ) : (
                  <ul className="rsp-faq-list" id="sp-faq-list">
                    {filteredFaqs.map(faq => {
                      const isOpen = expandedFaq === faq.id;
                      return (
                        <li key={faq.id} className={cn("rsp-faq-item", isOpen && "open")} data-cat={faq.category.toLowerCase()}>
                          <button
                            type="button"
                            className="rsp-faq-q"
                            aria-expanded={isOpen}
                            onClick={() => setExpandedFaq(isOpen ? null : faq.id)}
                          >
                            <span className="rsp-faq-ic"><Icon name={FAQ_ICONS[faq.category.toLowerCase()] ?? "info"} size={15} /></span>
                            <span className="rsp-faq-text">
                              <strong>{faq.question}</strong>
                              <small>{faq.category}</small>
                            </span>
                            <Icon name="chevDown" size={15} className="rsp-faq-chev" />
                          </button>
                          {isOpen && <div className="rsp-faq-a"><p>{faq.answer}</p></div>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="card rsp-contact">
                <span className="rsp-contact-ic"><Icon name="chat" size={20} /></span>
                <div className="rsp-contact-text">
                  <strong>Still need help?</strong>
                  <p>Message support from here, or email <a href="mailto:support@zodo.ca">support@zodo.ca</a>.</p>
                </div>
                <div className="rsp-contact-acts">
                  <a className="btn outline" href="mailto:support@zodo.ca"><Icon name="mail" size={15} /> Email Support</a>
                  <button type="button" className="btn accent" onClick={contactSupport}>
                    Contact Support <Icon name="arrowRight" size={15} />
                  </button>
                </div>
              </section>
            </div>
          </div>
        </section>
      )}

      {/* ===== ARTICLE DIALOG ===== */}
      <Dialog open={Boolean(selectedArticle)} onOpenChange={(open) => { if (!open) setSelectedArticle(null); }}>
        <DialogContent className="rsp-dlg sm:max-w-[520px]">
          {selectedArticle ? (
            <>
              <div className="pl-tpl pl-tpl-portal rsp-dlg-in">
                <DialogHeader className="rsp-dlg-head">
                  <span className="rsp-dlg-eyebrow">{selectedArticle.category}</span>
                  <DialogTitle>{selectedArticle.title}</DialogTitle>
                  <DialogDescription>Guide for the {selectedArticle.category.toLowerCase()} workflow</DialogDescription>
                </DialogHeader>
                <p className="rsp-dlg-text">{selectedArticle.content}</p>
                {selectedArticle.tags.length > 0 && (
                  <div className="rsp-tags">
                    {selectedArticle.tags.map(tag => <span key={tag}>#{tag}</span>)}
                  </div>
                )}
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setSelectedArticle(null)}>Close</Button>
                <Button onClick={openArticlePage}>Open Page</Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ===== NEW TICKET DIALOG ===== */}
      <Dialog open={isFormOpen} onOpenChange={(open) => { if (!open) closeForm(); }}>
        <DialogContent className="rsp-dlg rsp-dlg-scroll sm:max-w-[560px]">
          <div className="pl-tpl pl-tpl-portal rsp-dlg-in">
          <DialogHeader>
            <DialogTitle>Create Support Ticket</DialogTitle>
            <DialogDescription>Describe your issue and our team will follow up.</DialogDescription>
          </DialogHeader>
          <div className="rsp-form">
            <div className="rsp-field full">
              <label htmlFor="sp-nt-subject">Subject <span className="rsp-req">*</span></label>
              <input
                className={cn("rsp-input", formData.subject.length > 0 && trimmedSubject.length < 3 && "invalid")}
                id="sp-nt-subject"
                type="text"
                placeholder="Brief description of the issue"
                autoComplete="off"
                value={formData.subject}
                onChange={event => setFormData(p => ({ ...p, subject: event.target.value }))}
              />
              {formData.subject.length > 0 && trimmedSubject.length < 3 && (
                <p className="rsp-error">Subject must be at least 3 characters.</p>
              )}
            </div>
            <div className="rsp-field">
              <label htmlFor="sp-nt-category">Category <span className="rsp-req">*</span></label>
              <select
                className="rsp-input"
                id="sp-nt-category"
                value={formData.category}
                onChange={event => setFormData(p => ({ ...p, category: event.target.value }))}
              >
                <option value="Technical">Technical</option>
                <option value="Billing">Billing</option>
                <option value="Feature Request">Feature Request</option>
                <option value="Integration">Integration</option>
                <option value="General">General</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="rsp-field">
              <label htmlFor="sp-nt-priority">Priority <span className="rsp-req">*</span></label>
              <select
                className="rsp-input"
                id="sp-nt-priority"
                value={formData.priority}
                onChange={event => setFormData(p => ({ ...p, priority: event.target.value as TicketPriority }))}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="rsp-field full">
              <label htmlFor="sp-nt-desc">Description <span className="rsp-req">*</span></label>
              <textarea
                className={cn("rsp-input rsp-textarea", formData.description.length > 0 && trimmedDescription.length < 10 && "invalid")}
                id="sp-nt-desc"
                placeholder="Provide details about the issue..."
                value={formData.description}
                onChange={event => setFormData(p => ({ ...p, description: event.target.value }))}
              />
              {formData.description.length > 0 && trimmedDescription.length < 10 && (
                <p className="rsp-error">Description must be at least 10 characters.</p>
              )}
            </div>
            <div className="rsp-field full">
              <label htmlFor="sp-nt-page-url">Page URL <span className="rsp-req">*</span></label>
              <input
                className={cn("rsp-input", formData.pageUrl.length > 0 && !isValidTicketPageUrl(formData.pageUrl) && "invalid")}
                id="sp-nt-page-url"
                type="url"
                inputMode="url"
                autoCapitalize="none"
                maxLength={2048}
                placeholder="https://roofing.zodo.ca/page-with-issue"
                value={formData.pageUrl}
                onChange={event => setFormData(p => ({ ...p, pageUrl: event.target.value }))}
                aria-invalid={Boolean(formData.pageUrl && !isValidTicketPageUrl(formData.pageUrl))}
              />
              {formData.pageUrl && !isValidTicketPageUrl(formData.pageUrl) && (
                <p className="rsp-error">Enter a valid http:// or https:// page URL.</p>
              )}
            </div>
            <div className="rsp-field full">
              <div className="rsp-attach"><TicketAttachments files={selectedFiles} onChange={setSelectedFiles} disabled={isSubmitting} /></div>
            </div>
            <div className="rsp-field full rsp-requester">
              <span className="rsp-ini lg" aria-hidden="true">{initialsOf(currentRequester.name)}</span>
              <div>
                <small>Submitting as</small>
                <strong>{currentRequester.name}</strong>
                <small>{currentRequester.email || "Authenticated workspace user"}</small>
              </div>
            </div>
          </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={isSubmitting} onClick={closeForm}>Cancel</Button>
            <Button id="sp-nt-submit" disabled={!canSubmitTicket || isSubmitting} onClick={() => void handleCreateTicket()}>
              {isSubmitting ? <><Icon name="refresh" size={15} className="wtp-spin" /> Creating...</> : <><Icon name="send" size={15} /> Create Ticket</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== TICKET DETAIL DIALOG (template Inbox reader) ===== */}
      <Dialog open={isDetailOpen} onOpenChange={(open) => { if (!open) closeDetail(); }}>
        <DialogContent className="rsp-dlg rsp-dlg-scroll rsp-reader sm:max-w-[640px]">
          <div className="pl-tpl pl-tpl-portal rsp-dlg-in">
          {currentTicket ? (
            <>
              <DialogHeader className="rsp-dlg-head">
                <div className="rsp-reader-tags">
                  <span className="rsp-ticket-no">{currentTicket.ticketNumber}</span>
                  <Chip tone={STATUS_META[currentTicket.status].tone} dot className="sm">{STATUS_META[currentTicket.status].label}</Chip>
                  <Chip tone={PRIORITY_META[currentTicket.priority].tone} className="sm">{PRIORITY_META[currentTicket.priority].label}</Chip>
                  {isDetailLoading && <Chip tone="accent" className="sm"><Icon name="refresh" size={12} className="wtp-spin" /> Refreshing</Chip>}
                </div>
                <DialogTitle>{currentTicket.subject}</DialogTitle>
                <DialogDescription>{currentTicket.description}</DialogDescription>
              </DialogHeader>

              <dl className="rsp-facts">
                <div><dt>Category</dt><dd>{currentTicket.category}</dd></div>
                <div><dt>Assigned to</dt><dd>{currentTicket.assignee || "Unassigned"}</dd></div>
                <div><dt>Created</dt><dd>{formatDate(currentTicket.createdAt)}</dd></div>
                <div><dt>Comments</dt><dd>{currentTicket.messagesCount ?? currentTicket.messages.length}</dd></div>
                <div><dt>Requester</dt><dd>{currentTicket.requester}</dd></div>
                <div><dt>Email</dt><dd className="break-all">{currentTicket.requesterEmail}</dd></div>
              </dl>

              {currentTicket.pageUrl && isValidTicketPageUrl(currentTicket.pageUrl) && (
                <div className="rsp-block">
                  <p className="rsp-block-title">Page URL</p>
                  <a href={currentTicket.pageUrl} target="_blank" rel="noopener noreferrer" className="rsp-link">{currentTicket.pageUrl}</a>
                </div>
              )}

              {currentTicket.attachments.length > 0 && (
                <div className="rsp-block">
                  <p className="rsp-block-title">Attachments ({currentTicket.attachments.length})</p>
                  <div className="rsp-files">
                    {currentTicket.attachments.map((attachment) => (
                      <button
                        type="button"
                        key={`${attachment.url}-${attachment.name}`}
                        onClick={() => void handleAttachmentDownload(attachment)}
                        disabled={downloadingAttachment !== null}
                        aria-label={`Download ${attachment.name}`}
                        className="rsp-file"
                      >
                        <span className="rsp-file-ic"><Icon name="paperclip" size={15} /></span>
                        <span className="rsp-file-text">
                          <strong>{attachment.name}</strong>
                          <small>{attachment.size || attachment.type || "Attachment"}</small>
                        </span>
                        <Icon name="download" size={15} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rsp-block">
                <p className="rsp-block-title">Status</p>
                {canReopenTicket(currentTicket) ? (
                  <div className="rsp-status-row">
                    <span>This ticket is {currentTicket.status === "resolved" ? "resolved" : "closed"}. Reopen it with a comment if you still need help.</span>
                    <button type="button" className="btn accent sm" onClick={() => beginStatusAction(currentTicket, "reopen")}>
                      <Icon name="refresh" size={14} /> Reopen Ticket
                    </button>
                  </div>
                ) : canUpdateTickets ? (
                  <div className="rsp-status-row">
                    <span>Close this ticket when you no longer need help. You can reopen it later with a comment.</span>
                    <button type="button" className="btn outline sm" onClick={() => { setStatusComment(""); setStatusAction("close"); }}>
                      <Icon name="checkCircle" size={14} /> Close Ticket
                    </button>
                  </div>
                ) : (
                  <p className="rsp-note">You do not have permission to change this ticket.</p>
                )}
              </div>

              <div className="rsp-block">
                <p className="rsp-block-title">Conversation ({currentTicket.messages.length})</p>
                {currentTicket.messages.length === 0 ? (
                  <p className="rsp-note center">No messages yet</p>
                ) : (
                  <div className="rsp-thread">
                    {currentTicket.messages.map(msg => (
                      <article key={msg.id} className={cn("rsp-msg", msg.isStaff && "staff")}>
                        <span className="rsp-ini" aria-hidden="true">{initialsOf(msg.sender)}</span>
                        <div className="rsp-msg-body">
                          <div className="rsp-msg-from">
                            <strong>{msg.sender}</strong>
                            {msg.isStaff && <Chip tone="accent" className="sm">Staff</Chip>}
                            <time>{timeAgo(msg.timestamp)}</time>
                          </div>
                          <p>{msg.message}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {currentTicket.activity.length > 0 && (
                <div className="rsp-block">
                  <p className="rsp-block-title">Ticket Activity</p>
                  <ol className="rsp-activity">
                    {currentTicket.activity.map((entry) => (
                      <li key={entry.id} className={cn("rsp-act", entry.type)}>
                        <span className="rsp-act-dot" aria-hidden="true">
                          <Icon name={entry.type === "created" ? "plus" : entry.type === "internal_note" ? "note" : "comment"} size={13} />
                        </span>
                        <div>
                          <p className="rsp-act-head"><strong>{entry.actor}</strong> <small>{entry.type.replace("_", " ")}</small></p>
                          <p className="rsp-act-text">{entry.content}</p>
                          <time>{timeAgo(entry.createdAt)}</time>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {(canUpdateTickets || canDeleteTickets) && (
                <div className="rsp-block rsp-compose">
                  {canUpdateTickets && (
                    <textarea
                      value={replyText}
                      onChange={event => setReplyText(event.target.value)}
                      placeholder="Type your reply..."
                      aria-label="Reply to ticket"
                      className="rsp-input rsp-textarea"
                    />
                  )}
                  <div className="rsp-compose-foot">
                    {canDeleteTickets ? (
                      <button type="button" className="btn ghost sm" onClick={() => { setDeleteId(currentTicket.id); setIsDetailOpen(false); }}>
                        <Icon name="trash" size={14} /> Delete
                      </button>
                    ) : <span />}
                    {canUpdateTickets && (
                      <button type="button" className="btn accent sm" disabled={!replyText.trim()} onClick={() => void handleReply()}>
                        <Icon name="send" size={14} /> Send Reply
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Ticket details unavailable</DialogTitle>
                <DialogDescription>Pick a ticket again to load its full conversation.</DialogDescription>
              </DialogHeader>
            </>
          )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDetail}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== STATUS CONFIRMATION DIALOG ===== */}
      <Dialog open={Boolean(statusAction)} onOpenChange={(open) => { if (!open) cancelStatusAction(); }}>
        <DialogContent className="rsp-dlg rsp-dlg-scroll sm:max-w-[520px]">
          <div className="pl-tpl pl-tpl-portal rsp-dlg-in">
          <DialogHeader>
            <DialogTitle>{statusAction === "reopen" ? "Reopen this ticket?" : "Close this ticket?"}</DialogTitle>
            <DialogDescription>{statusAction === "reopen"
              ? "Tell support what is still not working so they can continue from this ticket's history."
              : "Support will be notified that this issue no longer needs attention."}</DialogDescription>
          </DialogHeader>
          <div className="rsp-form">
            <div className="rsp-field full">
              <label htmlFor="ticket-status-comment">
                {statusAction === "reopen" ? "What still needs to be fixed? *" : "Closing note (optional)"}
              </label>
              <textarea
                id="ticket-status-comment"
                value={statusComment}
                disabled={isStatusSubmitting}
                maxLength={10000}
                onChange={(event) => setStatusComment(event.target.value)}
                placeholder={statusAction === "reopen" ? "Describe what is still not resolved..." : "Add a note for support, if helpful..."}
                className="rsp-input rsp-textarea"
              />
            </div>
            {statusAction === "reopen" && (
              <>
                <div className="rsp-field full">
                  <label htmlFor="reopen-page-url">Page URL *</label>
                  <input
                    id="reopen-page-url"
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    maxLength={2048}
                    required
                    value={statusPageUrl}
                    disabled={isStatusSubmitting}
                    onChange={(event) => setStatusPageUrl(event.target.value)}
                    placeholder="https://roofing.zodo.ca/page-with-issue"
                    className={cn("rsp-input", statusPageUrl && !isValidTicketPageUrl(statusPageUrl) && "invalid")}
                    aria-invalid={Boolean(statusPageUrl && !isValidTicketPageUrl(statusPageUrl))}
                  />
                  {statusPageUrl && !isValidTicketPageUrl(statusPageUrl) && (
                    <p className="rsp-error">Enter a valid http:// or https:// page URL.</p>
                  )}
                </div>
                <div className="rsp-field full">
                  <div className="rsp-attach"><TicketAttachments files={statusFiles} onChange={setStatusFiles} disabled={isStatusSubmitting} /></div>
                </div>
              </>
            )}
          </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={isStatusSubmitting} onClick={cancelStatusAction}>Cancel</Button>
            <Button
              onClick={() => void submitStatusAction()}
              disabled={isStatusSubmitting || (statusAction === "reopen" && (!statusComment.trim() || !isValidTicketPageUrl(statusPageUrl)))}
            >
              {isStatusSubmitting ? "Saving..." : statusAction === "close" ? "Close Ticket" : "Reopen Ticket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== DELETE CONFIRMATION DIALOG ===== */}
      <Dialog open={Boolean(deleteId)} onOpenChange={(open) => { if (!open) setDeleteId(null); }}>
        <DialogContent className="rsp-dlg sm:max-w-[420px]">
          <div className="pl-tpl pl-tpl-portal rsp-dlg-in">
          <DialogHeader>
            <DialogTitle>Delete Ticket</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
          </DialogHeader>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void handleDelete()}>
              <Icon name="trash" size={14} /> Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TplPage>
  );
};

export default SupportPage;
