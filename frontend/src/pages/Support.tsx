// src/pages/Support.tsx
import { useState, useMemo, useEffect, useCallback, type DragEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import "./support-reference.css";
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

const STATUS_META: Record<Ticket["status"], { label: string; badge: string; icon: string }> = {
  open: { label: "Open", badge: "st-open", icon: "fa-solid fa-triangle-exclamation" },
  "in-progress": { label: "In Progress", badge: "st-inprogress", icon: "fa-regular fa-clock" },
  waiting: { label: "Waiting", badge: "st-waiting", icon: "fa-regular fa-hourglass-half" },
  resolved: { label: "Resolved", badge: "st-resolved", icon: "fa-regular fa-circle-check" },
  closed: { label: "Closed", badge: "st-closed", icon: "fa-regular fa-circle-xmark" },
};

const PRIORITY_META: Record<Ticket["priority"], { label: string; badge: string; icon: string }> = {
  low: { label: "Low", badge: "pr-low", icon: "fa-solid fa-arrow-down" },
  medium: { label: "Medium", badge: "pr-medium", icon: "fa-solid fa-minus" },
  high: { label: "High", badge: "pr-high", icon: "fa-solid fa-arrow-up" },
  urgent: { label: "Urgent", badge: "pr-urgent", icon: "fa-solid fa-triangle-exclamation" },
};

const FAQ_TONES: Record<string, { tone: string; chip: string; icon: string }> = {
  all: { tone: "purple", chip: "", icon: "fa-solid fa-layer-group" },
  account: { tone: "blue", chip: "c-blue", icon: "fa-regular fa-user" },
  billing: { tone: "green", chip: "c-green", icon: "fa-regular fa-credit-card" },
  features: { tone: "orange", chip: "c-orange", icon: "fa-solid fa-rocket" },
  security: { tone: "teal", chip: "c-teal", icon: "fa-solid fa-shield-halved" },
  general: { tone: "indigo", chip: "c-indigo", icon: "fa-solid fa-circle-info" },
};

const faqTone = (id: string) => FAQ_TONES[id] ?? FAQ_TONES.general;

const FAQ_ITEM_ICONS: Record<string, string> = {
  Account: "fa-solid fa-lock",
  Billing: "fa-regular fa-credit-card",
  Features: "fa-solid fa-rocket",
  Security: "fa-solid fa-shield-halved",
  General: "fa-regular fa-circle-question",
};

const ARTICLE_ICONS = [
  "fa-solid fa-rocket",
  "fa-regular fa-file-invoice",
  "fa-regular fa-calendar",
  "fa-solid fa-code",
  "fa-solid fa-brain",
];
const ARTICLE_TONES = ["indigo", "purple", "blue", "teal", "violet"];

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
      <svg viewBox="0 0 200 150" role="img" aria-label="Support agent illustration" fill="none">
        <path d="M60 92 C 60 48 78 30 100 30 C 122 30 140 48 140 92" stroke="#6c5ce7" strokeWidth="12" strokeLinecap="round" />
        <rect x="50" y="74" width="17" height="36" rx="8.5" fill="#7c5cf9" />
        <rect x="133" y="74" width="17" height="36" rx="8.5" fill="#7c5cf9" />
        <circle cx="100" cy="88" r="30" fill="#ffffff" />
        <circle cx="90" cy="86" r="3" fill="#2b2350" />
        <circle cx="110" cy="86" r="3" fill="#2b2350" />
        <path d="M92 96 q 8 6 16 0" stroke="#2b2350" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <path d="M58 104 C 62 122 76 126 90 124" stroke="#2b2350" strokeWidth="4" strokeLinecap="round" />
        <circle cx="93" cy="124" r="5" fill="#2b2350" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 240 170" role="img" aria-label="Frequently asked questions illustration" fill="none">
      <path d="M30 122 q -6 -34 12 -52 q 14 24 6 52 Z" fill="#7ed491" />
      <path d="M20 124 q -18 -18 -12 -40 q 20 9 20 37 Z" fill="#5cc479" />
      <path d="M54 124 q 18 -18 12 -40 q -20 9 -20 37 Z" fill="#5cc479" />
      <rect x="52" y="120" width="142" height="22" rx="7" fill="#6c5ce7" />
      <rect x="60" y="100" width="126" height="20" rx="7" fill="#8a6cf6" />
      <rect x="68" y="82" width="110" height="18" rx="7" fill="#5b4bd1" />
      <rect x="180" y="125" width="8" height="12" rx="2" fill="#ffffff" opacity="0.85" />
      <rect x="172" y="104" width="8" height="12" rx="2" fill="#ffffff" opacity="0.85" />
      <rect x="164" y="86" width="8" height="10" rx="2" fill="#ffffff" opacity="0.85" />
      <g>
        <g stroke="#ffd76a" strokeWidth="3.5" strokeLinecap="round">
          <path d="M120 16 v-10" /><path d="M96 26 l-8 -8" /><path d="M144 26 l8 -8" />
        </g>
        <circle cx="120" cy="42" r="20" fill="#ffd76a" />
        <path d="M113 47 q 7 -9 14 0" stroke="#f3b64a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <rect x="113" y="61" width="14" height="9" rx="3" fill="#c9c0f2" />
      </g>
      <circle cx="182" cy="38" r="17" fill="#3f8cf3" />
      <path d="M172 52 l-4 12 14 -10 Z" fill="#3f8cf3" />
      <text x="182" y="45" textAnchor="middle" fontSize="20" fontWeight="800" fill="#ffffff" fontFamily="Inter, sans-serif">?</text>
    </svg>
  );
}

function SupportHeroArt() {
  return (
    <svg className="sp-hero-svg" viewBox="0 0 760 260" fill="none" aria-hidden="true">
      <path d="M0 205 Q 110 130 240 185 Q 350 230 470 180 Q 610 125 760 195 L 760 260 L 0 260 Z" fill="#e9e5fb" opacity="0.8" />
      <path d="M0 228 Q 150 185 300 215 Q 460 245 600 210 Q 690 188 760 215 L 760 260 L 0 260 Z" fill="#ddd6f8" opacity="0.75" />
      <g fill="#e6e1fa">
        <ellipse cx="90" cy="52" rx="38" ry="11" /><ellipse cx="118" cy="43" rx="24" ry="8" />
        <ellipse cx="668" cy="40" rx="34" ry="10" /><ellipse cx="694" cy="32" rx="20" ry="7" />
        <ellipse cx="540" cy="24" rx="26" ry="8" />
      </g>
      <g fill="#a78bfa">
        <path d="M185 26 l3.5 9 9 3.5 -9 3.5 -3.5 9 -3.5 -9 -9 -3.5 9 -3.5 Z" />
        <path d="M497 20 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" fill="#8a6cf6" />
        <path d="M735 96 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" />
        <circle cx="258" cy="66" r="3.5" fill="#c3b4f9" />
        <circle cx="610" cy="64" r="3.5" fill="#c3b4f9" />
        <circle cx="452" cy="230" r="5" fill="#b9a7f8" />
      </g>
      <g>
        <rect x="42" y="52" width="150" height="118" rx="12" fill="#ffffff" opacity="0.96" />
        <rect x="42" y="52" width="150" height="38" rx="12" fill="url(#sp-gp)" />
        <rect x="42" y="72" width="150" height="18" fill="url(#sp-gp)" />
        <circle cx="64" cy="71" r="9" fill="#ffffff" opacity="0.92" />
        <path d="M60 71 h8 M64 67 v8" stroke="#7c5cf9" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="80" y="64" width="66" height="5" rx="2.5" fill="#ffffff" opacity="0.9" />
        <rect x="80" y="74" width="46" height="5" rx="2.5" fill="#ffffff" opacity="0.6" />
        <circle cx="64" cy="110" r="8" fill="#d9d2f6" />
        <rect x="80" y="103" width="76" height="5" rx="2.5" fill="#e4e0f4" />
        <rect x="80" y="113" width="54" height="5" rx="2.5" fill="#eceaf6" />
        <circle cx="64" cy="142" r="8" fill="#d9d2f6" />
        <rect x="80" y="135" width="76" height="5" rx="2.5" fill="#e4e0f4" />
        <rect x="80" y="145" width="48" height="5" rx="2.5" fill="#eceaf6" />
      </g>
      <ellipse cx="390" cy="232" rx="112" ry="13" fill="#d7d0f5" />
      <ellipse cx="390" cy="227" rx="92" ry="10" fill="#c9c0f2" />
      <g>
        <path d="M312 152 C 312 92 340 60 390 60 C 440 60 468 92 468 152" stroke="#2b2350" strokeWidth="20" strokeLinecap="round" />
        <rect x="298" y="128" width="28" height="64" rx="13" fill="url(#sp-gp-head)" />
        <rect x="454" y="128" width="28" height="64" rx="13" fill="url(#sp-gp-head)" />
        <rect x="304" y="138" width="15" height="44" rx="7" fill="#5b4bd1" opacity="0.5" />
        <rect x="461" y="138" width="15" height="44" rx="7" fill="#5b4bd1" opacity="0.5" />
        <circle cx="390" cy="150" r="46" fill="#ffffff" />
        <circle cx="390" cy="150" r="46" stroke="#e6e1fa" strokeWidth="2.5" />
        <circle cx="372" cy="150" r="5.5" fill="#8a6cf6" />
        <circle cx="390" cy="150" r="5.5" fill="#a78bfa" />
        <circle cx="408" cy="150" r="5.5" fill="#c3b4f9" />
        <path d="M310 186 C 314 214 338 222 366 219" stroke="#2b2350" strokeWidth="7" strokeLinecap="round" />
        <circle cx="371" cy="219" r="8" fill="#2b2350" />
      </g>
      <g>
        <path d="M540 200 q -5 -32 10 -48 q 12 20 5 48 Z" fill="#7ed491" />
        <path d="M530 202 q -17 -17 -12 -37 q 19 8 19 34 Z" fill="#5cc479" />
        <path d="M559 202 q 17 -17 12 -37 q -19 8 -19 34 Z" fill="#5cc479" />
        <path d="M528 200 h40 l-6 30 h-28 Z" fill="#f3c86e" />
        <rect x="525" y="197" width="46" height="8" rx="4" fill="#e8b355" />
      </g>
      <g>
        <rect x="612" y="86" width="140" height="100" rx="9" fill="#ffffff" stroke="#e2dcf8" strokeWidth="2.5" />
        <rect x="626" y="100" width="52" height="14" rx="7" fill="url(#sp-gp)" />
        <circle cx="635" cy="107" r="4" fill="#ffffff" opacity="0.9" />
        <rect x="644" y="105" width="24" height="4.5" rx="2.25" fill="#ffffff" opacity="0.8" />
        <circle cx="648" cy="142" r="14" fill="#f6c39a" />
        <path d="M634 138 a14 14 0 0 1 28 0 l-2.5 -9 a14 9 0 0 0 -23 0 Z" fill="#8a6cf6" />
        <rect x="672" y="130" width="66" height="6" rx="3" fill="#e4e0f4" />
        <rect x="672" y="142" width="50" height="6" rx="3" fill="#eceaf6" />
        <circle cx="638" cy="168" r="4.5" fill="#ffb86c" />
        <rect x="650" y="165" width="78" height="6" rx="3" fill="#eceaf6" />
        <path d="M598 186 h168 l11 16 H587 Z" fill="#d9d2f6" />
      </g>
      <g>
        <rect x="648" y="58" width="58" height="20" rx="10" fill="url(#sp-gp)" />
        <circle cx="660" cy="68" r="4.5" fill="#ffffff" opacity="0.9" />
        <rect x="670" y="66" width="26" height="4.5" rx="2.25" fill="#ffffff" opacity="0.8" />
      </g>
    </svg>
  );
}

function TicketArt() {
  return (
    <svg viewBox="0 0 240 150" fill="none" aria-hidden="true">
      <ellipse cx="120" cy="132" rx="105" ry="14" fill="#efedfb" />
      <g fill="#e6e1fa">
        <ellipse cx="40" cy="34" rx="24" ry="7" /><ellipse cx="58" cy="28" rx="14" ry="5" />
        <ellipse cx="204" cy="26" rx="20" ry="6" />
      </g>
      <rect x="116" y="92" width="10" height="42" rx="3" fill="#8a6cf6" />
      <path d="M74 96 V70 a24 24 0 0 1 24 -24 h44 a24 24 0 0 1 24 24 v26 Z" fill="url(#sp-gp)" />
      <rect x="70" y="60" width="12" height="38" rx="6" fill="#5b4bd1" />
      <g transform="rotate(-6 84 78)">
        <rect x="62" y="66" width="36" height="25" rx="3" fill="#ffb86c" />
        <path d="M62 68 l18 12 18 -12" stroke="#f79c43" strokeWidth="2.5" fill="none" />
      </g>
      <rect x="152" y="34" width="4" height="20" rx="2" fill="#ea5455" />
      <path d="M156 34 h16 v10 h-16 Z" fill="#ea5455" />
      <g fill="#7ed491">
        <path d="M52 132 q -2 -14 6 -20 q 6 10 2 20 Z" />
        <path d="M186 132 q -2 -14 6 -20 q 6 10 2 20 Z" />
        <path d="M196 132 q 8 -10 4 -18 q -10 4 -8 18 Z" fill="#5cc479" />
        <path d="M42 132 q -8 -10 -4 -18 q 10 4 8 18 Z" fill="#5cc479" />
      </g>
    </svg>
  );
}

function KnowledgeHeroArt() {
  return (
    <svg className="sp-kb-hero-svg" viewBox="0 0 560 250" fill="none" aria-hidden="true">
      <path d="M0 205 Q 140 150 280 195 Q 420 235 560 190 L 560 250 L 0 250 Z" fill="#e9e5fb" opacity="0.8" />
      <path d="M0 226 Q 170 192 340 216 Q 460 232 560 216 L 560 250 L 0 250 Z" fill="#ddd6f8" opacity="0.75" />
      <g fill="#e6e1fa">
        <ellipse cx="80" cy="44" rx="34" ry="10" /><ellipse cx="104" cy="36" rx="20" ry="7" />
        <ellipse cx="470" cy="32" rx="30" ry="9" /><ellipse cx="492" cy="26" rx="18" ry="6" />
      </g>
      <g fill="#a78bfa">
        <path d="M176 40 l3.5 9 9 3.5 -9 3.5 -3.5 9 -3.5 -9 -9 -3.5 9 -3.5 Z" />
        <path d="M420 58 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" fill="#8a6cf6" />
        <circle cx="238" cy="70" r="3.5" fill="#c3b4f9" />
        <circle cx="500" cy="92" r="3.5" fill="#c3b4f9" />
      </g>
      <g>
        <g stroke="#ffd76a" strokeWidth="4" strokeLinecap="round">
          <path d="M205 46 v-14" /><path d="M173 60 l-10 -10" /><path d="M237 60 l10 -10" />
          <path d="M163 88 h-14" /><path d="M247 88 h14" />
        </g>
        <circle cx="205" cy="88" r="25" fill="#ffd76a" />
        <path d="M197 94 q 8 -11 16 0" stroke="#f3b64a" strokeWidth="3" fill="none" strokeLinecap="round" />
        <rect x="196" y="113" width="18" height="11" rx="3" fill="#c9c0f2" />
        <rect x="199" y="124" width="12" height="6" rx="3" fill="#b9a7f8" />
      </g>
      <g>
        <rect x="330" y="38" width="86" height="62" rx="16" fill="#3f8cf3" />
        <path d="M352 98 l-6 22 26 -22 Z" fill="#3f8cf3" />
        <text x="373" y="83" textAnchor="middle" fontSize="38" fontWeight="800" fill="#ffffff" fontFamily="Inter, sans-serif">?</text>
      </g>
      <g>
        <ellipse cx="280" cy="224" rx="126" ry="12" fill="#d7d0f5" />
        <path d="M160 150 L 278 132 L 278 212 L 160 228 Z" fill="#7c5cf9" />
        <path d="M400 150 L 282 132 L 282 212 L 400 228 Z" fill="#6c5ce7" />
        <path d="M170 148 Q 230 128 278 138 L 278 206 Q 230 196 170 216 Z" fill="#ffffff" />
        <path d="M390 148 Q 330 128 282 138 L 282 206 Q 330 196 390 216 Z" fill="#f4f1ff" />
        <g stroke="#d9d2f6" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M186 160 Q 226 148 262 154" />
          <path d="M186 174 Q 226 162 262 168" />
          <path d="M186 188 Q 226 176 262 182" />
          <path d="M298 154 Q 334 148 374 160" />
          <path d="M298 168 Q 334 162 374 174" />
          <path d="M298 182 Q 334 176 374 188" />
        </g>
        <path d="M272 132 h16 v28 l-8 -9 -8 9 Z" fill="#3f8cf3" />
      </g>
      <g>
        <path d="M88 200 q -4 -26 8 -40 q 10 17 4 40 Z" fill="#7ed491" />
        <path d="M80 202 q -14 -14 -10 -31 q 16 7 16 29 Z" fill="#5cc479" />
        <path d="M104 202 q 14 -14 10 -31 q -16 7 -16 29 Z" fill="#5cc479" />
        <path d="M78 200 h36 l-5 27 h-26 Z" fill="#ffffff" stroke="#e2dcf8" strokeWidth="2" />
      </g>
      <g>
        <rect x="440" y="200" width="86" height="15" rx="4" fill="#5f7cf9" />
        <rect x="448" y="185" width="78" height="15" rx="4" fill="#8a6cf6" />
        <rect x="444" y="170" width="72" height="15" rx="4" fill="#ffb86c" />
        <rect x="452" y="155" width="64" height="15" rx="4" fill="#b3a0fc" />
        <rect x="516" y="204" width="6" height="7" rx="2" fill="#ffffff" opacity="0.85" />
        <rect x="516" y="189" width="6" height="7" rx="2" fill="#ffffff" opacity="0.85" />
        <rect x="506" y="174" width="6" height="7" rx="2" fill="#ffffff" opacity="0.85" />
        <rect x="506" y="159" width="6" height="7" rx="2" fill="#ffffff" opacity="0.85" />
      </g>
    </svg>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================
const SupportPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const initialTab = location.pathname.includes("tickets") ? "tickets" : location.pathname.includes("knowledge-base") ? "kb" : "faq";
  const [activeTab, setActiveTab] = useState<"tickets" | "kb" | "faq">(initialTab);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const articles = supportArticles;
  const faqs = supportFaqs;
  const [selectedArticle, setSelectedArticle] = useState<SupportArticle | null>(null);
  const [downloadingAttachment, setDownloadingAttachment] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [kbCategory, setKbCategory] = useState("all");
  const [ticketViewMode, setTicketViewMode] = useState<"list" | "compact" | "grid" | "kanban">("list");
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [ticketMenuId, setTicketMenuId] = useState<string | null>(null);
  const [insightsOpen, setInsightsOpen] = useState(false);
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

  // Close any open page menus when clicking elsewhere.
  useEffect(() => {
    if (!filterOpen && !viewMenuOpen && !ticketMenuId) return;
    const closeMenus = () => {
      setFilterOpen(false);
      setViewMenuOpen(false);
      setTicketMenuId(null);
    };
    document.addEventListener("click", closeMenus);
    return () => document.removeEventListener("click", closeMenus);
  }, [filterOpen, viewMenuOpen, ticketMenuId]);

  // Stats
  const stats = useMemo(() => ({
    ...getSupportTicketCounts(tickets),
    totalArticles: articles.length,
    totalFaqs: faqs.length,
  }), [tickets, articles, faqs]);

  const ticketAlerts = useMemo(() => {
    const insights: { icon: string; text: string; type: "danger" | "warning" }[] = [];
    const urgentOpen = tickets.filter(t => t.status === "open" && (t.priority === "urgent" || t.priority === "high")).length;
    if (urgentOpen > 0) insights.push({ icon: "fa-solid fa-triangle-exclamation", text: `${urgentOpen} high/urgent ticket${urgentOpen > 1 ? "s" : ""} need immediate attention.`, type: "danger" });
    const waitingLong = tickets.filter(t => t.status === "waiting" && (Date.now() - new Date(t.updatedAt).getTime()) > 86400000).length;
    if (waitingLong > 0) insights.push({ icon: "fa-regular fa-clock", text: `${waitingLong} waiting ticket${waitingLong > 1 ? "s" : ""} last updated more than 24h ago.`, type: "warning" });
    return insights;
  }, [tickets]);

  const urgentAlert = ticketAlerts.find(alert => alert.type === "danger");

  const ticketCategories = useMemo(
    () => Array.from(new Set(tickets.map(ticket => ticket.category).filter(Boolean))),
    [tickets],
  );

  // Filtered tickets
  const filteredTickets = useMemo(() => {
    let result = [...tickets];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t => t.subject.toLowerCase().includes(q) || t.requester.toLowerCase().includes(q) || t.ticketNumber.toLowerCase().includes(q));
    }
    if (statusFilter !== "all") result = result.filter(t => t.status === statusFilter);
    if (priorityFilter) result = result.filter(t => t.priority === priorityFilter);
    if (categoryFilter) result = result.filter(t => t.category === categoryFilter);
    return result;
  }, [tickets, searchQuery, statusFilter, priorityFilter, categoryFilter]);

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
    { id: "tickets" as const, label: "Tickets", icon: "fa-solid fa-headset", count: tickets.filter(t => t.status === "open" || t.status === "in-progress").length },
    { id: "kb" as const, label: "Knowledge Base", icon: "fa-regular fa-book-open", count: stats.totalArticles },
    { id: "faq" as const, label: "FAQ", icon: "fa-regular fa-circle-question", count: stats.totalFaqs },
  ];

  const selectTab = (tab: "tickets" | "kb" | "faq") => {
    setActiveTab(tab);
    setSearchQuery("");
    setStatusFilter("all");
    setPriorityFilter("");
    setCategoryFilter("");
    setFilterOpen(false);
    setViewMenuOpen(false);
    setTicketMenuId(null);
  };

  const faqCategories = supportFaqCategories.map(category => ({ ...category, ...faqTone(category.id) }));
  const helpTopics = articles.slice(0, 4);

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
    else navigate(`${location.pathname.startsWith("/demo/") ? "/demo" : ""}${route}`);
  };

  const viewModeLabel = ticketViewMode === "list" ? "List view"
    : ticketViewMode === "compact" ? "Compact view"
      : ticketViewMode === "grid" ? "Grid view" : "Kanban view";

  const ticketViewOptions: { id: typeof ticketViewMode; label: string }[] = [
    { id: "list", label: "List View" },
    { id: "compact", label: "Compact View" },
    { id: "grid", label: "Grid View" },
    { id: "kanban", label: "Kanban View" },
  ];

  const ticketStatusPills = [
    { value: "all", label: "All" },
    { value: "open", label: "Open" },
    { value: "in-progress", label: "In Progress" },
    { value: "waiting", label: "Waiting" },
    { value: "resolved", label: "Resolved" },
    { value: "closed", label: "Closed" },
  ];

  return (
    <div className="content-area sp-page support-page">
      {/* Shared gradient defs for the support illustrations */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <linearGradient id="sp-gp" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9480f8" /><stop offset="100%" stopColor="#6c5ce7" />
          </linearGradient>
          <linearGradient id="sp-gp-head" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a78bfa" /><stop offset="100%" stopColor="#7c5cf9" />
          </linearGradient>
          <linearGradient id="sp-gb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#82a6fb" /><stop offset="100%" stopColor="#5f7cf9" />
          </linearGradient>
        </defs>
      </svg>

      {/* Page-level placement of the reference top-header actions */}
      <div className="sp-header-actions support-page-actions">
        <button type="button" className="fm-sync-btn" onClick={() => { void loadTickets(); toast({ title: "Refreshed" }); }}>
          <i className={cn("fa-solid fa-rotate", isLoading && "fa-spin")} aria-hidden="true" /> Refresh
        </button>
        <button
          type="button"
          className={cn("sp-live-btn", streamState === "live" && "active")}
          aria-pressed={streamState === "live"}
          onClick={() => void loadTickets()}
        >
          <i className="fa-solid fa-rotate" aria-hidden="true" /> {streamState === "live" ? "Live Sync" : "Reconnecting..."}
        </button>
        <button
          type="button"
          className="sp-newticket-btn"
          onClick={() => { setActiveTab("tickets"); setIsFormOpen(true); }}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" /> New Ticket
        </button>
      </div>

      {/* View switcher */}
      <div className="sp-tabs sp-view-tabs" role="tablist" aria-label="Support sections">
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            id={`support-tab-${tab.id}`}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`support-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const index = tabs.findIndex((item) => item.id === tab.id);
              const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
              selectTab(tabs[next].id);
              document.getElementById(`support-tab-${tabs[next].id}`)?.focus();
            }}
            onClick={() => selectTab(tab.id)}
            className={cn("sp-tab sp-subtab", activeTab === tab.id && "active")}
          >
            <i className={tab.icon} aria-hidden="true" /> {tab.label}
            {tab.id === "tickets" && <span className="sp-tab-badge">{tab.count}</span>}
          </button>
        ))}
      </div>

      {/* ===== TICKETS VIEW ===== */}
      {activeTab === "tickets" && (
        <section className="sp-view" id="support-panel-tickets" role="tabpanel" aria-labelledby="support-tab-tickets">
          <div className="sp-hero-block">
            <section className="sp-hero">
              <div className="sp-hero-content">
                <h1 className="sp-hero-title">Support <span className="sp-accent">Center</span></h1>
                <p className="sp-hero-sub">We're here to help! Get support, find answers, and resolve issues quickly.</p>
                <div className="sp-hero-meta">
                  <span>{stats.open} open tickets</span>
                  <span className="sep" aria-hidden="true">·</span>
                  <span>{stats.totalArticles} articles</span>
                  <span className="sep" aria-hidden="true">·</span>
                  <span>{stats.totalFaqs} FAQs</span>
                </div>
                <button
                  type="button"
                  className="sp-ai-insights"
                  aria-haspopup="dialog"
                  aria-expanded={insightsOpen}
                  onClick={() => setInsightsOpen(open => !open)}
                >
                  <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> AI Insights
                </button>
              </div>
              <div className="sp-hero-art" aria-hidden="true">
                <SupportHeroArt />
              </div>
            </section>

            {insightsOpen && (
              <div className="sp-insights-panel" role="dialog" aria-label="AI insights">
                <div className="sp-insights-head">
                  <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
                  <strong>AI Insights</strong>
                  <button type="button" className="sp-insights-close" aria-label="Close insights" onClick={() => setInsightsOpen(false)}>
                    <i className="fa-solid fa-xmark" aria-hidden="true" />
                  </button>
                </div>
                <ul className="sp-insights-list">
                  {ticketAlerts.length === 0 ? (
                    <li><i className="fa-regular fa-circle-check" aria-hidden="true" />All clear — no urgent tickets need attention right now.</li>
                  ) : ticketAlerts.map((insight, index) => (
                    <li key={index}><i className={insight.icon} aria-hidden="true" />{insight.text}</li>
                  ))}
                </ul>
              </div>
            )}

            {urgentAlert && (
              <div className="sp-alert" role="status">
                <i className={urgentAlert.icon} aria-hidden="true" />
                {urgentAlert.text}
              </div>
            )}
          </div>

          {/* Stats */}
          <section className="sp-stats" aria-label="Support statistics">
            <article className="sp-stat-card">
              <span className="sp-stat-icon purple"><i className="fa-solid fa-headset" aria-hidden="true" /></span>
              <div className="sp-stat-text">
                <span className="sp-stat-title">Open Tickets</span>
                <span className="sp-stat-value">{stats.open}</span>
              </div>
              <span className="sp-stat-side orange"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span>
            </article>
            <article className="sp-stat-card">
              <span className="sp-stat-icon purple"><i className="fa-regular fa-clipboard" aria-hidden="true" /></span>
              <div className="sp-stat-text">
                <span className="sp-stat-title">In Progress</span>
                <span className="sp-stat-value">{stats.inProgress}</span>
              </div>
              <span className="sp-stat-side blue"><i className="fa-regular fa-clock" aria-hidden="true" /></span>
            </article>
            <article className="sp-stat-card">
              <span className="sp-stat-icon green"><i className="fa-solid fa-file-circle-check" aria-hidden="true" /></span>
              <div className="sp-stat-text">
                <span className="sp-stat-title">Resolved</span>
                <span className="sp-stat-value">{stats.resolved}</span>
              </div>
              <span className="sp-stat-side green"><i className="fa-regular fa-circle-check" aria-hidden="true" /></span>
            </article>
            <article className="sp-stat-card">
              <span className="sp-stat-icon purple"><i className="fa-regular fa-hourglass-half" aria-hidden="true" /></span>
              <div className="sp-stat-text">
                <span className="sp-stat-title">Waiting</span>
                <span className="sp-stat-value">{stats.waiting}</span>
              </div>
              <span className="sp-stat-side violet"><i className="fa-solid fa-bolt" aria-hidden="true" /></span>
            </article>
          </section>

          {/* Search + filter */}
          <div className="sp-toolbar">
            <div className="sp-search">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search tickets..."
                aria-label="Search tickets"
              />
            </div>
            <div className="sp-drop-wrap">
              <button
                type="button"
                className="fm-ctrl-btn"
                aria-haspopup="true"
                aria-expanded={filterOpen}
                onClick={(event) => { event.stopPropagation(); setFilterOpen(open => !open); setViewMenuOpen(false); setTicketMenuId(null); }}
              >
                <i className="fa-solid fa-filter" aria-hidden="true" /> Filter
              </button>
              {filterOpen && (
                <div className="fm-menu sp-filter-menu open" role="menu" onClick={event => event.stopPropagation()}>
                  <div className="sp-filter-group">
                    <label htmlFor="sp-f-status">Status</label>
                    <select
                      className="ci-select"
                      id="sp-f-status"
                      value={statusFilter}
                      onChange={event => setStatusFilter(event.target.value)}
                    >
                      <option value="all">Any</option>
                      <option value="open">Open</option>
                      <option value="in-progress">In Progress</option>
                      <option value="waiting">Waiting</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div className="sp-filter-group">
                    <label htmlFor="sp-f-priority">Priority</label>
                    <select
                      className="ci-select"
                      id="sp-f-priority"
                      value={priorityFilter}
                      onChange={event => setPriorityFilter(event.target.value)}
                    >
                      <option value="">Any</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="sp-filter-group">
                    <label htmlFor="sp-f-category">Category</label>
                    <select
                      className="ci-select"
                      id="sp-f-category"
                      value={categoryFilter}
                      onChange={event => setCategoryFilter(event.target.value)}
                    >
                      <option value="">Any</option>
                      {ticketCategories.map(category => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="sp-filter-clear"
                    onClick={() => { setStatusFilter("all"); setPriorityFilter(""); setCategoryFilter(""); setSearchQuery(""); }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Status pills + view selector */}
          <div className="sp-pills-row">
            <div className="sp-pills" role="group" aria-label="Filter tickets by status">
              {ticketStatusPills.map(pill => (
                <button
                  key={pill.value}
                  type="button"
                  className={cn("sp-pill", statusFilter === pill.value && "active")}
                  onClick={() => setStatusFilter(pill.value)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <div className="sp-drop-wrap sp-view-wrap">
              <button
                type="button"
                className="sp-view-btn"
                aria-haspopup="true"
                aria-expanded={viewMenuOpen}
                onClick={(event) => { event.stopPropagation(); setViewMenuOpen(open => !open); setFilterOpen(false); setTicketMenuId(null); }}
              >
                <span>{viewModeLabel}</span> <i className="fa-solid fa-chevron-down" aria-hidden="true" />
              </button>
              {viewMenuOpen && (
                <div className="fm-menu open" role="menu" onClick={event => event.stopPropagation()}>
                  {ticketViewOptions.map(option => (
                    <button
                      key={option.id}
                      type="button"
                      className={cn(ticketViewMode === option.id && "active")}
                      onClick={() => { setTicketViewMode(option.id); setViewMenuOpen(false); if (option.id === "kanban") setStatusFilter("all"); }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {ticketViewMode === "kanban" ? (
            <div className="overflow-x-auto pb-3">
              <div className="grid min-w-[1060px] grid-cols-5 gap-3">
                {(["open", "in-progress", "waiting", "resolved", "closed"] as Ticket["status"][]).map((status) => {
                  const meta = STATUS_META[status];
                  const columnTickets = filteredTickets.filter((ticket) => ticket.status === status);
                  const isDropTarget = dropTarget === status;

                  return (
                    <div
                      key={status}
                      className={cn(
                        "min-h-[420px] rounded-md border p-3 transition-colors",
                        isDropTarget ? "border-[#6c5ce7] bg-[#6c5ce7]/5" : "border-[rgba(15,23,42,0.08)] bg-[#F1F5F9]/70"
                      )}
                      onDragOver={(event) => { event.preventDefault(); setDropTarget(status); }}
                      onDragLeave={() => setDropTarget((current) => current === status ? null : current)}
                      onDrop={(event) => handleTicketDrop(event, status)}
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6c5ce7]/10 text-[#6c5ce7]"><i className={meta.icon} aria-hidden="true" /></span>
                          <span className="text-sm font-semibold text-[#0F172A]">{meta.label}</span>
                        </div>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#64748B]">{columnTickets.length}</span>
                      </div>
                      <div className="space-y-2">
                        {columnTickets.map((ticket) => {
                          const priority = PRIORITY_META[ticket.priority];
                          return (
                            <article
                              key={ticket.id}
                              draggable
                              onDragStart={() => setDraggedTicket(ticket)}
                              onDragEnd={() => { setDraggedTicket(null); setDropTarget(null); }}
                              onClick={() => { void openTicketDetail(ticket); }}
                              className="cursor-grab rounded-md border border-[rgba(15,23,42,0.08)] bg-white p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
                            >
                              <div className="mb-2 flex items-start justify-between gap-2">
                                <span className="font-mono text-[10px] text-[#94A3B8]">{ticket.ticketNumber}</span>
                                <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold capitalize text-[#475569]">{ticket.priority}</span>
                              </div>
                              <h3 className="text-sm font-semibold leading-5 text-[#0F172A]">{ticket.subject}</h3>
                              <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{ticket.description}</p>
                              <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                                <span className="truncate">{ticket.requester}</span>
                                <span className="shrink-0">{timeAgo(ticket.updatedAt)}</span>
                              </div>
                              {canUpdateTickets && (
                                <button
                                  type="button"
                                  className="mt-3 inline-flex w-full items-center justify-center rounded border border-[#E2E8F0] py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (canReopenTicket(ticket)) requestTicketMove(ticket, "open");
                                    else if (ticket.status !== "closed") requestTicketMove(ticket, "closed");
                                  }}
                                >
                                  {canReopenTicket(ticket) ? "Reopen ticket" : ticket.status !== "closed" ? "Close ticket" : meta.label}
                                </button>
                              )}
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
          ) : (
            <div className={cn("sp-ticket-list", ticketViewMode === "grid" && "view-grid", ticketViewMode === "compact" && "view-compact")} id="sp-ticket-list">
              {filteredTickets.map(ticket => {
                const status = STATUS_META[ticket.status];
                const priority = PRIORITY_META[ticket.priority];
                return (
                  <article
                    key={ticket.id}
                    className={cn("sp-ticket-card", ticketMenuId === ticket.id && "sp-menu-open")}
                    data-id={ticket.ticketNumber}
                    data-status={ticket.status}
                    data-priority={ticket.priority}
                    data-category={ticket.category}
                    data-assignee={ticket.assignee || ticket.requester}
                    data-created={timeAgo(ticket.createdAt)}
                    data-comments={ticket.messagesCount}
                    tabIndex={0}
                    role="button"
                    onClick={() => { void openTicketDetail(ticket); }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void openTicketDetail(ticket);
                      }
                    }}
                  >
                    <div className={cn("sp-ticket-icon", ticket.priority)}>
                      <i className={priority.icon} aria-hidden="true" />
                    </div>
                    <div className="sp-ticket-body">
                      <div className="sp-ticket-top">
                        <span className="sp-ticket-id">{ticket.ticketNumber}</span>
                        <span className={cn("sp-badge", status.badge)}>{status.label}</span>
                        <span className={cn("sp-badge", priority.badge)}>{priority.label}</span>
                      </div>
                      <h3 className="sp-ticket-title">{ticket.subject}</h3>
                      <p className="sp-ticket-desc">{ticket.description}</p>
                      <div className="sp-ticket-meta">
                        <span><i className="fa-regular fa-user" aria-hidden="true" /><span className="sp-assignee">{ticket.requester}</span></span>
                        <span><i className="fa-regular fa-clock" aria-hidden="true" /><span className="sp-created">{timeAgo(ticket.updatedAt)}</span></span>
                        {ticket.messagesCount > 0 && (
                          <span><i className="fa-regular fa-comment" aria-hidden="true" /><span className="sp-comments">{ticket.messagesCount}</span></span>
                        )}
                        {ticket.assignee && (
                          <span><i className="fa-solid fa-user-check" aria-hidden="true" />{ticket.assignee}</span>
                        )}
                      </div>
                    </div>
                    <div className="sp-ticket-art" aria-hidden="true">
                      <TicketArt />
                    </div>
                    <div className="sp-drop-wrap sp-more-wrap" onClick={event => event.stopPropagation()}>
                      <button
                        type="button"
                        className="sp-ticket-more"
                        aria-label="Ticket actions"
                        aria-haspopup="true"
                        aria-expanded={ticketMenuId === ticket.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          setTicketMenuId(current => current === ticket.id ? null : ticket.id);
                          setFilterOpen(false);
                          setViewMenuOpen(false);
                        }}
                      >
                        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
                      </button>
                      {ticketMenuId === ticket.id && (
                        <div className="fm-menu sp-ticket-menu open" role="menu" onClick={event => event.stopPropagation()}>
                          <button type="button" data-action="view" onClick={() => { setTicketMenuId(null); void openTicketDetail(ticket); }}>View Ticket</button>
                          {canReopenTicket(ticket) && (
                            <button type="button" data-action="status" onClick={() => { setTicketMenuId(null); beginStatusAction(ticket, "reopen"); }}>Reopen Ticket</button>
                          )}
                          {canUpdateTickets && ticket.status !== "closed" && (
                            <button type="button" data-action="status" onClick={() => { setTicketMenuId(null); beginStatusAction(ticket, "close"); }}>Close Ticket</button>
                          )}
                          {canDeleteTickets && (
                            <button type="button" data-action="delete" className="sp-danger" onClick={() => { setTicketMenuId(null); setDeleteId(ticket.id); }}>Delete</button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {filteredTickets.length === 0 && (
            <div className="sp-empty">
              <i className="fa-regular fa-face-frown" aria-hidden="true" />
              <p>No tickets match your filters</p>
            </div>
          )}
        </section>
      )}

      {/* ===== KNOWLEDGE BASE VIEW ===== */}
      {activeTab === "kb" && (
        <section className="sp-view" id="support-panel-kb" role="tabpanel" aria-labelledby="support-tab-kb">
          <section className="sp-kb-hero" aria-label="Knowledge Base">
            <div className="sp-kb-hero-content">
              <h1 className="sp-hero-title">Knowledge <span className="sp-accent">Base</span></h1>
              <p className="sp-hero-sub">Find answers, learn features and get the most out of ZODO CRM.</p>
              <div className="sp-kb-search">
                <input
                  type="text"
                  id="sp-kb-search"
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search articles..."
                  aria-label="Search articles"
                />
                <button
                  type="button"
                  className="sp-kb-search-btn"
                  aria-label="Search articles"
                  onClick={() => document.getElementById("sp-kb-search")?.focus()}
                >
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </button>
              </div>
              <div className="sp-kb-chips" role="group" aria-label="Article topics">
                <button
                  type="button"
                  className={cn("sp-kb-chip", kbCategory === "all" && "active")}
                  onClick={() => setKbCategory("all")}
                >
                  All Topics
                </button>
                {articleCategories.map(category => (
                  <button
                    key={category}
                    type="button"
                    className={cn("sp-kb-chip", kbCategory === category && "active")}
                    onClick={() => setKbCategory(current => current === category ? "all" : category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>
            <div className="sp-kb-hero-art" aria-hidden="true">
              <KnowledgeHeroArt />
            </div>
          </section>

          <div className="sp-kb-articles" id="sp-kb-articles">
            {filteredArticles.map((article, index) => (
              <article className="sp-article" key={article.id}>
                <div className="sp-article-head">
                  <span className={cn("sp-article-icon", ARTICLE_TONES[index % ARTICLE_TONES.length])}>
                    <i className={ARTICLE_ICONS[index % ARTICLE_ICONS.length]} aria-hidden="true" />
                  </span>
                  <span className="sp-article-cat">{article.category}</span>
                  <button
                    type="button"
                    className="sp-article-open"
                    aria-label={`Open ${article.title}`}
                    onClick={() => setSelectedArticle(article)}
                  >
                    <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </button>
                </div>
                <h3 className="sp-article-title">{article.title}</h3>
                <p className="sp-article-desc">{article.content}</p>
                {article.tags.length > 0 && (
                  <div className="sp-article-tags">
                    {article.tags.map(tag => <span key={tag}>#{tag}</span>)}
                  </div>
                )}
              </article>
            ))}
          </div>

          {filteredArticles.length === 0 && (
            <div className="sp-empty">
              <i className="fa-regular fa-face-frown" aria-hidden="true" />
              <p>No articles match your search</p>
            </div>
          )}
        </section>
      )}

      {/* ===== FAQ VIEW ===== */}
      {activeTab === "faq" && (
        <section className="sp-view" id="support-panel-faq" role="tabpanel" aria-labelledby="support-tab-faq">
          <section className="sp-faq-hero">
            <div className="sp-faq-hero-art left" aria-hidden="true">
              <SupportFaqArt side="left" />
            </div>
            <div className="sp-faq-hero-content">
              <h1 className="sp-faq-title">Frequently Asked Questi<span className="sp-accent">ons</span></h1>
              <p className="sp-faq-sub">Find quick answers to common questions about ZODO CRM.</p>
              <div className="sp-faq-search">
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                <input
                  type="text"
                  id="sp-faq-search"
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search FAQs, articles, and guides..."
                  aria-label="Search FAQs, articles, and guides"
                />
                <button
                  type="button"
                  className="sp-faq-search-btn"
                  aria-label="Search"
                  onClick={() => document.getElementById("sp-faq-search")?.focus()}
                >
                  <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="sp-faq-hero-art right" aria-hidden="true">
              <SupportFaqArt side="right" />
              <div className="sp-faq-help-col">
                <div className="sp-faq-help-bubble">Need Help?</div>
                <div className="sp-faq-help-text">We're here<br />for you!</div>
              </div>
            </div>
          </section>

          <div className="sp-faq-stats" aria-label="FAQ topics overview">
            {faqCategories.map(category => (
              <button
                type="button"
                className="sp-faq-stat"
                key={category.id}
                onClick={() => setFaqCategory(category.id)}
              >
                <span className={cn("sp-faq-stat-ico", category.tone)}><i className={category.icon} aria-hidden="true" /></span>
                <span className="sp-faq-stat-text"><span>{category.label}</span><strong>{category.count}</strong></span>
              </button>
            ))}
          </div>

          <div className="sp-faq-cols">
            <div className="sp-faq-left">
              <div className="sp-card">
                <div className="sp-card-head">
                  <span className="sp-card-ico flame"><i className="fa-solid fa-fire" aria-hidden="true" /></span>
                  <strong>Popular Topics</strong>
                  <button type="button" className="sp-link-btn" onClick={() => selectTab("kb")}>
                    View All <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </button>
                </div>
                <div className="sp-popular-list">
                  {helpTopics.map((topic, index) => (
                    <button
                      type="button"
                      className={cn("sp-popular-item", index === 0 && "active")}
                      key={topic.id}
                      onClick={() => setSelectedArticle(topic)}
                    >
                      <span className={cn("sp-pop-ico", ["purple", "green", "blue", "orange"][index % 4])}>
                        <i className={ARTICLE_ICONS[index % ARTICLE_ICONS.length]} aria-hidden="true" />
                      </span>
                      <span className="sp-pop-text"><strong>{topic.title}</strong><small>{topic.category}</small></span>
                      <span className="sp-pop-arrow"><i className="fa-solid fa-chevron-right" aria-hidden="true" /></span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="sp-help-card">
                <span className="sp-help-ico"><i className="fa-solid fa-headset" aria-hidden="true" /></span>
                <strong>Still need help?</strong>
                <p>Our support team is ready to assist you.</p>
                <button
                  type="button"
                  className="sp-contact-btn"
                  onClick={() => navigate(`${location.pathname}?contact=message`)}
                >
                  Contact Support <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="sp-faq-mid">
              <div className="sp-faq-chips" role="group" aria-label="FAQ categories">
                {faqCategories.map(category => (
                  <button
                    type="button"
                    key={category.id}
                    className={cn("sp-faq-chip", category.chip, faqCategory === category.id && "active")}
                    onClick={() => setFaqCategory(category.id)}
                  >
                    <i className={category.icon} aria-hidden="true" /> {category.label}
                  </button>
                ))}
              </div>
              <div className="sp-card sp-faq-card">
                <div className="sp-faq-card-head">
                  <span className="sp-card-ico layers"><i className="fa-solid fa-layer-group" aria-hidden="true" /></span>
                  <div>
                    <strong>Frequently Asked Questions</strong>
                    <small>Quick answers to help you get the most out of ZODO CRM.</small>
                  </div>
                  <i className="fa-solid fa-chevron-down sp-faq-card-chev" aria-hidden="true" />
                </div>
                <div className="sp-faq-list" id="sp-faq-list">
                  {filteredFaqs.length === 0 && <p className="p-3 text-sm text-[#77779a]">No FAQs match your search.</p>}
                  {filteredFaqs.map(faq => {
                    const isOpen = expandedFaq === faq.id;
                    return (
                      <div key={faq.id} className={cn("sp-faq-item", isOpen && "open")} data-cat={faq.category.toLowerCase()}>
                        <button
                          type="button"
                          className="sp-faq-q"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedFaq(isOpen ? null : faq.id)}
                        >
                          <span className="sp-faq-ico"><i className={FAQ_ITEM_ICONS[faq.category] || FAQ_ITEM_ICONS.General} aria-hidden="true" /></span>
                          <span className="sp-faq-qtext">
                            <strong>{faq.question}</strong>
                            <small>{faq.answer}</small>
                          </span>
                          <i className="fa-solid fa-chevron-down" aria-hidden="true" />
                        </button>
                        <div className="sp-faq-a"><p>{faq.answer}</p></div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="sp-faq-right">
              <div className="sp-card">
                <div className="sp-card-head"><strong>Quick Help</strong></div>
                <div className="sp-qh-list">
                  <button type="button" className="sp-qh-item" onClick={() => navigate(`${location.pathname}?contact=message`)}>
                    <span className="sp-qh-ico purple"><i className="fa-solid fa-comments" aria-hidden="true" /></span>
                    <span className="sp-qh-text"><strong>Message Support</strong><small>Start a support conversation</small></span>
                    <span className="sp-online-pill"><i className="fa-solid fa-circle" aria-hidden="true" /> Online</span>
                  </button>
                  <button type="button" className="sp-qh-item" onClick={() => { window.location.href = "mailto:support@zodo.ca"; }}>
                    <span className="sp-qh-ico blue"><i className="fa-regular fa-envelope" aria-hidden="true" /></span>
                    <span className="sp-qh-text"><strong>Email Support</strong><small>support@zodo.ca</small></span>
                  </button>
                </div>
              </div>
              <div className="sp-card">
                <div className="sp-card-head">
                  <strong>Top Articles</strong>
                  <button type="button" className="sp-link-btn" onClick={() => selectTab("kb")}>
                    View All <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </button>
                </div>
                <div className="sp-ta-list">
                  {helpTopics.map((topic, index) => (
                    <button type="button" className="sp-ta-item" key={topic.id} onClick={() => setSelectedArticle(topic)}>
                      <span className={cn("sp-ta-ico", ["purple", "green", "blue", "orange"][index % 4])}>
                        <i className={ARTICLE_ICONS[index % ARTICLE_ICONS.length]} aria-hidden="true" />
                      </span>
                      <span className="sp-qh-text"><strong>{topic.title}</strong><small>{topic.category}</small></span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <section className="sp-faq-banner">
            <span className="sp-banner-ico" aria-hidden="true"><i className="fa-solid fa-trophy" /></span>
            <div className="sp-banner-text">
              <strong>ZODO CRM – Smarter Work. Better Results.</strong>
              <span>Your success is our priority.</span>
            </div>
            <button type="button" className="sp-banner-btn" onClick={() => selectTab("kb")}>
              Explore Knowledge Base <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </button>
          </section>
        </section>
      )}

      {/* ===== ARTICLE MODAL ===== */}
      {selectedArticle && (
        <div className="ci-modal open" role="dialog" aria-modal="true" aria-labelledby="sp-article-title">
          <div className="ci-modal-backdrop" onClick={() => setSelectedArticle(null)} />
          <div className="ci-modal-card">
            <div className="ci-modal-head">
              <div>
                <h2 id="sp-article-title">{selectedArticle.title}</h2>
                <p>{selectedArticle.category}</p>
              </div>
              <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => setSelectedArticle(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="ci-modal-body">
              <p className="sp-view-desc">{selectedArticle.content}</p>
              {selectedArticle.tags.length > 0 && (
                <div className="sp-article-tags">
                  {selectedArticle.tags.map(tag => <span key={tag}>#{tag}</span>)}
                </div>
              )}
            </div>
            <div className="ci-modal-foot">
              <button type="button" className="ci-ghost-btn" onClick={() => setSelectedArticle(null)}>Close</button>
              <button type="button" className="ci-primary-btn" onClick={openArticlePage}>
                Open Page <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== NEW TICKET MODAL ===== */}
      {isFormOpen && (
        <div className="ci-modal open" role="dialog" aria-modal="true" aria-labelledby="sp-tm-title">
          <div className="ci-modal-backdrop" onClick={() => { if (!isSubmitting) { setIsFormOpen(false); setSelectedFiles([]); } }} />
          <div className="ci-modal-card">
            <div className="ci-modal-head">
              <div>
                <h2 id="sp-tm-title">New Ticket</h2>
                <p>Describe your issue and our team will follow up</p>
              </div>
              <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => { if (!isSubmitting) { setIsFormOpen(false); setSelectedFiles([]); } }}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="ci-modal-body">
              <div className="ci-field">
                <label htmlFor="sp-nt-subject">Subject <span className="ci-req">*</span></label>
                <div className="ci-control">
                  <i className="fa-regular fa-pen-to-square ci-lead" aria-hidden="true" />
                  <input
                    className={cn("ci-input", formData.subject.length > 0 && trimmedSubject.length < 3 && "ci-invalid")}
                    id="sp-nt-subject"
                    type="text"
                    placeholder="e.g. Cannot sync my calendar"
                    autoComplete="off"
                    value={formData.subject}
                    onChange={event => setFormData(p => ({ ...p, subject: event.target.value }))}
                  />
                </div>
                {formData.subject.length > 0 && trimmedSubject.length < 3 && (
                  <p className="text-xs text-red-600">Subject must be at least 3 characters.</p>
                )}
              </div>
              <div className="ci-two-col">
                <div className="ci-field">
                  <label htmlFor="sp-nt-category">Category <span className="ci-req">*</span></label>
                  <div className="ci-control">
                    <select
                      className="ci-select"
                      id="sp-nt-category"
                      value={formData.category}
                      onChange={event => setFormData(p => ({ ...p, category: event.target.value }))}
                    >
                      <option value="Technical">Technical</option>
                      <option value="Billing">Billing</option>
                      <option value="Feature Request">Feature Request</option>
                      <option value="Integration">Integration</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                <div className="ci-field">
                  <label htmlFor="sp-nt-priority">Priority <span className="ci-req">*</span></label>
                  <div className="ci-control">
                    <select
                      className="ci-select"
                      id="sp-nt-priority"
                      value={formData.priority}
                      onChange={event => setFormData(p => ({ ...p, priority: event.target.value as Ticket["priority"] }))}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="ci-field">
                <label htmlFor="sp-nt-desc">Description <span className="ci-req">*</span></label>
                <div className="ci-control">
                  <textarea
                    className={cn("ci-input ci-textarea", formData.description.length > 0 && trimmedDescription.length < 10 && "ci-invalid")}
                    id="sp-nt-desc"
                    placeholder="Add as much detail as possible..."
                    value={formData.description}
                    onChange={event => setFormData(p => ({ ...p, description: event.target.value }))}
                  />
                </div>
                {formData.description.length > 0 && trimmedDescription.length < 10 && (
                  <p className="text-xs text-red-600">Description must be at least 10 characters.</p>
                )}
              </div>
              <div className="ci-field">
                <label htmlFor="sp-nt-page-url">Page URL <span className="ci-req">*</span></label>
                <div className="ci-control">
                  <input
                    className={cn("ci-input", formData.pageUrl.length > 0 && !isValidTicketPageUrl(formData.pageUrl) && "ci-invalid")}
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
                </div>
                {formData.pageUrl && !isValidTicketPageUrl(formData.pageUrl) && (
                  <p className="text-xs text-red-600">Enter a valid http:// or https:// page URL.</p>
                )}
              </div>
              <div className="ci-field">
                <TicketAttachments files={selectedFiles} onChange={setSelectedFiles} disabled={isSubmitting} />
              </div>
              <div className="ci-field">
                <label>Submitting as</label>
                <p className="text-sm font-semibold text-[#1e2943]">{currentRequester.name}</p>
                <p className="text-xs text-[#8a8aa8]">{currentRequester.email || "Authenticated workspace user"}</p>
              </div>
            </div>
            <div className="ci-modal-foot">
              <button type="button" className="ci-ghost-btn" disabled={isSubmitting} onClick={() => { setIsFormOpen(false); setSelectedFiles([]); }}>
                Cancel
              </button>
              <button
                type="button"
                className="ci-primary-btn"
                id="sp-nt-submit"
                disabled={!canSubmitTicket || isSubmitting}
                onClick={() => void handleCreateTicket()}
              >
                {isSubmitting
                  ? <><i className="fa-solid fa-rotate fa-spin" /> Creating...</>
                  : <><i className="fa-solid fa-paper-plane" /> Submit Ticket</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== TICKET DETAIL MODAL ===== */}
      {isDetailOpen && (
        <div className="ci-modal open" role="dialog" aria-modal="true" aria-labelledby="sp-vm-title">
          <div className="ci-modal-backdrop" onClick={() => { setIsDetailOpen(false); setReplyText(""); setIsDetailLoading(false); }} />
          <div className="ci-modal-card">
            {currentTicket ? (
              <>
                <div className="ci-modal-head">
                  <div>
                    <h2 id="sp-vm-title">{currentTicket.subject}</h2>
                    <p>{currentTicket.ticketNumber} · {formatDate(currentTicket.createdAt)}</p>
                  </div>
                  <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => { setIsDetailOpen(false); setReplyText(""); setIsDetailLoading(false); }}>
                    <i className="fa-solid fa-xmark" />
                  </button>
                </div>
                <div className="ci-modal-body">
                  <div className="sp-view-badges">
                    <span className={cn("sp-badge", STATUS_META[currentTicket.status].badge)}>{STATUS_META[currentTicket.status].label}</span>
                    <span className={cn("sp-badge", PRIORITY_META[currentTicket.priority].badge)}>{PRIORITY_META[currentTicket.priority].label}</span>
                    {isDetailLoading && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#6c5ce7] border border-[#6c5ce7]/10">
                        <i className="fa-solid fa-rotate fa-spin" /> Refreshing
                      </span>
                    )}
                  </div>
                  <p className="sp-view-desc">{currentTicket.description}</p>
                  <div className="sp-view-grid">
                    <div><span>Category</span><strong>{currentTicket.category}</strong></div>
                    <div><span>Assigned to</span><strong>{currentTicket.assignee || "Unassigned"}</strong></div>
                    <div><span>Created</span><strong>{formatDate(currentTicket.createdAt)}</strong></div>
                    <div><span>Comments</span><strong>{currentTicket.messagesCount}</strong></div>
                  </div>
                  <div className="sp-view-grid">
                    <div><span>Requester</span><strong>{currentTicket.requester}</strong></div>
                    <div><span>Email</span><strong className="break-all">{currentTicket.requesterEmail}</strong></div>
                  </div>

                  {currentTicket.pageUrl && isValidTicketPageUrl(currentTicket.pageUrl) && (
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A]">Page URL</p>
                      <a href={currentTicket.pageUrl} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-cyan-700 underline">{currentTicket.pageUrl}</a>
                    </div>
                  )}

                  {currentTicket.attachments.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-[#0F172A]">Attachments ({currentTicket.attachments.length})</p>
                      <div className="grid gap-2">
                        {currentTicket.attachments.map((attachment) => (
                          <button
                            type="button"
                            key={`${attachment.url}-${attachment.name}`}
                            onClick={() => void handleAttachmentDownload(attachment)}
                            disabled={downloadingAttachment !== null}
                            aria-label={`Download ${attachment.name}`}
                            className="text-left flex items-center gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-[#F8FAFC] p-3 hover:border-[#6c5ce7]/30 hover:bg-white transition-colors disabled:opacity-50"
                          >
                            <div className="w-9 h-9 rounded-md bg-[#6c5ce7]/10 flex items-center justify-center shrink-0">
                              <i className="fa-solid fa-paperclip text-[#6c5ce7]" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#0F172A] truncate">{attachment.name}</p>
                              <p className="text-xs text-[#94A3B8]">{attachment.size || attachment.type || "Attachment"}</p>
                            </div>
                            <i className="fa-solid fa-download text-[#94A3B8]" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#0F172A]">Status</p>
                    {canReopenTicket(currentTicket) ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[#94A3B8]">This ticket is {currentTicket.status === "resolved" ? "resolved" : "closed"}. Reopen it with a comment if you still need help.</span>
                        <button type="button" className="ci-primary-btn" onClick={() => beginStatusAction(currentTicket, "reopen")}>
                          <i className="fa-solid fa-rotate" aria-hidden="true" /> Reopen Ticket
                        </button>
                      </div>
                    ) : canUpdateTickets ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[#64748B]">Close this ticket when you no longer need help. You can reopen it later with a comment.</span>
                        <button type="button" className="ci-ghost-btn" onClick={() => { setStatusComment(""); setStatusAction("close"); }}>
                          <i className="fa-regular fa-circle-check" aria-hidden="true" /> Close Ticket
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
                        You do not have permission to change this ticket.
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-[#0F172A]">Conversation ({currentTicket.messages.length})</p>
                    {currentTicket.messages.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] text-center py-4">No messages yet</p>
                    ) : currentTicket.messages.map(msg => (
                      <div key={msg.id} className={cn("p-3 rounded-md", msg.isStaff ? "bg-[#6c5ce7]/5 border border-[#6c5ce7]/10" : "bg-[#F8FAFC]")}>
                        <div className="flex items-center justify-between mb-1 gap-3">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            {msg.sender}
                            {msg.isStaff && <span className="ml-2 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-semibold text-[#475569]">Staff</span>}
                          </span>
                          <span className="text-xs text-[#94A3B8] whitespace-nowrap">{timeAgo(msg.timestamp)}</span>
                        </div>
                        <p className="text-sm text-[#475569] whitespace-pre-wrap">{msg.message}</p>
                      </div>
                    ))}
                  </div>

                  {currentTicket.activity.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-sm font-semibold text-[#0F172A]">Ticket Activity</p>
                      <div className="space-y-2">
                        {currentTicket.activity.map((entry) => (
                          <div key={entry.id} className="flex items-start gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-white p-3">
                            <div className="mt-0.5 w-8 h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center shrink-0">
                              {entry.type === "created"
                                ? <i className="fa-solid fa-plus text-[#6c5ce7]" aria-hidden="true" />
                                : entry.type === "internal_note"
                                  ? <i className="fa-regular fa-lightbulb text-[#D97706]" aria-hidden="true" />
                                  : <i className="fa-regular fa-comment text-[#6c5ce7]" aria-hidden="true" />}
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
                  )}

                  {(canUpdateTickets || canDeleteTickets) && (
                    <div className="space-y-2">
                      {canUpdateTickets && (
                        <textarea
                          value={replyText}
                          onChange={event => setReplyText(event.target.value)}
                          placeholder="Type your reply..."
                          className="ci-input min-h-20"
                        />
                      )}
                      <div className="flex justify-between gap-3">
                        {canDeleteTickets ? (
                          <button type="button" className="ci-ghost-btn" onClick={() => { setDeleteId(currentTicket.id); setIsDetailOpen(false); }}>
                            <i className="fa-regular fa-trash-can" aria-hidden="true" /> Delete
                          </button>
                        ) : <div />}
                        {canUpdateTickets && (
                          <button type="button" className="ci-primary-btn" disabled={!replyText.trim()} onClick={() => void handleReply()}>
                            <i className="fa-solid fa-paper-plane" aria-hidden="true" /> Send Reply
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <div className="ci-modal-foot">
                  <button type="button" className="ci-ghost-btn" onClick={() => { setIsDetailOpen(false); setReplyText(""); setIsDetailLoading(false); }}>
                    Close
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="ci-modal-head">
                  <div>
                    <h2 id="sp-vm-title">Ticket details unavailable</h2>
                    <p>Pick a ticket again to load its full conversation.</p>
                  </div>
                  <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => setIsDetailOpen(false)}>
                    <i className="fa-solid fa-xmark" />
                  </button>
                </div>
                <div className="ci-modal-foot">
                  <button type="button" className="ci-ghost-btn" onClick={() => setIsDetailOpen(false)}>Close</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===== STATUS ACTION MODAL ===== */}
      {statusAction && (
        <div className="ci-modal open" role="dialog" aria-modal="true" aria-labelledby="sp-status-title">
          <div className="ci-modal-backdrop" onClick={() => { if (!isStatusSubmitting) { setStatusAction(null); setStatusComment(""); setStatusFiles([]); setStatusPageUrl(""); } }} />
          <div className="ci-modal-card">
            <div className="ci-modal-head">
              <div>
                <h2 id="sp-status-title">{statusAction === "close" ? "Close this ticket?" : "Reopen this ticket?"}</h2>
                <p>{statusAction === "close"
                  ? "Support will be notified that this issue no longer needs attention."
                  : "Tell support what is still not working so they can continue from this ticket's history."}</p>
              </div>
              <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => { if (!isStatusSubmitting) { setStatusAction(null); setStatusComment(""); setStatusFiles([]); setStatusPageUrl(""); } }}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="ci-modal-body">
              <div className="ci-field">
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
                  className="ci-input min-h-24"
                />
              </div>
              {statusAction === "reopen" && (
                <>
                  <div className="ci-field">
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
                      className={cn("ci-input", statusPageUrl && !isValidTicketPageUrl(statusPageUrl) && "ci-invalid")}
                      aria-invalid={Boolean(statusPageUrl && !isValidTicketPageUrl(statusPageUrl))}
                    />
                    {statusPageUrl && !isValidTicketPageUrl(statusPageUrl) && (
                      <p className="text-xs text-red-600">Enter a valid http:// or https:// page URL.</p>
                    )}
                  </div>
                  <TicketAttachments files={statusFiles} onChange={setStatusFiles} disabled={isStatusSubmitting} />
                </>
              )}
            </div>
            <div className="ci-modal-foot">
              <button type="button" className="ci-ghost-btn" disabled={isStatusSubmitting} onClick={() => { setStatusAction(null); setStatusComment(""); setStatusFiles([]); setStatusPageUrl(""); }}>
                Cancel
              </button>
              <button
                type="button"
                className="ci-primary-btn"
                onClick={() => void submitStatusAction()}
                disabled={isStatusSubmitting || (statusAction === "reopen" && (!statusComment.trim() || !isValidTicketPageUrl(statusPageUrl)))}
              >
                {isStatusSubmitting ? "Saving..." : statusAction === "close" ? "Close Ticket" : "Reopen Ticket"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== DELETE CONFIRM MODAL ===== */}
      {deleteId && (
        <div className="ci-modal open" role="dialog" aria-modal="true" aria-labelledby="sp-cm-title">
          <div className="ci-modal-backdrop" onClick={() => setDeleteId(null)} />
          <div className="ci-modal-card">
            <div className="ci-modal-head">
              <div>
                <h2 id="sp-cm-title">Delete Ticket</h2>
                <p>This action cannot be undone.</p>
              </div>
              <button type="button" className="ci-modal-close" aria-label="Close dialog" onClick={() => setDeleteId(null)}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <div className="ci-modal-foot">
              <button type="button" className="ci-ghost-btn" onClick={() => setDeleteId(null)}>Cancel</button>
              <button type="button" className="ci-primary-btn sp-delete-btn" onClick={() => void handleDelete()}>
                <i className="fa-regular fa-trash-can" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupportPage;
