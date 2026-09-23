// src/pages/Support.tsx
import { useState, useMemo, useEffect, useCallback, type DragEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import useIsMobile from "@/hooks/useIsMobile";
import { TicketAttachments } from "@/components/support/TicketAttachments";
import { isValidTicketPageUrl } from "@/lib/support-ticket-url";
import {
  Headphones, Search, Plus, X, Eye, Pencil, Trash2, MoreVertical, RefreshCw,
  Sparkles, CheckCircle2, Clock, AlertTriangle, XCircle, MessageSquare,
  User, Users, Calendar, Mail, Send, ChevronRight, ChevronDown,
  BookOpen, HelpCircle, FileText, FolderOpen, Star, Zap,
  TrendingUp, ArrowUp, ArrowDown, Filter, Tag, CreditCard, Rocket,
  ThumbsUp, ThumbsDown, ExternalLink, Copy, Lightbulb,
  Paperclip,
  type LucideIcon,
} from "lucide-react";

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

interface KBArticle {
  id: string; title: string; content: string; category: string;
  views: number; helpful: number; notHelpful: number;
  status: "published" | "draft"; createdAt: string; updatedAt: string; author: string;
  tags: string[];
}

interface FAQ {
  id: string; question: string; answer: string; category: string;
  order: number; views: number; helpful: number;
}

// ============================================
// MOCK DATA
// ============================================
const now = new Date();
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

import {
  getTickets as apiGetTickets,
  getTicketById as apiGetTicketById,
  createTicket as apiCreateTicket,
  createTicketWithAttachments as apiCreateTicketWithAttachments,
  updateTicketStatus as apiUpdateStatus,
  addTicketMessage as apiAddMessage,
  deleteTicket as apiDeleteTicket,
  type SupportTicket as ApiTicket,
} from "@/services/supportTicketsService";
import { createSupportTicketsRealtimeStream } from "@/services/supportTicketsRealtime";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";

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

const mockArticles: KBArticle[] = [
  { id: "a1", title: "Getting Started with ZODO CRM", content: "Welcome to ZODO CRM! This guide covers the basics of setting up your account, adding contacts, managing leads, and navigating the dashboard.", category: "Getting Started", views: 1245, helpful: 89, notHelpful: 3, status: "published", createdAt: daysAgo(30), updatedAt: daysAgo(5), author: "Admin", tags: ["setup", "basics"] },
  { id: "a2", title: "Managing Invoices & Quotes", content: "Learn how to create, send, and track invoices and quotes. Includes templates, recurring invoices, and payment tracking features.", category: "Finance", views: 856, helpful: 67, notHelpful: 2, status: "published", createdAt: daysAgo(25), updatedAt: daysAgo(10), author: "Admin", tags: ["invoices", "quotes", "billing"] },
  { id: "a3", title: "Calendar & Scheduling Guide", content: "Master the calendar module: create events, set reminders, manage attendees, and use AI scheduling suggestions.", category: "Productivity", views: 634, helpful: 45, notHelpful: 1, status: "published", createdAt: daysAgo(20), updatedAt: daysAgo(8), author: "Sarah Chen", tags: ["calendar", "scheduling"] },
  { id: "a4", title: "API Integration Guide", content: "Connect ZODO CRM with your existing tools using our REST API. Includes authentication, endpoints, and code examples.", category: "Developer", views: 423, helpful: 38, notHelpful: 5, status: "published", createdAt: daysAgo(15), updatedAt: daysAgo(3), author: "Admin", tags: ["api", "integration", "developer"] },
  { id: "a5", title: "AI Features Overview", content: "Explore ZODO's AI-powered features: smart scheduling, lead scoring, deal predictions, and automated insights.", category: "AI & Automation", views: 987, helpful: 72, notHelpful: 4, status: "published", createdAt: daysAgo(10), updatedAt: daysAgo(2), author: "Admin", tags: ["ai", "automation", "intelligence"] },
  { id: "a6", title: "User Roles & Permissions", content: "Configure team roles, set granular permissions, and manage access control for your CRM workspace.", category: "Admin", views: 312, helpful: 28, notHelpful: 1, status: "draft", createdAt: daysAgo(5), updatedAt: daysAgo(1), author: "Admin", tags: ["roles", "permissions", "security"] },
];

const mockFAQs: FAQ[] = [
  { id: "f1", question: "How do I reset my password?", answer: "Go to Settings > Security > Change Password. Enter your current password and then your new password. If you've forgotten your password, use the 'Forgot Password' link on the login page.", category: "Account", order: 1, views: 2340, helpful: 156 },
  { id: "f2", question: "Can I import contacts from a CSV file?", answer: "Yes! Navigate to Contacts > Import > Upload CSV. Map your CSV columns to CRM fields and click Import. Supported formats: CSV, XLSX. Maximum 10,000 records per import.", category: "Data", order: 2, views: 1876, helpful: 134 },
  { id: "f3", question: "How do I create a recurring invoice?", answer: "Open any invoice and click 'Make Recurring'. Set the frequency (weekly, monthly, quarterly, yearly), start date, and optional end date. The system will automatically generate and optionally send invoices on schedule.", category: "Billing", order: 3, views: 1234, helpful: 98 },
  { id: "f4", question: "What integrations are available?", answer: "ZODO CRM integrates with: Google Workspace, Slack, QuickBooks, Stripe, Mailchimp, Zapier, and more. Visit Integrations page to connect your tools.", category: "Integrations", order: 4, views: 987, helpful: 76 },
  { id: "f5", question: "How does AI lead scoring work?", answer: "Our AI analyzes engagement patterns, demographics, and historical data to score leads 1-100. High scores indicate leads more likely to convert. Scores update in real-time as new interactions are recorded.", category: "AI Features", order: 5, views: 876, helpful: 65 },
  { id: "f6", question: "Can I customize the dashboard?", answer: "Yes! Click 'Customize' on the dashboard to add, remove, or rearrange widgets. You can choose from 20+ widget types including charts, KPIs, task lists, and AI insights.", category: "Customization", order: 6, views: 654, helpful: 54 },
  { id: "f7", question: "How do I set up email templates?", answer: "Go to Settings > Email > Templates. Create templates with dynamic variables like {name}, {company}, {deal_value}. Templates can be used in sequences, campaigns, and manual emails.", category: "Email", order: 7, views: 543, helpful: 43 },
  { id: "f8", question: "Is there a mobile app?", answer: "Yes! ZODO CRM is available on iOS and Android. Download from App Store or Google Play. The mobile app supports all core features including contacts, deals, tasks, and notifications.", category: "General", order: 8, views: 432, helpful: 32 },
];

const statusConfig: Record<string, { icon: LucideIcon; color: string; bg: string; label: string }> = {
  open: { icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-100", label: "Open" },
  "in-progress": { icon: Clock, color: "text-blue-600", bg: "bg-blue-100", label: "In Progress" },
  waiting: { icon: Clock, color: "text-purple-600", bg: "bg-purple-100", label: "Waiting" },
  resolved: { icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100", label: "Resolved" },
  closed: { icon: XCircle, color: "text-[#475569]", bg: "bg-[#F1F5F9]", label: "Closed" },
};

const priorityConfig: Record<string, { color: string; bg: string }> = {
  low: { color: "text-[#475569]", bg: "bg-[#F1F5F9]" },
  medium: { color: "text-blue-600", bg: "bg-blue-100" },
  high: { color: "text-orange-600", bg: "bg-orange-100" },
  urgent: { color: "text-red-600", bg: "bg-red-100" },
};

const getInitials = (name: string) => name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
const formatDate = (d: string) => new Date(d).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
const timeAgo = (d: string) => {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

function SupportFaqArt({ side }: { side: "left" | "right" }) {
  if (side === "right") {
    return (
      <svg viewBox="0 0 200 150" role="img" aria-label="Support agent illustration">
        <path d="M60 92c0-44 18-62 40-62s40 18 40 62" fill="none" stroke="#6c5ce7" strokeWidth="12" strokeLinecap="round" />
        <rect x="50" y="74" width="17" height="36" rx="8.5" fill="#7c5cf9" />
        <rect x="133" y="74" width="17" height="36" rx="8.5" fill="#7c5cf9" />
        <circle cx="100" cy="88" r="30" fill="#fff" />
        <circle cx="90" cy="86" r="3" fill="#2b2350" /><circle cx="110" cy="86" r="3" fill="#2b2350" />
        <path d="M92 96q8 6 16 0M58 104c4 18 18 22 32 20" fill="none" stroke="#2b2350" strokeWidth="3" strokeLinecap="round" />
        <circle cx="93" cy="124" r="5" fill="#2b2350" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 240 170" role="img" aria-label="Frequently asked questions illustration">
      <path d="M30 122q-6-34 12-52 14 24 6 52ZM20 124Q2 106 8 84q20 9 20 37ZM54 124q18-18 12-40-20 9-20 37Z" fill="#67ca80" />
      <rect x="52" y="120" width="142" height="22" rx="7" fill="#6c5ce7" /><rect x="60" y="100" width="126" height="20" rx="7" fill="#8a6cf6" /><rect x="68" y="82" width="110" height="18" rx="7" fill="#5b4bd1" />
      <path d="M120 16V6M96 26l-8-8m56 8 8-8" stroke="#ffd76a" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="120" cy="42" r="20" fill="#ffd76a" /><path d="M113 47q7-9 14 0" stroke="#f3b64a" strokeWidth="2.5" fill="none" strokeLinecap="round" /><rect x="113" y="61" width="14" height="9" rx="3" fill="#c9c0f2" />
      <circle cx="182" cy="38" r="17" fill="#3f8cf3" /><path d="m172 52-4 12 14-10Z" fill="#3f8cf3" /><text x="182" y="45" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff">?</text>
    </svg>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================
const SupportPage = () => {
  const { isMobile } = useIsMobile();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const initialTab = location.pathname.includes("knowledge-base") ? "kb" : location.pathname.includes("faq") ? "faq" : "tickets";
  const [activeTab, setActiveTab] = useState<"tickets" | "kb" | "faq">(initialTab);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [articles] = useState(mockArticles);
  const [faqs] = useState(mockFAQs);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ticketViewMode, setTicketViewMode] = useState<"list" | "kanban">("list");
  const [draggedTicket, setDraggedTicket] = useState<Ticket | null>(null);
  const [dropTarget, setDropTarget] = useState<Ticket["status"] | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const currentTicketId = currentTicket?.id ?? null;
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
  // Form state
  const currentRequester = useMemo(() => getCurrentRequester(), []);
  const canCreateTickets = useCanPerformAction("support", "create");
  const canUpdateTickets = useCanPerformAction("support", "update");
  const canDeleteTickets = useCanPerformAction("support", "delete");
  const [formData, setFormData] = useState({ subject: "", description: "", pageUrl: "", priority: "medium" as Ticket["priority"], category: "Technical" });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const trimmedSubject = formData.subject.trim();
  const trimmedDescription = formData.description.trim();
  const canSubmitTicket = trimmedSubject.length >= 3 && trimmedDescription.length >= 10 && isValidTicketPageUrl(formData.pageUrl);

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
    open: tickets.filter(t => t.status === "open").length,
    inProgress: tickets.filter(t => t.status === "in-progress").length,
    resolved: tickets.filter(t => t.status === "resolved" || t.status === "closed").length,
    avgResponseTime: "2.4h",
    totalArticles: articles.filter(a => a.status === "published").length,
    totalFaqs: faqs.length,
  }), [tickets, articles, faqs]);

  // AI insights
  const aiInsights = useMemo(() => {
    const insights: { icon: LucideIcon; text: string; type: string }[] = [];
    const urgentOpen = tickets.filter(t => t.status === "open" && (t.priority === "urgent" || t.priority === "high")).length;
    if (urgentOpen > 0) insights.push({ icon: AlertTriangle, text: `${urgentOpen} high/urgent ticket${urgentOpen > 1 ? "s" : ""} need immediate attention.`, type: "danger" });
    const waitingLong = tickets.filter(t => t.status === "waiting" && (Date.now() - new Date(t.updatedAt).getTime()) > 86400000).length;
    if (waitingLong > 0) insights.push({ icon: Clock, text: `${waitingLong} ticket${waitingLong > 1 ? "s" : ""} waiting for response > 24h.`, type: "warning" });
    if (stats.resolved > stats.open) insights.push({ icon: TrendingUp, text: "Resolution rate is above target — great work!", type: "success" });
    return insights;
  }, [tickets, stats]);

  // Filtered tickets
  const filteredTickets = useMemo(() => {
    let result = [...tickets];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => t.subject.toLowerCase().includes(q) || t.requester.toLowerCase().includes(q) || t.ticketNumber.toLowerCase().includes(q));
    }
    if (statusFilter !== "all") result = result.filter(t => t.status === statusFilter);
    return result;
  }, [tickets, searchQuery, statusFilter]);

  const filteredArticles = useMemo(() => {
    if (!searchQuery) return articles.filter(a => a.status === "published");
    const q = searchQuery.toLowerCase();
    return articles.filter(a => a.status === "published" && (a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q)));
  }, [articles, searchQuery]);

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

  const requestTicketMove = useCallback((ticket: Ticket, nextStatus: Ticket["status"]) => {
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

  const handleTicketDrop = useCallback((event: DragEvent<HTMLDivElement>, nextStatus: Ticket["status"]) => {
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
      toast({ title: "Ticket created", description: `${result.ticketNumber} is now in your support inbox. You can follow its progress and reply there.`, variant: "success" });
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

  const updateTicketStatus = async (id: string, status: Ticket["status"], comment?: string, details?: { pageUrl?: string; files?: File[] }): Promise<boolean> => {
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
    { id: "tickets" as const, label: "Tickets", icon: Headphones, count: tickets.filter(t => t.status === "open" || t.status === "in-progress").length },
    { id: "kb" as const, label: "Knowledge Base", icon: BookOpen, count: stats.totalArticles },
    { id: "faq" as const, label: "FAQ", icon: HelpCircle, count: stats.totalFaqs },
  ];

  const faqTopicStats = [
    { label: "All Topics", value: 32, icon: BookOpen, color: "text-[#6C5CE7]", bg: "bg-[#EEEAFE]" },
    { label: "Account", value: 6, icon: User, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Billing", value: 5, icon: CreditCard, color: "text-green-600", bg: "bg-green-50" },
    { label: "Features", value: 7, icon: Zap, color: "text-orange-500", bg: "bg-orange-50" },
    { label: "Integrations", value: 6, icon: FolderOpen, color: "text-red-500", bg: "bg-red-50" },
    { label: "Security", value: 4, icon: CheckCircle2, color: "text-teal-600", bg: "bg-teal-50" },
    { label: "General", value: 4, icon: HelpCircle, color: "text-indigo-600", bg: "bg-indigo-50" },
  ];

  const faqCategories = [
    { id: "all", label: "All Topics", icon: FolderOpen },
    { id: "account", label: "Account", icon: User },
    { id: "billing", label: "Billing", icon: CreditCard },
    { id: "features", label: "Features", icon: Rocket },
    { id: "integrations", label: "Integrations", icon: Zap },
    { id: "general", label: "General", icon: HelpCircle },
  ];

  const popularTopics = [
    { title: "Getting Started with ZODO CRM", views: "12K views", icon: Rocket, tone: "purple" },
    { title: "Managing Invoices & Quotes", views: "8.7K views", icon: FileText, tone: "green" },
    { title: "Integrations with Third-Party Apps", views: "7.5K views", icon: Zap, tone: "blue" },
    { title: "AI Features Overview", views: "6.2K views", icon: Sparkles, tone: "orange" },
  ];

  return (
    <div className="support-reference-page flex min-h-screen bg-[#F8FAFC]" data-active-tab={activeTab}>
      <div className="flex-1 overflow-auto">
        <div className={cn("max-w-[1400px] mx-auto", isMobile ? "p-3" : "p-6")}>
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className={cn("crm-module-header sticky top-0 z-20 mb-6 rounded-xl px-4 py-4", isMobile ? "space-y-4" : "")}>
            <div className={cn("crm-toolbar-row", isMobile && "items-start")}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-[#0891B2]/10 flex items-center justify-center"><Headphones size={20} className="text-[#0891B2]" /></div>
              <div className="crm-toolbar-meta">
                <h1 className="crm-toolbar-title">Support Center</h1>
                <p className="crm-toolbar-copy">{stats.open} open tickets · {stats.totalArticles} articles · {stats.totalFaqs} FAQs</p>
              </div>
            </div>
            <div className={cn("crm-toolbar-actions", isMobile && "flex-wrap")}>
              <Button variant="outline" size="sm" className="crm-toolbar-button crm-toolbar-button-secondary" onClick={() => { loadTickets(); toast({ title: "Refreshed" }); }}>
                <RefreshCw size={16} className={cn("mr-2", isLoading && "animate-spin")} />Refresh
              </Button>
              {activeTab === "tickets" && (
                <div className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-semibold border",
                  streamState === "live"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                )}>
                  {streamState === "live" ? "Live Sync" : "Reconnecting..."}
                </div>
              )}
              {activeTab === "tickets" && canCreateTickets && (
                <Button size="sm" className={cn("crm-toolbar-button crm-toolbar-button-primary", isMobile && "flex-1")} onClick={() => setIsFormOpen(true)}>
                  <Plus size={16} className="mr-2" />New Ticket
                </Button>
              )}
            </div>
            </div>
          </motion.div>

          {activeTab === "faq" && (
            <section className="support-reference-faq-hero">
              <div className="support-reference-faq-hero-art support-reference-faq-hero-art-left">
                <SupportFaqArt side="left" />
              </div>
              <div className="support-reference-faq-hero-copy">
                <h1>Frequently Asked Questi<span>ons</span></h1>
                <p>Find quick answers to common questions about ZODO CRM.</p>
                <div className="support-reference-faq-hero-search">
                  <Search size={15} aria-hidden="true" />
                  <input
                    value={searchQuery}
                    onChange={event => setSearchQuery(event.target.value)}
                    placeholder="Search FAQs, articles, and guides..."
                    aria-label="Search FAQs, articles, and guides"
                  />
                  <button type="button" aria-label="Search FAQs"><Search size={15} /></button>
                </div>
              </div>
              <div className="support-reference-faq-hero-art support-reference-faq-hero-art-right">
                <SupportFaqArt side="right" />
                <div><strong>Need Help?</strong><span>We're here<br />for you!</span></div>
              </div>
            </section>
          )}

          {/* AI Insights */}
          {activeTab !== "faq" && aiInsights.length > 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-1.5 px-2 py-1 bg-gradient-to-r from-[#0891B2]/10 to-purple-500/10 rounded-full">
                  <Sparkles size={12} className="text-[#0891B2]" /><span className="text-xs font-semibold text-[#0891B2]">AI Insights</span>
                </div>
              </div>
              <div className={cn(isMobile ? "-mx-1 overflow-x-auto pb-1" : "")}>
                <div className={cn("grid gap-3", isMobile ? "grid-flow-col auto-cols-[280px] px-1" : "grid-cols-1 md:grid-cols-3")}>
                {aiInsights.map((ins, i) => {
                  const InsIcon = ins.icon;
                  return (
                    <div key={i} className={cn("p-3 rounded-md border flex items-center gap-3",
                      ins.type === "danger" && "bg-red-50 border-red-200",
                      ins.type === "warning" && "bg-amber-50 border-amber-200",
                      ins.type === "success" && "bg-green-50 border-green-200")}>
                      <InsIcon size={16} className={cn(ins.type === "danger" && "text-red-600", ins.type === "warning" && "text-amber-600", ins.type === "success" && "text-green-600")} />
                      <p className="text-xs text-[#475569]">{ins.text}</p>
                    </div>
                  );
                })}
                </div>
              </div>
            </motion.div>
          )}

          {/* Stats */}
          {activeTab === "faq" ? (
            <div className="support-reference-faq-stats">
              {faqTopicStats.map((stat) => (
                <button type="button" key={stat.label} onClick={() => setFaqCategory(stat.label === "All Topics" ? "all" : stat.label.toLowerCase())}>
                  <span className={cn("support-reference-faq-stat-icon", stat.bg)}><stat.icon size={17} className={stat.color} /></span>
                  <span><small>{stat.label}</small><strong>{stat.value}</strong></span>
                </button>
              ))}
            </div>
          ) : (
            <div className={cn("mb-6", isMobile ? "-mx-1 overflow-x-auto pb-1" : "")}>
              <div className={cn("grid gap-4", isMobile ? "grid-flow-col auto-cols-[180px] px-1" : "grid-cols-2 md:grid-cols-4")}>
              {[
              { label: "Open Tickets", value: stats.open, icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-100" },
              { label: "In Progress", value: stats.inProgress, icon: Clock, color: "text-blue-600", bg: "bg-blue-100" },
              { label: "Resolved", value: stats.resolved, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100" },
              { label: "Avg Response", value: stats.avgResponseTime, icon: Zap, color: "text-[#0891B2]", bg: "bg-[#0891B2]/10" },
            ].map((s, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                whileHover={{ y: -4 }}
                className="bg-white rounded-md p-4 border border-[rgba(15,23,42,0.06)] hover:border-[#22D3EE]/30 hover:shadow-lg transition-all">
                <div className="flex items-center justify-between">
                  <div><p className="text-xs text-[#94A3B8]">{s.label}</p><p className="text-xl sm:text-2xl font-bold text-[#0F172A]">{s.value}</p></div>
                  <div className={cn("w-10 h-10 rounded-md flex items-center justify-center", s.bg)}><s.icon size={18} className={s.color} /></div>
                </div>
              </motion.div>
              ))}
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="support-reference-module-tabs mb-6 bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-1 overflow-x-auto" role="tablist" aria-label="Support sections">
            <div className="flex items-stretch gap-1 min-w-max">
            {tabs.map(tab => (
              <button key={tab.id} id={`support-tab-${tab.id}`} role="tab" aria-selected={activeTab === tab.id} aria-controls={`support-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const index = tabs.findIndex((item) => item.id === tab.id);
                  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
                  setActiveTab(tabs[next].id); setSearchQuery(""); setStatusFilter("all");
                  document.getElementById(`support-tab-${tabs[next].id}`)?.focus();
                }}
                onClick={() => { setActiveTab(tab.id); setSearchQuery(""); setStatusFilter("all"); }}
                className={cn("flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-md text-sm font-medium transition-all justify-center whitespace-nowrap shrink-0 min-h-11",
                  activeTab === tab.id ? "bg-[#0891B2] text-white shadow-sm" : "text-[#475569] hover:bg-[#F8FAFC]")}>
                <tab.icon size={16} />{tab.label}
                <span className={cn("px-1.5 py-0.5 rounded-full text-[10px] font-bold",
                  activeTab === tab.id ? "bg-white/20 text-white" : "bg-[#F1F5F9] text-[#475569]")}>{tab.count}</span>
              </button>
            ))}
            </div>
          </div>

          {/* Search */}
          <div className="support-reference-module-search mb-6">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                placeholder={activeTab === "tickets" ? "Search tickets..." : activeTab === "kb" ? "Search articles..." : "Search FAQs..."}
                className="pl-10 rounded-md border-[rgba(15,23,42,0.06)] h-11 bg-white" />
              {searchQuery && <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"><X size={14} /></button>}
            </div>
          </div>

          {/* TICKETS TAB */}
          {activeTab === "tickets" && (
            <div className="space-y-3" id="support-panel-tickets" role="tabpanel" aria-labelledby="support-tab-tickets">
              {/* Toolbar: Status filter pills */}
              <div className={cn("mb-4", isMobile ? "space-y-3" : "flex items-center justify-between")}>
                <div className={cn("flex items-center gap-2", isMobile && "overflow-x-auto pb-1")}>
                  {["all", "open", "in-progress", "waiting", "resolved", "closed"].map(s => (
                    <button key={s} onClick={() => setStatusFilter(s)}
                      className={cn("px-3 py-1.5 rounded-full text-xs font-medium transition-colors capitalize",
                        statusFilter === s ? "bg-[#0891B2] text-white" : "bg-white border border-[rgba(15,23,42,0.06)] text-[#475569] hover:bg-[#F8FAFC]")}>
                      {s === "all" ? "All" : s.replace("-", " ")}
                    </button>
                  ))}
                </div>
                <div className="inline-flex rounded-md border border-[rgba(15,23,42,0.10)] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setTicketViewMode("list")}
                    className={cn("rounded px-3 py-1.5 text-xs font-semibold transition-colors", ticketViewMode === "list" ? "bg-[#0891B2] text-white" : "text-[#64748B] hover:bg-[#F8FAFC]")}
                  >
                    List
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTicketViewMode("kanban"); setStatusFilter("all"); }}
                    className={cn("rounded px-3 py-1.5 text-xs font-semibold transition-colors", ticketViewMode === "kanban" ? "bg-[#0891B2] text-white" : "text-[#64748B] hover:bg-[#F8FAFC]")}
                  >
                    Kanban
                  </button>
                </div>
              </div>

              {/* LIST VIEW */}
              {ticketViewMode === "list" ? <>
              {filteredTickets.length === 0 ? (
                <div className="bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-16 text-center">
                  <Headphones size={48} className="text-[#94A3B8] mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-[#0F172A] mb-2">No tickets found</h3>
                  <p className="text-[#94A3B8] mb-4">All clear or adjust your filters</p>
                  {canCreateTickets ? (
                    <Button className="bg-[#0891B2] hover:bg-[#0891B2]/90 text-white rounded-md" onClick={() => setIsFormOpen(true)}><Plus size={16} className="mr-2" />New Ticket</Button>
                  ) : null}
                </div>
              ) : (
                <AnimatePresence>
                  {filteredTickets.map(ticket => {
                    const sc = statusConfig[ticket.status];
                    const StatusIcon = sc.icon;
                    const pc = priorityConfig[ticket.priority];
                    return (
                      <motion.div key={ticket.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        whileHover={{ y: -2 }}
                        className="bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-4 hover:border-[#22D3EE]/30 hover:shadow-lg transition-all cursor-pointer group"
                        onClick={() => { void openTicketDetail(ticket); }}>
                        <div className={cn("flex items-start gap-4", isMobile && "flex-col gap-3")}>
                          <div className={cn("w-10 h-10 rounded-md flex items-center justify-center shrink-0", sc.bg)}>
                            <StatusIcon size={18} className={sc.color} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-xs font-mono text-[#94A3B8]">{ticket.ticketNumber}</span>
                              <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold", sc.bg, sc.color)}>{sc.label}</span>
                              <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize", pc.bg, pc.color)}>{ticket.priority}</span>
                            </div>
                            <h3 className="font-semibold text-[#0F172A] group-hover:text-[#0891B2] transition-colors">{ticket.subject}</h3>
                            <p className="text-xs text-[#94A3B8] mt-1 line-clamp-1">{ticket.description}</p>
                            <div className="flex items-center gap-4 mt-2">
                              <span className="text-xs text-[#475569] flex items-center gap-1"><User size={12} />{ticket.requester}</span>
                              <span className="text-xs text-[#475569] flex items-center gap-1"><Clock size={12} />{timeAgo(ticket.updatedAt)}</span>
                              {ticket.messagesCount > 0 && <span className="text-xs text-[#475569] flex items-center gap-1"><MessageSquare size={12} />{ticket.messagesCount}</span>}
                              {ticket.assignee && <span className="text-xs text-[#0891B2] flex items-center gap-1"><Users size={12} />{ticket.assignee}</span>}
                            </div>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
                              <button className={cn("p-2 rounded-md hover:bg-white/10 text-[#475569] transition-all", isMobile ? "self-end opacity-100" : "opacity-0 group-hover:opacity-100")}><MoreVertical size={16} /></button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 rounded-md">
                              <DropdownMenuItem onClick={() => { void openTicketDetail(ticket); }} className="rounded-md"><Eye size={14} className="mr-2" />View</DropdownMenuItem>
                              {canReopenTicket(ticket) && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => beginStatusAction(ticket, "reopen")} className="rounded-md">
                                    <RefreshCw size={14} className="mr-2" />
                                    Reopen Ticket
                                  </DropdownMenuItem>
                                </>
                              )}
                              {canDeleteTickets ? (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => setDeleteId(ticket.id)} className="rounded-md text-red-600"><Trash2 size={14} className="mr-2" />Delete</DropdownMenuItem>
                                </>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
              </> : (
                <div className="overflow-x-auto pb-3">
                  <div className="grid min-w-[1060px] grid-cols-5 gap-3">
                    {(["open", "in-progress", "waiting", "resolved", "closed"] as Ticket["status"][]).map((status) => {
                      const config = statusConfig[status];
                      const StatusIcon = config.icon;
                      const columnTickets = filteredTickets.filter((ticket) => ticket.status === status);
                      const isDropTarget = dropTarget === status;

                      return (
                        <div
                          key={status}
                          className={cn(
                            "min-h-[420px] rounded-md border p-3 transition-colors",
                            isDropTarget ? "border-[#0891B2] bg-[#0891B2]/5" : "border-[rgba(15,23,42,0.08)] bg-[#F1F5F9]/70"
                          )}
                          onDragOver={(event) => { event.preventDefault(); setDropTarget(status); }}
                          onDragLeave={() => setDropTarget((current) => current === status ? null : current)}
                          onDrop={(event) => handleTicketDrop(event, status)}
                        >
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className={cn("flex h-7 w-7 items-center justify-center rounded-md", config.bg)}><StatusIcon size={14} className={config.color} /></span>
                              <span className="text-sm font-semibold text-[#0F172A]">{config.label}</span>
                            </div>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#64748B]">{columnTickets.length}</span>
                          </div>
                          <div className="space-y-2">
                            {columnTickets.map((ticket) => {
                              const priority = priorityConfig[ticket.priority];
                              return (
                                <article
                                  key={ticket.id}
                                  draggable={!isMobile}
                                  onDragStart={() => setDraggedTicket(ticket)}
                                  onDragEnd={() => { setDraggedTicket(null); setDropTarget(null); }}
                                  onClick={() => { void openTicketDetail(ticket); }}
                                  className={cn("cursor-pointer rounded-md border border-[rgba(15,23,42,0.08)] bg-white p-3 shadow-sm transition-shadow hover:shadow-md", !isMobile && "cursor-grab active:cursor-grabbing")}
                                >
                                  <div className="mb-2 flex items-start justify-between gap-2">
                                    <span className="font-mono text-[10px] text-[#94A3B8]">{ticket.ticketNumber}</span>
                                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold capitalize", priority.bg, priority.color)}>{ticket.priority}</span>
                                  </div>
                                  <h3 className="text-sm font-semibold leading-5 text-[#0F172A]">{ticket.subject}</h3>
                                  <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{ticket.description}</p>
                                  <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                                    <span className="truncate">{ticket.requester}</span>
                                    <span className="shrink-0">{timeAgo(ticket.updatedAt)}</span>
                                  </div>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
                                      <button type="button" className="mt-3 inline-flex w-full items-center justify-center rounded border border-[#E2E8F0] py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-[#F8FAFC]">Move ticket</button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start" className="w-44 rounded-md" onClick={event => event.stopPropagation()}>
                                      {(["open", "in-progress", "waiting", "resolved", "closed"] as Ticket["status"][]).filter((nextStatus) => nextStatus !== ticket.status).map((nextStatus) => (
                                        <DropdownMenuItem key={nextStatus} onClick={() => requestTicketMove(ticket, nextStatus)} className="rounded-md capitalize">
                                          Move to {statusConfig[nextStatus].label}
                                        </DropdownMenuItem>
                                      ))}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </article>
                              );
                            })}
                            {columnTickets.length === 0 ? <p className="rounded-md border border-dashed border-[#CBD5E1] px-3 py-8 text-center text-xs text-[#94A3B8]">Drop a ticket here</p> : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-xs text-[#64748B]">Drag tickets between columns. Reopening a resolved or closed ticket requires a comment; support manages all other workflow-stage changes.</p>
                </div>
              )}
            </div>
          )}

          {/* KNOWLEDGE BASE TAB */}
          {activeTab === "kb" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="support-panel-kb" role="tabpanel" aria-labelledby="support-tab-kb">
              {filteredArticles.map(article => (
                <motion.div key={article.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -4 }}
                  className="bg-white rounded-md border border-[rgba(15,23,42,0.06)] p-5 hover:border-[#22D3EE]/30 hover:shadow-lg transition-all cursor-pointer group">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-10 h-10 rounded-md bg-[#0891B2]/10 flex items-center justify-center"><BookOpen size={18} className="text-[#0891B2]" /></div>
                    <Badge variant="secondary" className="text-[10px] rounded-md">{article.category}</Badge>
                  </div>
                  <h3 className="font-semibold text-[#0F172A] mb-2 group-hover:text-[#0891B2] transition-colors">{article.title}</h3>
                  <p className="text-xs text-[#94A3B8] line-clamp-2 mb-3">{article.content}</p>
                  <div className="flex items-center gap-3 text-xs text-[#475569]">
                    <span className="flex items-center gap-1"><Eye size={12} />{article.views}</span>
                    <span className="flex items-center gap-1"><ThumbsUp size={12} />{article.helpful}</span>
                    <span className="flex items-center gap-1"><User size={12} />{article.author}</span>
                  </div>
                  {article.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3">
                      {article.tags.map(tag => <span key={tag} className="px-2 py-0.5 bg-[#F1F5F9] text-[#475569] rounded-full text-[10px]">#{tag}</span>)}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}

          {/* FAQ TAB */}
          {activeTab === "faq" && (
            <div className="support-reference-faq-columns" id="support-panel-faq" role="tabpanel" aria-labelledby="support-tab-faq">
              <aside className="support-reference-faq-side">
                <section className="support-reference-faq-card">
                  <header><span className="support-reference-card-icon orange"><TrendingUp size={16} /></span><strong>Popular Topics</strong><button type="button" onClick={() => setFaqCategory("all")}>View All <ChevronRight size={12} /></button></header>
                  <div className="support-reference-popular-list">
                    {popularTopics.map((topic, index) => (
                      <button type="button" className={cn(index === 0 && "active")} key={topic.title} onClick={() => toast({ title: topic.title, description: "Opening this sample help topic." })}>
                        <span className={cn("support-reference-popular-icon", topic.tone)}><topic.icon size={15} /></span>
                        <span><strong>{topic.title}</strong><small>{topic.views}</small></span>
                        <ChevronRight size={13} />
                      </button>
                    ))}
                  </div>
                </section>
                <section className="support-reference-contact-card">
                  <span><Headphones size={20} /></span><strong>Still need help?</strong>
                  <p>Our support team is ready to assist you.</p>
                  <button type="button" onClick={() => { setActiveTab("tickets"); setIsFormOpen(true); }}>Contact Support <ChevronRight size={13} /></button>
                </section>
              </aside>

              <main className="support-reference-faq-main">
                <div className="support-reference-faq-chips">
                  {faqCategories.map(category => (
                    <button type="button" key={category.id} className={cn(faqCategory === category.id && "active")} onClick={() => setFaqCategory(category.id)}>
                      <category.icon size={13} />{category.label}
                    </button>
                  ))}
                </div>
                <section className="support-reference-faq-card support-reference-accordion-card">
                  <header>
                    <span className="support-reference-card-icon purple"><FolderOpen size={16} /></span>
                    <span><strong>Frequently Asked Questions</strong><small>Quick answers to help you get the most out of ZODO CRM.</small></span>
                    <ChevronDown size={14} />
                  </header>
                  <div className="support-reference-accordion-list">
                    {filteredFaqs.length === 0 && <p className="support-reference-empty">No FAQs match your search.</p>}
                    {filteredFaqs.map(faq => (
                      <div key={faq.id} className={cn("support-reference-accordion-item", expandedFaq === faq.id && "open")}>
                        <button type="button" onClick={() => setExpandedFaq(expandedFaq === faq.id ? null : faq.id)} aria-expanded={expandedFaq === faq.id}>
                          <span><HelpCircle size={15} /></span>
                          <span><strong>{faq.question}</strong><small>{faq.answer}</small></span>
                          <ChevronDown size={13} />
                        </button>
                        <AnimatePresence>
                          {expandedFaq === faq.id && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                              <p>{faq.answer}</p>
                              <div><span>Was this helpful?</span><button type="button" onClick={() => toast({ title: "Thanks for the feedback!" })}><ThumbsUp size={12} /> Yes ({faq.helpful})</button><button type="button" onClick={() => toast({ title: "Thanks, we'll improve this!" })}><ThumbsDown size={12} /> No</button></div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ))}
                  </div>
                </section>
              </main>

              <aside className="support-reference-faq-side">
                <section className="support-reference-faq-card">
                  <header><strong>Quick Help</strong></header>
                  <div className="support-reference-quick-list">
                    <button type="button" onClick={() => navigate(`${location.pathname}?contact=message`)}><span className="purple"><MessageSquare size={15} /></span><span><strong>Message Support</strong><small>Start a support conversation</small></span></button>
                    <button type="button" onClick={() => { window.location.href = "mailto:support@zodo.ca"; }}><span className="blue"><Mail size={15} /></span><span><strong>Email Support</strong><small>support@zodo.ca</small></span></button>
                    <button type="button" onClick={() => toast({ title: "Phone Support", description: "+1 (888) 123-4567" })}><span className="green"><Headphones size={15} /></span><span><strong>Phone Support</strong><small>+1 (888) 123-4567</small></span></button>
                  </div>
                </section>
                <section className="support-reference-faq-card">
                  <header><strong>Top Articles</strong><button type="button" onClick={() => setActiveTab("kb")}>View All <ChevronRight size={12} /></button></header>
                  <div className="support-reference-popular-list compact">
                    {popularTopics.slice(0, 3).map(topic => (
                      <button type="button" key={topic.title} onClick={() => setActiveTab("kb")}><span className={cn("support-reference-popular-icon", topic.tone)}><topic.icon size={15} /></span><span><strong>{topic.title}</strong><small>{topic.views}</small></span></button>
                    ))}
                  </div>
                </section>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Dialog */}
      <Dialog open={isFormOpen} onOpenChange={open => { if (!isSubmitting) setIsFormOpen(open); }}>
        <DialogContent data-support-dialog className={cn(
          "p-0 max-h-[100dvh] overflow-y-auto",
          isMobile ? "h-[100dvh] w-screen max-w-none rounded-none border-0" : "sm:max-w-[500px] rounded-md",
        )}>
          <div className="p-6 border-b border-[rgba(15,23,42,0.06)]">
            <DialogHeader><DialogTitle className="text-xl font-bold text-[#0F172A]">Create Support Ticket</DialogTitle>
              <DialogDescription className="text-[#94A3B8]">Describe your issue and we'll get back to you.</DialogDescription></DialogHeader>
          </div>
          <div className="p-6 space-y-4">
            <div><Label className="text-xs text-[#475569]">Subject *</Label>
              <Input value={formData.subject} onChange={e => setFormData(p => ({ ...p, subject: e.target.value }))} placeholder="Brief description of the issue" className="mt-1 rounded-md" required /></div>
            {formData.subject.length > 0 && trimmedSubject.length < 3 && (
              <p className="text-xs text-red-600">Subject must be at least 3 characters.</p>
            )}
            <div><Label className="text-xs text-[#475569]">Description *</Label>
              <Textarea value={formData.description} onChange={e => setFormData(p => ({ ...p, description: e.target.value }))} placeholder="Provide details about the issue..." className="mt-1 rounded-md h-24" required /></div>
            {formData.description.length > 0 && trimmedDescription.length < 10 && (
              <p className="text-xs text-red-600">Description must be at least 10 characters.</p>
            )}
            <div>
              <Label htmlFor="ticket-page-url">Page URL *</Label>
              <Input id="ticket-page-url" type="url" inputMode="url" autoCapitalize="none" maxLength={2048} required
                value={formData.pageUrl} onChange={event => setFormData(p => ({ ...p, pageUrl: event.target.value }))}
                placeholder="https://roofing.zodo.ca/page-with-issue" className="mt-1 rounded-md"
                aria-invalid={Boolean(formData.pageUrl && !isValidTicketPageUrl(formData.pageUrl))} />
              {formData.pageUrl && !isValidTicketPageUrl(formData.pageUrl) && <p className="mt-1 text-xs text-red-600">Enter a valid http:// or https:// page URL.</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label className="text-xs text-[#475569]">Priority</Label>
                <Select value={formData.priority} onValueChange={v => setFormData(p => ({ ...p, priority: v as Ticket["priority"] }))}>
                  <SelectTrigger className="mt-1 rounded-md"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="urgent">Urgent</SelectItem></SelectContent>
                </Select></div>
              <div><Label className="text-xs text-[#475569]">Category</Label>
                <Select value={formData.category} onValueChange={v => setFormData(p => ({ ...p, category: v }))}>
                  <SelectTrigger className="mt-1 rounded-md"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Technical">Technical</SelectItem><SelectItem value="Billing">Billing</SelectItem><SelectItem value="Feature Request">Feature Request</SelectItem><SelectItem value="Integration">Integration</SelectItem><SelectItem value="Other">Other</SelectItem></SelectContent>
                </Select></div>
            </div>
            <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-[#F8FAFC] p-3">
              <p className="text-xs font-medium text-[#475569]">Submitting as</p>
              <p className="text-sm font-semibold text-[#0F172A] mt-1">{currentRequester.name}</p>
              <p className="text-xs text-[#94A3B8]">{currentRequester.email || "Authenticated workspace user"}</p>
            </div>
            <TicketAttachments files={selectedFiles} onChange={setSelectedFiles} disabled={isSubmitting} />
          </div>
          <DialogFooter className="p-6 pt-0 gap-3">
            <Button variant="outline" disabled={isSubmitting} onClick={() => { setIsFormOpen(false); setSelectedFiles([]); }} className="rounded-md">Cancel</Button>
            <Button onClick={handleCreateTicket} disabled={!canSubmitTicket || isSubmitting} className="bg-[#0891B2] hover:bg-[#0891B2]/90 text-white rounded-md">
              {isSubmitting ? <><RefreshCw size={16} className="mr-2 animate-spin" />Creating...</> : <><Plus size={16} className="mr-2" />Create Ticket</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ticket Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={(open) => {
        setIsDetailOpen(open);
        if (!open) {
          setReplyText("");
          setIsDetailLoading(false);
        }
      }}>
        <DialogContent data-support-dialog className={cn(
          "p-0 overflow-hidden overflow-y-auto",
          isMobile ? "h-[100dvh] w-screen max-w-none rounded-none border-0" : "sm:max-w-[600px] rounded-md max-h-[90vh]",
        )}>
          {currentTicket ? (() => {
            const sc = statusConfig[currentTicket.status];
            const StatusIcon = sc.icon;

            return (
              <>
                <div className="p-6 border-b border-[rgba(15,23,42,0.06)] bg-gradient-to-r from-[#0891B2]/5 to-transparent">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-xs font-mono text-[#94A3B8]">{currentTicket.ticketNumber}</span>
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-semibold", sc.bg, sc.color)}>
                      <StatusIcon size={12} className="inline mr-1" />
                      {sc.label}
                    </span>
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-semibold capitalize", priorityConfig[currentTicket.priority].bg, priorityConfig[currentTicket.priority].color)}>
                      {currentTicket.priority}
                    </span>
                    {isDetailLoading ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#0891B2] border border-[#0891B2]/10">
                        <RefreshCw size={11} className="animate-spin" />
                        Refreshing
                      </span>
                    ) : null}
                  </div>
                  <h2 className="text-xl font-bold text-[#0F172A]">{currentTicket.subject}</h2>
                  <p className="text-sm text-[#475569] mt-1">{currentTicket.description}</p>
                  <div className="flex flex-wrap items-center gap-4 mt-3">
                    <span className="text-xs text-[#475569] flex items-center gap-1"><User size={12} />{currentTicket.requester}</span>
                    <span className="text-xs text-[#475569] flex items-center gap-1"><Mail size={12} />{currentTicket.requesterEmail}</span>
                    <span className="text-xs text-[#475569] flex items-center gap-1"><Calendar size={12} />{formatDate(currentTicket.createdAt)}</span>
                    {currentTicket.assignee ? <span className="text-xs text-[#0891B2] flex items-center gap-1"><Users size={12} />{currentTicket.assignee}</span> : null}
                  </div>
                </div>
                <div className="p-6 space-y-5">
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#0F172A]">Status</p>
                    {canReopenTicket(currentTicket) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[#94A3B8]">This ticket is {currentTicket.status === "resolved" ? "resolved" : "closed"}. Reopen it with a comment if you still need help.</span>
                        <Button
                          size="sm"
                          className="bg-[#0891B2] hover:bg-[#0891B2]/90 text-white rounded-md"
                          onClick={() => beginStatusAction(currentTicket, "reopen")}
                        >
                          <RefreshCw size={14} className="mr-1" />
                          Reopen Ticket
                        </Button>
                      </div>
                    ) : canUpdateTickets ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[#64748B]">Close this ticket when you no longer need help. You can reopen it later with a comment.</span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-md border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                          onClick={() => { setStatusComment(""); setStatusAction("close"); }}
                        >
                          <CheckCircle2 size={14} className="mr-1" />
                          Close Ticket
                        </Button>
                      </div>
                    ) : (
                      <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
                        You do not have permission to change this ticket.
                      </div>
                    )}
                  </div>

                  {currentTicket.pageUrl && isValidTicketPageUrl(currentTicket.pageUrl) && <div className="mb-4 min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A]">Page URL</p>
                    <a href={currentTicket.pageUrl} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-cyan-700 underline">{currentTicket.pageUrl}</a>
                  </div>}
                  {currentTicket.attachments.length > 0 ? (
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-[#0F172A]">Attachments ({currentTicket.attachments.length})</p>
                      <div className="grid gap-2">
                        {currentTicket.attachments.map((attachment) => (
                          <a
                            key={`${attachment.url}-${attachment.name}`}
                            href={attachment.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-[#F8FAFC] p-3 hover:border-[#0891B2]/30 hover:bg-white transition-colors"
                          >
                            <div className="w-9 h-9 rounded-md bg-[#0891B2]/10 flex items-center justify-center shrink-0">
                              <Paperclip size={16} className="text-[#0891B2]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#0F172A] truncate">{attachment.name}</p>
                              <p className="text-xs text-[#94A3B8]">{attachment.size || attachment.type || "Attachment"}</p>
                            </div>
                            <ExternalLink size={14} className="text-[#94A3B8]" />
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-[#0F172A]">Conversation ({currentTicket.messages.length})</p>
                    {currentTicket.messages.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] text-center py-4">No messages yet</p>
                    ) : currentTicket.messages.map(msg => (
                      <div key={msg.id} className={cn("p-3 rounded-md", msg.isStaff ? "bg-[#0891B2]/5 border border-[#0891B2]/10" : "bg-[#F8FAFC]")}>
                        <div className="flex items-center justify-between mb-1 gap-3">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            {msg.sender}
                            {msg.isStaff && <Badge variant="secondary" className="ml-2 text-[9px]">Staff</Badge>}
                          </span>
                          <span className="text-xs text-[#94A3B8] whitespace-nowrap">{timeAgo(msg.timestamp)}</span>
                        </div>
                        <p className="text-sm text-[#475569] whitespace-pre-wrap">{msg.message}</p>
                      </div>
                    ))}
                  </div>

                  {currentTicket.activity.length > 0 ? (
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-[#0F172A]">Ticket Activity</p>
                      <div className="space-y-2">
                        {currentTicket.activity.map((entry) => (
                          <div key={entry.id} className="flex items-start gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-white p-3">
                            <div className="mt-0.5 w-8 h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center shrink-0">
                              {entry.type === "created" ? <Plus size={14} className="text-[#0891B2]" /> : entry.type === "internal_note" ? <Lightbulb size={14} className="text-[#D97706]" /> : <MessageSquare size={14} className="text-[#0891B2]" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-[#0F172A]">{entry.actor}</p>
                                <span className="text-[11px] uppercase tracking-wide text-[#94A3B8]">{entry.type.replace("_", " ")}</span>
                              </div>
                              <p className="text-sm text-[#475569] mt-1 whitespace-pre-wrap">{entry.content}</p>
                              <p className="text-xs text-[#94A3B8] mt-1">{timeAgo(entry.createdAt)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {(canUpdateTickets || canDeleteTickets) ? (
                    <div className="space-y-2">
                      {canUpdateTickets ? (
                        <Textarea value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Type your reply..." className="rounded-md h-20" />
                      ) : null}
                      <div className="flex justify-between gap-3">
                        {canDeleteTickets ? (
                          <Button variant="outline" onClick={() => { setDeleteId(currentTicket.id); setIsDetailOpen(false); }} className="rounded-md text-red-600 border-red-200 hover:bg-red-50" size="sm">
                            <Trash2 size={14} className="mr-1" />Delete
                          </Button>
                        ) : <div />}
                        {canUpdateTickets ? (
                          <Button onClick={handleReply} disabled={!replyText.trim()} className="bg-[#0891B2] hover:bg-[#0891B2]/90 text-white rounded-md" size="sm">
                            <Send size={14} className="mr-1" />Send Reply
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            );
          })() : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center">
              <Headphones size={28} className="text-[#94A3B8]" />
              <p className="text-sm font-medium text-[#0F172A]">Ticket details unavailable</p>
              <p className="text-xs text-[#94A3B8]">Pick a ticket again to load its full conversation.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={statusAction !== null} onOpenChange={(open) => {
        if (!open && !isStatusSubmitting) {
          setStatusAction(null);
          setStatusComment("");
          setStatusFiles([]);
          setStatusPageUrl("");
        }
      }}>
        <DialogContent data-support-dialog className="max-h-[90dvh] overflow-y-auto rounded-md sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{statusAction === "close" ? "Close this ticket?" : "Reopen this ticket?"}</DialogTitle>
            <DialogDescription>
              {statusAction === "close"
                ? "Support will be notified that this issue no longer needs attention."
                : "Tell support what is still not working so they can continue from this ticket's history."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ticket-status-comment">
              {statusAction === "reopen" ? "What still needs to be fixed? *" : "Closing note (optional)"}
            </Label>
            <Textarea
              id="ticket-status-comment"
              value={statusComment}
              disabled={isStatusSubmitting}
              maxLength={10000}
              onChange={(event) => setStatusComment(event.target.value)}
              placeholder={statusAction === "reopen" ? "Describe what is still not resolved..." : "Add a note for support, if helpful..."}
              className="min-h-24 rounded-md"
            />
          </div>
          {statusAction === "reopen" && <>
            <div className="space-y-2">
              <Label htmlFor="reopen-page-url">Page URL *</Label>
              <Input id="reopen-page-url" type="url" inputMode="url" autoCapitalize="none" maxLength={2048} required
                value={statusPageUrl} disabled={isStatusSubmitting} onChange={event => setStatusPageUrl(event.target.value)}
                placeholder="https://roofing.zodo.ca/page-with-issue"
                aria-invalid={Boolean(statusPageUrl && !isValidTicketPageUrl(statusPageUrl))} />
              {statusPageUrl && !isValidTicketPageUrl(statusPageUrl) && <p className="text-xs text-red-600">Enter a valid http:// or https:// page URL.</p>}
            </div>
            <TicketAttachments files={statusFiles} onChange={setStatusFiles} disabled={isStatusSubmitting} />
          </>}
          <DialogFooter className="gap-3">
            <Button variant="outline" disabled={isStatusSubmitting} onClick={() => { setStatusAction(null); setStatusComment(""); setStatusFiles([]); }} className="rounded-md">Cancel</Button>
            <Button
              onClick={() => void submitStatusAction()}
              disabled={isStatusSubmitting || (statusAction === "reopen" && (!statusComment.trim() || !isValidTicketPageUrl(statusPageUrl)))}
              className="rounded-md bg-[#0891B2] text-white hover:bg-[#0891B2]/90"
            >
              {isStatusSubmitting ? "Saving..." : statusAction === "close" ? "Close Ticket" : "Reopen Ticket"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader><AlertDialogTitle>Delete Ticket</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 rounded-md">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SupportPage;
