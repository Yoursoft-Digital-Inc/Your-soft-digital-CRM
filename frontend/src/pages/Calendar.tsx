// src/pages/Calendar.tsx
//
// Job Calendar. Laid out as the Planora template's Calendar page
// (theme-src Calendar.jsx: month / week / agenda card, a side column with the
// selected day, week and category cards, and an analytics row), fed by the
// roofing CRM calendar API. Roofing touches: inspection, install / production,
// client visit and estimate appointment types in template tones, and the event
// drawer shows the job / client and the property. CRM extras the template has
// no part for (day view, search and priority filters, schedule alerts, focus
// time, the full event form with templates, rich text and a conflict timeline)
// use the same template classes.

import { useCanPerformAction, useHasPermission } from "@/hooks/usePermissionAccess";
import { getStoredEmployee } from "@/features/auth/lib/auth-storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import "./calendar-planora.css";
import { calendarInputDate, calendarRangeError } from "@/features/calendar/calendar-form";
import { useToast } from "@/components/ui/use-toast";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import { captureEditorRange, restoreEditorRange } from "@/components/forms/ZfPrompt";
import { getCalendarEvents, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent } from "@/features/calendar";
import { getEmployees } from "@/features/users";
import { isDemoPath } from "@/features/demo/DemoContext";
import { resolveCrmPage } from "@/config/crm-pages";
import Icon from "@/components/planora/tpl/Icon";
import {
  Avatar,
  AvatarStack,
  Card,
  CardHead,
  Chip,
  CountUp,
  Delta,
  Drawer,
  Empty,
  Field,
  Menu,
  MenuItem,
  Modal,
  PageHead,
  Popover,
  Ring,
  Segmented,
  Select,
  Toggle,
} from "@/components/planora/tpl/ui";
import { Bars, Donut } from "@/components/planora/tpl/Charts";
import {
  DAYS,
  DAYS_LONG,
  MONTHS,
  MONTHS_LONG,
  addDays,
  ampm,
  ampmShort,
  cx,
  fromIsoDay,
  hhmm,
  isoDay,
  sameDay,
  startOfDay,
  startOfWeek,
} from "@/components/planora/tpl/format";
import { useNow } from "@/components/planora/tpl/hooks";
import { hueFrom, vars } from "@/components/planora/utils";
import { TplKpis, type TplTile } from "./field/TplPage";

// ============================================
// TYPES
// ============================================

interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  start: Date;
  end: Date;
  allDay: boolean;
  type: "meeting" | "task" | "reminder" | "event" | "holiday" | "personal";
  category: string;
  color: string;
  location?: string;
  meetingLink?: string;
  attendees?: Attendee[];
  reminders?: Reminder[];
  recurrence?: RecurrenceRule;
  status: "scheduled" | "completed" | "cancelled";
  priority: "low" | "medium" | "high";
  createdBy: string;
  /** Employee id of the creator; null for automation-created events. */
  createdById?: string | null;
  isPrivate: boolean;
  attachments?: string[];
  notes?: string;
  leadId?: string;
  clientId?: string;
  /** Job / client the appointment is for (from the linked client or lead). */
  clientName?: string;
  /** Property address: the event location, else the client's address. */
  property?: string;
}

interface Attendee {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  status: "pending" | "accepted" | "declined" | "tentative";
}

interface Reminder {
  id: string;
  type: "notification" | "email";
  time: number; // minutes before event
}

interface RecurrenceRule {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  endDate?: Date;
  daysOfWeek?: number[];
}

interface EventCategory {
  id: string;
  name: string;
  /** Saved with new events (the API stores a colour per event). */
  color: string;
  /** How the category shows on the page: a template token. */
  tone: string;
  icon: string;
  /** Field-work appointment types lead the lists. */
  field?: boolean;
}

// ============================================
// CONSTANTS
// ============================================

const eventCategories: EventCategory[] = [
  { id: "inspection", name: "Roof inspection", color: "hsl(var(--info-ink))", tone: "var(--teal)", icon: "search", field: true },
  { id: "install", name: "Install / production", color: "hsl(var(--warning-ink))", tone: "var(--amber)", icon: "home", field: true },
  { id: "client", name: "Client visit", color: "hsl(var(--success-ink))", tone: "var(--green)", icon: "pin", field: true },
  { id: "estimate", name: "Estimate appointment", color: "hsl(var(--primary))", tone: "var(--accent)", icon: "receipt", field: true },
  { id: "meeting", name: "Meeting", color: "hsl(var(--primary))", tone: "var(--blue)", icon: "users" },
  { id: "work", name: "Work", color: "hsl(var(--info-ink))", tone: "var(--c5)", icon: "briefcase" },
  { id: "deadline", name: "Deadline", color: "hsl(var(--destructive-ink))", tone: "var(--red)", icon: "target" },
  { id: "personal", name: "Personal", color: "hsl(var(--success-ink))", tone: "var(--c2)", icon: "user" },
  { id: "holiday", name: "Holiday", color: "hsl(var(--pink))", tone: "var(--pink)", icon: "gift" },
  { id: "travel", name: "Travel", color: "hsl(var(--primary))", tone: "var(--c6)", icon: "globe" },
  { id: "training", name: "Training", color: "hsl(var(--success-ink))", tone: "var(--c4)", icon: "star" },
];

const eventColors = [
  { id: "blue", color: "hsl(var(--info-ink))", name: "Blue" },
  { id: "purple", color: "hsl(var(--primary))", name: "Purple" },
  { id: "green", color: "hsl(var(--success-ink))", name: "Green" },
  { id: "yellow", color: "hsl(var(--warning-ink))", name: "Yellow" },
  { id: "red", color: "hsl(var(--destructive-ink))", name: "Red" },
  { id: "pink", color: "hsl(var(--pink))", name: "Pink" },
];

type ViewMode = "month" | "week" | "day" | "agenda";
const VIEWS: { value: ViewMode; label: string; icon: string }[] = [
  { value: "month", label: "Month", icon: "grid" },
  { value: "week", label: "Week", icon: "board" },
  { value: "day", label: "Day", icon: "clock" },
  { value: "agenda", label: "Agenda", icon: "list" },
];

const PRIORITIES = [
  { value: "all", label: "All" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const H0 = 7;
const H1 = 19;
const ROW = 52;
/** A working day, as the CRM has always counted focus time. */
const WORKDAY_H = 8;
const WEEK_TARGET_H = WORKDAY_H * 5;
const NAV_STAGGER = 0.32;

const toBackendEventType = (event: Partial<CalendarEvent>) => {
  if (event.type === "meeting") return "MEETING";
  if (event.type === "task") return "TASK";
  if (event.type === "reminder") return "REMINDER";
  if (event.type === "holiday") return "OUT_OF_OFFICE";
  if (event.type === "personal" && event.category === "travel") return "OUT_OF_OFFICE";
  if (event.category === "holiday" || event.category === "travel") return "OUT_OF_OFFICE";
  return "OTHER";
};

const fromBackendEventType = (eventType?: string | null, category?: string | null): CalendarEvent["type"] => {
  const normalizedType = String(eventType || "").toUpperCase();
  const normalizedCategory = String(category || "").toLowerCase();
  if (normalizedType === "MEETING" || normalizedType === "CALL") return "meeting";
  if (normalizedType === "TASK") return "task";
  if (normalizedType === "REMINDER") return "reminder";
  if (normalizedType === "OUT_OF_OFFICE") {
    return normalizedCategory === "holiday" ? "holiday" : "personal";
  }
  if (normalizedCategory === "holiday") return "holiday";
  if (normalizedCategory === "personal" || normalizedCategory === "travel") return "personal";
  return "event";
};

// ============================================
// HELPERS
// ============================================

const categoryOf = (id: string): EventCategory => eventCategories.find((c) => c.id === id) || eventCategories.find((c) => c.id === "work")!;
const isMeeting = (e: CalendarEvent) => e.type === "meeting" || e.category === "meeting";
const minutesOfDate = (d: Date) => d.getHours() * 60 + d.getMinutes();
/** Minutes after the start day's midnight; an event running past midnight ends at 24:00. */
const endMinutes = (e: CalendarEvent) => (sameDay(e.start, e.end) ? minutesOfDate(e.end) : 24 * 60);
const lenH = (e: CalendarEvent) => (e.allDay ? 0 : Math.max(0, e.end.getTime() - e.start.getTime()) / 3600000);
const byStart = (a: CalendarEvent, b: CalendarEvent) => a.start.getTime() - b.start.getTime();
const timeRange = (e: CalendarEvent) => (e.allDay ? "All day" : `${ampm(hhmm(e.start))} – ${ampm(hhmm(e.end))}`);
const people = (list?: Attendee[]) => (list ?? []).map((a) => ({ id: a.id, name: a.name, hue: hueFrom(a.name) }));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const formatTime = (date: Date) => date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

const formatDuration = (start: Date, end: Date): string => {
  const diffMins = Math.round((end.getTime() - start.getTime()) / 60000);
  if (diffMins < 60) return `${diffMins}m`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

/** Side-by-side lanes for events that overlap in the week view. */
function layout(list: CalendarEvent[]) {
  const lanes: number[] = [];
  const placed = list.map((e) => {
    const s = minutesOfDate(e.start);
    let lane = lanes.findIndex((end) => end <= s);
    if (lane === -1) lane = lanes.length;
    lanes[lane] = endMinutes(e);
    return { e, lane };
  });
  return placed.map((p) => ({ ...p, lanes: Math.max(1, lanes.length) }));
}

const NARROW_GRID_QUERY = "(max-width: 640px)";

/**
 * Narrow time grids show at most `cap` lanes. Events in later lanes are hidden
 * and gathered into overlapping groups, each shown as one "+N" chip, so a
 * phone never draws seven 10px slivers.
 */
function capLanes(placed: ReturnType<typeof layout>, cap: number) {
  if (!placed.length || placed[0].lanes <= cap) return { shown: placed, more: [] as { top: number; end: number; count: number }[] };
  const shown = placed.filter((p) => p.lane < cap).map((p) => ({ ...p, lanes: cap }));
  const hidden = placed
    .filter((p) => !shown.some((x) => x.e.id === p.e.id))
    .map((p) => ({ s: minutesOfDate(p.e.start), en: endMinutes(p.e) }))
    .sort((a, b) => a.s - b.s);
  const more: { top: number; end: number; count: number }[] = [];
  for (const h of hidden) {
    const last = more[more.length - 1];
    if (last && h.s < last.end) {
      last.count += 1;
      last.end = Math.max(last.end, h.en);
    } else {
      more.push({ top: h.s, end: h.en, count: 1 });
    }
  }
  return { shown, more };
}

/** Keeps a template Modal/Drawer mounted long enough to play its exit animation. */
function useMounted(open: boolean, ms = 320) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    const t = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(t);
  }, [open, ms]);
  return mounted || open;
}

/** Month / Week / Day / Agenda — plain buttons in the template's segmented look. */
function ViewSwitch({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <div className="seg sm cl-views" role="group" aria-label="Calendar view">
      {VIEWS.map((v) => (
        <button key={v.value} type="button" className={value === v.value ? "on" : ""} aria-pressed={value === v.value} onClick={() => onChange(v.value)}>
          <Icon name={v.icon} size={15} />
          <span>{v.label}</span>
        </button>
      ))}
    </div>
  );
}

// ============================================
// ONE EVENT ROW (side panel + agenda)
// ============================================

type RowActions = {
  open: (e: CalendarEvent) => void;
  edit?: (e: CalendarEvent) => void;
  reschedule?: (e: CalendarEvent) => void;
  remove?: (e: CalendarEvent) => void;
  /** Per-event rights (creator / attendee / calendar.manage), as the API checks them. */
  canEdit?: (e: CalendarEvent) => boolean;
  canRemove?: (e: CalendarEvent) => boolean;
};

function EventRow({ e, i = 0, actions, heading = false }: { e: CalendarEvent; i?: number; actions: RowActions; heading?: boolean }) {
  const cat = categoryOf(e.category);
  const items: any[] = [];
  if (e.meetingLink) items.push({ label: "Join call", icon: "video", run: () => window.open(e.meetingLink, "_blank", "noopener,noreferrer") });
  items.push({ label: "View details", icon: "eye", run: () => actions.open(e) });
  const editable = actions.canEdit ? actions.canEdit(e) : true;
  const removable = actions.canRemove ? actions.canRemove(e) : true;
  if (actions.edit && editable) items.push({ label: "Edit", icon: "edit", run: () => actions.edit(e) });
  if (actions.reschedule && editable) items.push({ label: "Reschedule", icon: "clock", run: () => actions.reschedule(e) });
  if (actions.remove && removable) items.push("divider", { label: "Delete", icon: "trash", tone: "danger", run: () => actions.remove(e) });
  const where = e.property || e.location;
  return (
    <div
      className="cl-ev"
      style={vars({ "--tc": cat.tone, "--i": i })}
      role="button"
      tabIndex={0}
      onClick={() => actions.open(e)}
      onKeyDown={(ev) => {
        if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
          ev.preventDefault();
          actions.open(e);
        }
      }}
    >
      <span className="cl-ev-ic">
        <Icon name={cat.icon} size={18} />
      </span>
      <div className="cl-ev-main">
        {heading ? <h4>{e.title}</h4> : <strong>{e.title}</strong>}
        <small>
          {timeRange(e)}
          {e.clientName ? ` · ${e.clientName}` : ""}
          {where ? ` · ${where}` : ""}
        </small>
        <div className="cl-ev-foot">
          <AvatarStack people={people(e.attendees)} size={24} max={4} />
          <span className="cl-ev-tag">
            <i /> {cat.name}
            {e.priority === "high" ? " · High priority" : ""}
          </span>
        </div>
      </div>
      <Menu icon="dotsV" items={items} />
    </div>
  );
}

// ============================================
// EVENT FORM (create + edit)
// ============================================

type MeetingTabId = "meeting" | "event" | "task" | "reminder";

const meetingTabs: { value: MeetingTabId; label: string; icon: string }[] = [
  { value: "meeting", label: "Meeting", icon: "video" },
  { value: "event", label: "Event", icon: "calendar" },
  { value: "task", label: "Task", icon: "checkCircle" },
  { value: "reminder", label: "Reminder", icon: "bell" },
];

const timeSlotOptions = Array.from({ length: 48 }, (_, index) => {
  const minutes = index * 30; // 00:00 – 23:30 in 30-minute slots (full 24 hours)
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

const formatSlotLabel = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2020, 0, 1, hours, minutes).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const DURATIONS = [15, 30, 45, 60, 90, 120, 240, 480];
const durationLabel = (mins: number) => (mins < 60 ? `${mins} minutes` : mins === 60 ? "1 hour" : `${+(mins / 60).toFixed(2)} hours`);

const meetingTemplates: { id: string; label: string; tab: MeetingTabId; title: string; duration: number; category: string }[] = [
  { id: "inspection", label: "Roof inspection", tab: "event", title: "Roof inspection", duration: 60, category: "inspection" },
  { id: "estimate", label: "Estimate appointment", tab: "meeting", title: "Estimate appointment", duration: 60, category: "estimate" },
  { id: "visit", label: "Client site visit", tab: "event", title: "Client site visit", duration: 45, category: "client" },
  { id: "install", label: "Install day", tab: "event", title: "Roof install", duration: 480, category: "install" },
  { id: "adjuster", label: "Insurance adjuster meeting", tab: "meeting", title: "Insurance adjuster meeting", duration: 60, category: "inspection" },
  { id: "standup", label: "Crew standup", tab: "meeting", title: "Crew standup", duration: 15, category: "meeting" },
];

const EMOJIS = ["👍", "🙏", "✅", "🎯", "🔥", "📌", "🎉", "☕"];

type FormState = {
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  durationMinutes: number;
  allDay: boolean;
  category: string;
  color: string;
  location: string;
  meetingLink: string;
  priority: CalendarEvent["priority"];
  isPrivate: boolean;
  notes: string;
};

function EventFormModal({
  open,
  onClose,
  event,
  selectedDate,
  initialCategory,
  events,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  event: CalendarEvent | null;
  selectedDate: Date;
  initialCategory: string;
  events: CalendarEvent[];
  onSubmit: (data: Partial<CalendarEvent>) => Promise<boolean>;
}) {
  const [activeTab, setActiveTab] = useState<MeetingTabId>(() => {
    if (event) return event.type === "meeting" || event.type === "task" || event.type === "reminder" ? event.type : "event";
    return initialCategory === "meeting" ? "meeting" : "event";
  });
  const [formData, setFormData] = useState<FormState>(() => {
    if (event) {
      return {
        title: event.title,
        description: event.description || "",
        startDate: calendarInputDate(event.start),
        startTime: event.start.toTimeString().slice(0, 5),
        durationMinutes: Math.max(15, Math.round((event.end.getTime() - event.start.getTime()) / 60000)),
        allDay: event.allDay,
        category: event.category,
        color: event.color,
        location: event.location || "",
        meetingLink: event.meetingLink || "",
        priority: event.priority,
        isPrivate: event.isPrivate,
        notes: event.notes || "",
      };
    }
    const nextStart = new Date(selectedDate);
    nextStart.setHours(8, 0, 0, 0);
    return {
      title: "",
      description: "",
      startDate: calendarInputDate(nextStart),
      startTime: nextStart.toTimeString().slice(0, 5),
      durationMinutes: 60,
      allDay: false,
      category: initialCategory,
      color: eventCategories.find((c) => c.id === initialCategory)?.color || "hsl(var(--info-ink))",
      location: "",
      meetingLink: "",
      priority: "medium",
      isPrivate: false,
      notes: "",
    };
  });
  const [selectedAttendees, setSelectedAttendees] = useState<Attendee[]>(event?.attendees || []);
  const [teamMembers, setTeamMembers] = useState<Attendee[]>([]);
  const [searchAttendee, setSearchAttendee] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(Boolean(event?.meetingLink));
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const templatesAnchor = useRef<HTMLButtonElement>(null);
  const linkAnchor = useRef<HTMLButtonElement>(null);
  const emojiAnchor = useRef<HTMLButtonElement>(null);
  const savedRange = useRef<Range | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setFormData((f) => ({ ...f, [key]: value }));

  // Team members for the attendee picker
  useEffect(() => {
    if (!open) return;
    getEmployees({ limit: 200 })
      .then((employees: any[]) => {
        setTeamMembers(
          employees.map((emp: any) => ({
            id: emp.id,
            name: `${emp.user?.firstName || ""} ${emp.user?.lastName || ""}`.trim() || emp.email || "Employee",
            email: emp.user?.email || emp.email || "",
            avatar: emp.user?.profileImage || undefined,
            status: "pending" as const,
          })),
        );
      })
      .catch(() => setTeamMembers([]));
  }, [open]);

  // Keep the rich-text editor in sync when the description changes externally
  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.innerText !== formData.description) editor.innerText = formData.description;
  }, [formData.description]);

  const scheduleDate = new Date(`${formData.startDate}T00:00:00`);
  const start = new Date(`${formData.startDate}T${formData.startTime}`);
  const end = new Date(start.getTime() + formData.durationMinutes * 60000);
  const scheduleEvents = events.filter(
    (item) =>
      item.id !== event?.id &&
      item.status !== "cancelled" &&
      item.start < new Date(scheduleDate.getFullYear(), scheduleDate.getMonth(), scheduleDate.getDate() + 1) &&
      item.end > scheduleDate,
  );
  const conflictStart = formData.allDay ? scheduleDate : start;
  const conflictEnd = formData.allDay ? new Date(scheduleDate.getTime() + 24 * 60 * 60 * 1000) : end;
  const conflictingEvents = scheduleEvents.filter((item) => item.start < conflictEnd && item.end > conflictStart);
  const timelineStart = 7;
  const timelineEnd = 19;
  const hourH = 42;
  const timelineH = (timelineEnd - timelineStart) * hourH;
  const timelinePosition = (date: Date) => (date.getHours() + date.getMinutes() / 60 - timelineStart) * hourH;

  const shiftScheduleDate = (days: number) => {
    const base = Number.isNaN(scheduleDate.getTime()) ? selectedDate : scheduleDate;
    const next = new Date(base);
    next.setDate(next.getDate() + days);
    setFormData((prev) => ({ ...prev, startDate: calendarInputDate(next) }));
  };

  const selectTab = (tab: MeetingTabId) => {
    setActiveTab(tab);
    setFormData((prev) => {
      const category = tab === "meeting" ? (prev.category === "estimate" ? "estimate" : "meeting") : prev.category === "meeting" ? "work" : prev.category;
      return { ...prev, category, color: eventCategories.find((c) => c.id === category)?.color || prev.color };
    });
  };

  const applyTemplate = (template: (typeof meetingTemplates)[number]) => {
    setActiveTab(template.tab);
    setFormData((prev) => ({
      ...prev,
      title: template.title,
      durationMinutes: template.duration,
      category: template.category,
      color: categoryOf(template.category).color,
    }));
    setTemplatesOpen(false);
  };

  const keepEditorSelection = (e: React.MouseEvent) => e.preventDefault();

  const syncEditorDescription = () => {
    const editor = editorRef.current;
    if (editor) setFormData((prev) => ({ ...prev, description: editor.innerText }));
  };

  const runEditorCommand = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorDescription();
  };

  const rememberSelection = () => {
    savedRange.current = captureEditorRange(editorRef.current);
  };

  const insertEditorLink = () => {
    const url = linkUrl.trim();
    setLinkOpen(false);
    setLinkUrl("");
    if (!url) return;
    editorRef.current?.focus();
    restoreEditorRange(savedRange.current);
    runEditorCommand("createLink", url);
  };

  const insertEditorEmoji = (emoji: string) => {
    setEmojiOpen(false);
    editorRef.current?.focus();
    restoreEditorRange(savedRange.current);
    document.execCommand("insertText", false, emoji);
    syncEditorDescription();
  };

  const insertEditorImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => runEditorCommand("insertImage", String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!formData.title.trim()) {
      setFormError("A title is required.");
      return;
    }
    const error = calendarRangeError(start, end);
    setFormError(error);
    if (error) return;
    if (isOnline && !/^https?:\/\/\S+\.[^\s]+$/i.test(formData.meetingLink.trim())) {
      setFormError("Add a valid video meeting link, including https://.");
      return;
    }
    setSaving(true);
    try {
      const saved = await onSubmit({
        title: formData.title,
        description: formData.description,
        start,
        end,
        allDay: formData.allDay,
        category: formData.category,
        color: formData.color,
        location: formData.location,
        meetingLink: isOnline ? formData.meetingLink.trim() : "",
        priority: formData.priority,
        isPrivate: formData.isPrivate,
        notes: formData.notes,
        attendees: selectedAttendees,
        type: activeTab,
        status: "scheduled",
      });
      if (saved) onClose();
      else setFormError("The event could not be saved. Your changes are still here; please try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleAttendee = (attendee: Attendee) =>
    setSelectedAttendees((prev) => (prev.find((a) => a.id === attendee.id) ? prev.filter((a) => a.id !== attendee.id) : [...prev, { ...attendee, status: "pending" }]));

  const query = searchAttendee.trim().toLowerCase();
  const available = teamMembers.filter((m) => !query || m.name.toLowerCase().includes(query) || m.email.toLowerCase().includes(query));
  const tabLabel = meetingTabs.find((tab) => tab.value === activeTab)?.label || "Meeting";
  const scheduleDateLabel = Number.isNaN(scheduleDate.getTime())
    ? "Select a date"
    : scheduleDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const durations = DURATIONS.includes(formData.durationMinutes) ? DURATIONS : [...DURATIONS, formData.durationMinutes].sort((a, b) => a - b);
  const allDayCount = scheduleEvents.filter((item) => item.allDay).length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${event ? "Edit" : "Create"} ${tabLabel}`}
      sub={event ? "Update event details" : "Book an inspection, install or client visit and invite your crew"}
      icon="calendar"
      width={980}
      className="cl-form-modal"
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="cl-event-form" className="btn accent" disabled={!formData.title.trim() || saving}>
            <Icon name="check" size={17} stroke={2.4} /> {saving ? "Saving..." : `${event ? "Update" : "Create"} ${tabLabel}`}
          </button>
        </>
      }
    >
      <form className="cl-form-cols" id="cl-event-form" onSubmit={handleSubmit} noValidate>
        <div className="form cl-form-fields">
          <div className="cl-form-top">
            <Segmented size="sm" items={meetingTabs} value={activeTab} onChange={selectTab} label="Meeting type" />
            <button ref={templatesAnchor} type="button" className="btn outline sm" onClick={() => setTemplatesOpen((o) => !o)} aria-haspopup="menu" aria-expanded={templatesOpen}>
              <Icon name="bolt" size={15} /> Quick Templates <Icon name="chevDown" size={14} />
            </button>
            <Popover open={templatesOpen} onClose={() => setTemplatesOpen(false)} anchor={templatesAnchor} align="end" width={250}>
              {meetingTemplates.map((template) => (
                <MenuItem key={template.id} icon={categoryOf(template.category).icon} onClick={() => applyTemplate(template)}>
                  {template.label}
                </MenuItem>
              ))}
            </Popover>
          </div>

          <Field label={<>{tabLabel} Title <span className="cl-req">*</span></>}>
            <input className="input" value={formData.title} onChange={(e) => set("title", e.target.value)} placeholder={`Enter ${tabLabel.toLowerCase()} title...`} required autoFocus />
          </Field>

          <div className="field">
            <span className="field-label">Appointment type</span>
            <div className="cl-types-pick">
              {eventCategories
                .filter((c) => c.field)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={cx("cl-type-pill", formData.category === c.id && "on")}
                    style={vars({ "--tc": c.tone })}
                    aria-pressed={formData.category === c.id}
                    onClick={() => setFormData((f) => ({ ...f, category: c.id, color: c.color }))}
                  >
                    <Icon name={c.icon} size={15} /> {c.name}
                  </button>
                ))}
              <Select
                label="Other category"
                value={categoryOf(formData.category).field ? "" : formData.category}
                options={[{ value: "", label: "Other…" }, ...eventCategories.filter((c) => !c.field).map((c) => ({ value: c.id, label: c.name, icon: c.icon }))]}
                onChange={(v: string) => v && setFormData((f) => ({ ...f, category: v, color: categoryOf(v).color }))}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">Invite Participants</span>
            <label className="search-input cl-people-search">
              <Icon name="search" size={17} />
              <input value={searchAttendee} onChange={(e) => setSearchAttendee(e.target.value)} placeholder="Search teammates by name or email..." aria-label="Search teammates" />
            </label>
            <div className="pick-people">
              {available.map((m) => {
                const on = selectedAttendees.some((a) => a.id === m.id);
                return (
                  <button key={m.id} type="button" className={cx("pick-person", on && "on")} onClick={() => toggleAttendee(m)} aria-pressed={on} aria-label={on ? `Remove ${m.name}` : `Invite ${m.name}`} title={m.email}>
                    <Avatar name={m.name} hue={hueFrom(m.name)} size={28} />
                    <span>{m.name}</span>
                  </button>
                );
              })}
              {selectedAttendees
                .filter((a) => !teamMembers.some((m) => m.id === a.id))
                .map((a) => (
                  <button key={a.id} type="button" className="pick-person on" onClick={() => toggleAttendee(a)} aria-pressed aria-label={`Remove ${a.name}`} title={a.email}>
                    <Avatar name={a.name} hue={hueFrom(a.name)} size={28} />
                    <span>{a.name}</span>
                  </button>
                ))}
              {!available.length ? <p className="cl-people-empty">{teamMembers.length ? "No teammates match." : "No more teammates to add"}</p> : null}
            </div>
          </div>

          <div className="field-row">
            <Field label="Date">
              <input className="input" type="date" value={formData.startDate} onChange={(e) => set("startDate", e.target.value)} required />
            </Field>
            <Field label="Time">
              <select className="input" value={formData.startTime} onChange={(e) => set("startTime", e.target.value)}>
                {!timeSlotOptions.includes(formData.startTime) ? <option value={formData.startTime}>{formatSlotLabel(formData.startTime)}</option> : null}
                {timeSlotOptions.map((slot) => (
                  <option key={slot} value={slot}>
                    {formatSlotLabel(slot)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Duration">
              <select className="input" value={String(formData.durationMinutes)} onChange={(e) => set("durationMinutes", Number(e.target.value))}>
                {durations.map((mins) => (
                  <option key={mins} value={String(mins)}>
                    {durationLabel(mins)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="cl-switch">
            <span className="cl-switch-ic">
              <Icon name="video" size={18} />
            </span>
            <span>
              <strong>Online Meeting</strong>
              <small>Paste a video link to include it in the meeting</small>
            </span>
            <Toggle on={isOnline} onChange={setIsOnline} label="Online meeting" />
          </div>
          {isOnline ? (
            <label className="search-input cl-link-input">
              <Icon name="link" size={17} />
              <input type="url" value={formData.meetingLink} onChange={(e) => set("meetingLink", e.target.value)} placeholder="https://meet.example.com" aria-label="Video meeting link" />
            </label>
          ) : null}

          <div className="field">
            <span className="field-label">
              Location / property <small className="cl-optional">(Optional)</small>
            </span>
            <AddressAutocompleteInput
              value={formData.location}
              onValueChange={(value) => set("location", value)}
              onSelectAddress={(details) => setFormData((prev) => ({ ...prev, location: details.formattedAddress || details.addressLine1 || prev.location }))}
              placeholder="Property address or meeting place..."
              className="input cl-addr"
              iconClassName="cl-addr-ic"
            />
          </div>

          <div className="field">
            <span className="field-label">Description</span>
            <div className="cl-rte">
              <div className="cl-rte-bar">
                <button type="button" aria-label="Bold" onMouseDown={keepEditorSelection} onClick={() => runEditorCommand("bold")}>
                  <b>B</b>
                </button>
                <button type="button" aria-label="Italic" onMouseDown={keepEditorSelection} onClick={() => runEditorCommand("italic")}>
                  <i>I</i>
                </button>
                <button type="button" aria-label="Underline" onMouseDown={keepEditorSelection} onClick={() => runEditorCommand("underline")}>
                  <u>U</u>
                </button>
                <button
                  ref={linkAnchor}
                  type="button"
                  aria-label="Insert link"
                  onMouseDown={(e) => {
                    keepEditorSelection(e);
                    rememberSelection();
                  }}
                  onClick={() => setLinkOpen((o) => !o)}
                >
                  <Icon name="link" size={15} />
                </button>
                <button type="button" aria-label="Bulleted list" onMouseDown={keepEditorSelection} onClick={() => runEditorCommand("insertUnorderedList")}>
                  <Icon name="list" size={15} />
                </button>
                <button type="button" aria-label="Numbered list" onMouseDown={keepEditorSelection} onClick={() => runEditorCommand("insertOrderedList")}>
                  <span className="cl-rte-ol">1.</span>
                </button>
                <button
                  ref={emojiAnchor}
                  type="button"
                  aria-label="Insert emoji"
                  onMouseDown={(e) => {
                    keepEditorSelection(e);
                    rememberSelection();
                  }}
                  onClick={() => setEmojiOpen((o) => !o)}
                >
                  <Icon name="smile" size={15} />
                </button>
                <button type="button" aria-label="Insert image" onClick={() => imageInputRef.current?.click()}>
                  <Icon name="image" size={15} />
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) insertEditorImage(file);
                    e.target.value = "";
                  }}
                />
              </div>
              <div
                ref={editorRef}
                role="textbox"
                aria-multiline="true"
                aria-label="Description"
                contentEditable
                suppressContentEditableWarning
                data-placeholder="Add an agenda, site access notes, or anything the crew should know..."
                className="cl-rte-area"
                onInput={(e) => setFormData((prev) => ({ ...prev, description: e.currentTarget.innerText }))}
              />
            </div>
            <Popover open={linkOpen} onClose={() => setLinkOpen(false)} anchor={linkAnchor} align="start" width={300}>
              <div className="cl-pop-form">
                <Field label="Enter the URL to link">
                  <input
                    className="input"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://example.com"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        insertEditorLink();
                      }
                    }}
                  />
                </Field>
                <button type="button" className="btn accent sm" onClick={insertEditorLink}>
                  Insert Link
                </button>
              </div>
            </Popover>
            <Popover open={emojiOpen} onClose={() => setEmojiOpen(false)} anchor={emojiAnchor} align="start" width={260}>
              <div className="cl-emojis">
                {EMOJIS.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => insertEditorEmoji(emoji)}>
                    {emoji}
                  </button>
                ))}
              </div>
            </Popover>
          </div>

          <div className="cl-more">
            <button type="button" className="cl-more-btn" aria-expanded={moreOptionsOpen} onClick={() => setMoreOptionsOpen((o) => !o)}>
              <span className="cl-switch-ic">
                <Icon name="gear" size={18} />
              </span>
              <span>
                <strong>More Options</strong>
                <small>Colour, all-day, priority, privacy and notes</small>
              </span>
              <Icon name={moreOptionsOpen ? "chevUp" : "chevDown"} size={18} />
            </button>
            {moreOptionsOpen ? (
              <div className="cl-more-body">
                <div className="field">
                  <span className="field-label">Color</span>
                  <div className="cl-swatches">
                    {eventColors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={cx("cl-swatch", formData.color === c.color && "on")}
                        style={{ background: c.color }}
                        onClick={() => set("color", c.color)}
                        aria-label={c.name}
                        aria-pressed={formData.color === c.color}
                      />
                    ))}
                  </div>
                </div>
                <div className="cl-switch">
                  <span>
                    <strong>All Day Event</strong>
                    <small>No start or end time</small>
                  </span>
                  <Toggle on={formData.allDay} onChange={(v: boolean) => set("allDay", v)} label="All Day Event" />
                </div>
                <div className="field">
                  <span className="field-label">Priority</span>
                  <Segmented
                    size="sm"
                    items={[
                      { value: "low", label: "Low" },
                      { value: "medium", label: "Medium" },
                      { value: "high", label: "High" },
                    ]}
                    value={formData.priority}
                    onChange={(v: CalendarEvent["priority"]) => set("priority", v)}
                    label="Priority"
                  />
                </div>
                <div className="cl-switch">
                  <span>
                    <strong>Private Event</strong>
                    <small>Only you can see this event</small>
                  </span>
                  <Toggle on={formData.isPrivate} onChange={(v: boolean) => set("isPrivate", v)} label="Private Event" />
                </div>
                <Field label="Notes">
                  <textarea className="input" rows={2} value={formData.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Add any additional notes..." />
                </Field>
              </div>
            ) : null}
          </div>

          {formError ? (
            <p role="alert" className="cl-form-error">
              <Icon name="info" size={15} /> {formError}
            </p>
          ) : null}
        </div>

        <aside className="cl-sched" aria-label="Schedule for selected date">
          <div className="cl-sched-head">
            <strong>Schedule</strong>
            <div className="cl-sched-nav">
              <button type="button" className="icon-btn sm" aria-label="Previous day" onClick={() => shiftScheduleDate(-1)}>
                <Icon name="chevLeft" size={15} />
              </button>
              <span>{scheduleDateLabel}</span>
              <button type="button" className="icon-btn sm" aria-label="Next day" onClick={() => shiftScheduleDate(1)}>
                <Icon name="chevRight" size={15} />
              </button>
            </div>
          </div>
          <div className={cx("cl-sched-status", conflictingEvents.length > 0 && "bad")}>
            <Icon name={conflictingEvents.length > 0 ? "info" : "checkCircle"} size={16} />
            <span>
              {conflictingEvents.length > 0
                ? `${conflictingEvents.length} calendar conflict${conflictingEvents.length === 1 ? "" : "s"} at this time`
                : "No calendar conflicts at this time"}
            </span>
          </div>
          <p className="cl-sched-note">Your calendar events for this day. Teammates’ availability is not shown.</p>
          <div className="cl-sched-scroll">
            <div className="cl-sched-line" style={{ height: timelineH }}>
              {Array.from({ length: timelineEnd - timelineStart + 1 }, (_, index) => (
                <div className="cl-sched-hour" key={index} style={{ top: index * hourH }}>
                  <span>{ampmShort(`${timelineStart + index}:00`)}</span>
                </div>
              ))}
              {scheduleEvents
                .filter((item) => !item.allDay)
                .map((item) => {
                  const top = Math.max(0, timelinePosition(item.start));
                  const bottom = Math.min(timelineH, timelinePosition(item.end));
                  if (bottom <= top) return null;
                  return (
                    <div
                      key={item.id}
                      className="cl-sched-ev"
                      style={vars({ top, height: Math.max(25, bottom - top), "--tc": categoryOf(item.category).tone })}
                      title={`${item.title}: ${formatTime(item.start)} – ${formatTime(item.end)}`}
                    >
                      <strong>{item.title}</strong>
                      <span>
                        {formatTime(item.start)} – {formatTime(item.end)}
                      </span>
                    </div>
                  );
                })}
              {!formData.allDay && !Number.isNaN(start.getTime()) && timelinePosition(end) > 0 && timelinePosition(start) < timelineH ? (
                <div
                  className="cl-sched-new"
                  style={vars({
                    top: Math.max(0, timelinePosition(start)),
                    height: Math.max(38, Math.min(timelineH - Math.max(0, timelinePosition(start)), timelinePosition(end) - Math.max(0, timelinePosition(start)))),
                    "--tc": categoryOf(formData.category).tone,
                  })}
                >
                  <strong>{formData.title.trim() || `New ${tabLabel.toLowerCase()}`}</strong>
                  <span>
                    {formatTime(start)} – {formatTime(end)}
                  </span>
                </div>
              ) : null}
              {scheduleEvents.length === 0 ? (
                <div className="cl-sched-empty" aria-hidden="true">
                  <span>
                    <Icon name="calendar" size={22} />
                  </span>
                  <strong>A clear day</strong>
                  <small>Nothing else booked — good for a site visit.</small>
                </div>
              ) : null}
            </div>
          </div>
          {allDayCount > 0 ? <p className="cl-sched-note">{allDayCount} all-day event(s) on this date</p> : null}
        </aside>
      </form>
    </Modal>
  );
}

// ============================================
// RESCHEDULE (template RescheduleModal)
// ============================================

const SLOTS = ["08:00", "09:30", "11:00", "13:00", "14:30", "16:00"];

function RescheduleModal({ open, onClose, event, onSave }: { open: boolean; onClose: () => void; event: CalendarEvent; onSave: (start: Date, end: Date) => Promise<boolean> }) {
  const [date, setDate] = useState(isoDay(event.start));
  const [start, setStart] = useState(hhmm(event.start));
  const len = event.end.getTime() - event.start.getTime();
  const save = async () => {
    const s = new Date(`${date}T${event.allDay ? "00:00" : start}`);
    if (Number.isNaN(s.getTime())) return;
    if (await onSave(s, new Date(s.getTime() + len))) onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reschedule"
      sub={`${event.title}${event.location ? ` · ${event.location}` : ""}`}
      icon="clock"
      width={480}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn accent" onClick={save}>
            <Icon name="check" size={17} stroke={2.4} /> Save new time
          </button>
        </>
      }
    >
      <div className="form">
        <Field label="Date">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {!event.allDay ? (
          <>
            <Field label="Suggested times">
              <div className="slots">
                {SLOTS.map((s, i) => (
                  <button key={s} type="button" className={cx("slot", start === s && "on")} onClick={() => setStart(s)} style={vars({ "--i": i })}>
                    {ampm(s)}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Or pick a time">
              <input className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

// ============================================
// EVENT DRAWER (details)
// ============================================

function EventDrawer({
  open,
  onClose,
  event,
  onEdit,
  onReschedule,
  onDelete,
  canEdit,
  canDelete,
}: {
  open: boolean;
  onClose: () => void;
  event: CalendarEvent;
  onEdit: () => void;
  onReschedule: () => void;
  onDelete: () => void;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const cat = categoryOf(event.category);
  const RSVP_TONE = { accepted: "green", pending: "amber", declined: "red", tentative: "blue" } as const;
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={event.title}
      width={480}
      head={
        <div className="dr-head">
          <span className="cl-drawer-ic" style={vars({ "--tc": cat.tone })}>
            <Icon name={cat.icon} size={22} />
          </span>
          <div>
            <small>{cat.name}</small>
            <h3>{event.title}</h3>
          </div>
        </div>
      }
      footer={
        canEdit || canDelete ? (
          <>
            {canDelete ? (
              <button type="button" className="btn soft" onClick={onDelete}>
                <Icon name="trash" size={17} /> Delete
              </button>
            ) : null}
            {canEdit ? (
              <button type="button" className="btn accent" onClick={onEdit}>
                <Icon name="edit" size={17} /> Edit Event
              </button>
            ) : null}
          </>
        ) : null
      }
    >
      <div className="dr-tags">
        <Chip tone={event.priority === "high" ? "red" : event.priority === "low" ? "green" : "amber"} dot>
          {event.priority === "high" ? "High" : event.priority === "low" ? "Low" : "Medium"} priority
        </Chip>
        {event.isPrivate ? (
          <Chip tone="muted" dot>
            Private
          </Chip>
        ) : null}
        {event.recurrence ? (
          <Chip tone="accent" dot>
            Repeats {event.recurrence.frequency}
          </Chip>
        ) : null}
      </div>

      <div className="cl-job">
        <img src="/assets/zodo-reference/orange-roof-house.svg" alt="" aria-hidden="true" />
        <div>
          <small>Job / client</small>
          <strong>{event.clientName || "No job linked"}</strong>
          <span>
            <Icon name="pin" size={14} /> {event.property || "No property address"}
          </span>
        </div>
      </div>

      <dl className="dr-grid">
        <div>
          <dt>Date</dt>
          <dd>{`${DAYS_LONG[event.start.getDay()]}, ${event.start.getDate()} ${MONTHS_LONG[event.start.getMonth()]} ${event.start.getFullYear()}`}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{event.allDay ? "All Day" : `${timeRange(event)} (${formatDuration(event.start, event.end)})`}</dd>
        </div>
        <div>
          <dt>Appointment</dt>
          <dd>{cat.name}</dd>
        </div>
        <div>
          <dt>Colour</dt>
          <dd>
            <i className="cl-color" style={{ background: event.color }} />
            {cat.name}
          </dd>
        </div>
      </dl>

      <div className="dr-actions">
        {event.meetingLink ? (
          <a className="btn accent sm" href={event.meetingLink} target="_blank" rel="noopener noreferrer">
            <Icon name="video" size={16} /> Join Meeting
          </a>
        ) : null}
        {event.property ? (
          <a className="btn outline sm" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.property)}`} target="_blank" rel="noopener noreferrer">
            <Icon name="pin" size={16} /> Directions
          </a>
        ) : null}
        {canEdit ? (
          <button type="button" className="btn outline sm" onClick={onReschedule}>
            <Icon name="clock" size={16} /> Reschedule
          </button>
        ) : null}
      </div>

      {event.description ? (
        <>
          <h4 className="dr-title">Description</h4>
          <p className="cl-desc">{event.description}</p>
        </>
      ) : null}

      <h4 className="dr-title">Attendees ({event.attendees?.length ?? 0})</h4>
      {event.attendees?.length ? (
        <ul className="mini-feed">
          {event.attendees.map((a) => (
            <li key={a.id}>
              <Avatar name={a.name} hue={hueFrom(a.name)} size={30} />
              <div>
                {a.name}
                <small>{a.email}</small>
              </div>
              <Chip tone={RSVP_TONE[a.status] ?? "muted"} className="cl-rsvp">
                {a.status}
              </Chip>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="notes">
          <li className="notes-empty">No crew or attendees on this event.</li>
        </ul>
      )}

      {event.notes ? (
        <>
          <h4 className="dr-title">Notes</h4>
          <ul className="notes">
            <li>{event.notes}</li>
          </ul>
        </>
      ) : null}

      <p className="cl-desc cl-created">Created by {event.createdBy}</p>
    </Drawer>
  );
}

// ============================================
// PAGE
// ============================================

const CalendarPage = () => {
  const { toast } = useToast();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const meta = resolveCrmPage(location.pathname);
  // Only offer actions the user's role allows (the API still checks each write);
  // a Manager without calendar delete used to see Delete and get a 403.
  const canCreate = useCanPerformAction("calendar", "create");
  const canUpdate = useCanPerformAction("calendar", "update");
  const canDelete = useCanPerformAction("calendar", "delete");
  // calendar.manage changes or deletes anyone's event; otherwise the creator
  // may edit/delete and an attendee may edit (same rule as the API).
  const canManageCalendar = useHasPermission("calendar.manage");
  const myEmployeeId = getStoredEmployee()?.id || null;
  const canEditEvent = (e: CalendarEvent) =>
    canManageCalendar ||
    (canUpdate && Boolean(myEmployeeId) && (e.createdById === myEmployeeId || (e.attendees || []).some((a) => a.id === myEmployeeId)));
  const canDeleteEvent = (e: CalendarEvent) =>
    canManageCalendar || (canDelete && Boolean(myEmployeeId) && e.createdById === myEmployeeId);

  const now = useNow(60000);
  const today = new Date(now);
  const todayIso = isoDay(today);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sel, setSel] = useState(() => isoDay(new Date()));
  const [anchor, setAnchor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [view, setView] = useState<ViewMode>("month");
  // Phones: overlapping events don't fit side by side in the time grid.
  const [narrowGrid, setNarrowGrid] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW_GRID_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_GRID_QUERY);
    const sync = () => setNarrowGrid(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [dir, setDir] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  /** The agenda lists every event, as the roofing agenda always has; earlier ones can be hidden. */
  const [showPast, setShowPast] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterAnchor = useRef<HTMLButtonElement>(null);
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState<string[]>([]);
  const [typeHover, setTypeHover] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);

  // Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [currentEvent, setCurrentEvent] = useState<CalendarEvent | null>(null);
  /** The event the form edits (null = a new one); kept while the form plays its exit. */
  const [formEvent, setFormEvent] = useState<CalendarEvent | null>(null);
  const [formDate, setFormDate] = useState(() => new Date());
  const [newEventCategory, setNewEventCategory] = useState("work");
  const [formKey, setFormKey] = useState(0);

  const formMounted = useMounted(isFormOpen);
  const detailsMounted = useMounted(isDetailsOpen);
  const deleteMounted = useMounted(isDeleteAlertOpen);
  const rescheduleMounted = useMounted(isRescheduleOpen);

  useEffect(() => {
    const t = window.setTimeout(() => setSettled(true), 1700);
    return () => window.clearTimeout(t);
  }, []);

  const openNewEvent = useCallback(
    (category = "work", date?: Date) => {
      if (!canCreate) {
        toast({ title: "Access denied", description: "You do not have permission to create events.", variant: "destructive" });
        return;
      }
      setFormEvent(null);
      setNewEventCategory(category);
      setFormDate(date ?? new Date());
      setFormKey((k) => k + 1);
      setIsFormOpen(true);
    },
    [canCreate, toast],
  );

  // Shell top bar: "Add Event" / "Add Meeting" and the priority filter
  useEffect(() => {
    const onCreate = (action: Event) => openNewEvent((action as CustomEvent<string>).detail || "work");
    const onPriority = (action: Event) => setPriorityFilter((action as CustomEvent<string>).detail || "all");
    window.addEventListener("zodo:calendar-create", onCreate);
    window.addEventListener("zodo:calendar-priority", onPriority);
    return () => {
      window.removeEventListener("zodo:calendar-create", onCreate);
      window.removeEventListener("zodo:calendar-priority", onPriority);
    };
  }, [openNewEvent]);

  // Map an API event onto the page's CalendarEvent
  const mapApiEvent = (e: any): CalendarEvent => {
    const client = e.client || null;
    const lead = e.lead || null;
    const clientName =
      client?.clientName ||
      client?.companyName ||
      client?.name ||
      (lead ? `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || lead.companyName || lead.email : "") ||
      undefined;
    const clientAddress = client ? [client.addressLine1 || client.address, client.city, client.province].filter(Boolean).join(", ") : "";
    return {
      id: e.id,
      title: e.title,
      description: e.description || "",
      start: new Date(e.startTime),
      end: new Date(e.endTime),
      allDay: e.isAllDay || false,
      type: fromBackendEventType(e.eventType, e.category),
      category: e.category || "work",
      color: e.color || "#3B82F6",
      location: e.location || undefined,
      meetingLink: e.meetingLink || undefined,
      attendees:
        e.attendees?.map((a: any) => ({
          id: a.employeeId || a.id,
          name: a.employee ? `${a.employee.user?.firstName || ""} ${a.employee.user?.lastName || ""}`.trim() || "Unknown" : a.name || "Unknown",
          email: a.employee?.user?.email || a.email || "",
          avatar: a.employee?.user?.avatar || a.avatar || undefined,
          status: a.status || "pending",
        })) || [],
      status: "scheduled",
      priority: (e.priority?.toLowerCase() || "medium") as CalendarEvent["priority"],
      createdBy: e.createdBy ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : "System",
      createdById: e.createdBy?.id || null,
      isPrivate: e.isPrivate || false,
      notes: e.notes || undefined,
      leadId: e.leadId || undefined,
      clientId: e.clientId || undefined,
      clientName,
      property: e.location || clientAddress || undefined,
    };
  };

  // Fetch events from calendar API
  const fetchCalendarEvents = async () => {
    try {
      setIsLoading(true);
      const data = (await getCalendarEvents({ limit: 200 })) as any[];
      setEvents(data.map(mapApiEvent));
    } catch (error) {
      console.error("Failed to fetch calendar events:", error);
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendarEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const monthOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

  // ---------- create / update / delete ----------
  const handleAddEvent = async (data: Partial<CalendarEvent>) => {
    try {
      const payload = {
        title: data.title!,
        description: data.description || null,
        startTime: data.start!.toISOString(),
        endTime: data.end!.toISOString(),
        isAllDay: data.allDay || false,
        eventType: toBackendEventType(data),
        category: data.category || "work",
        color: data.color || "#3B82F6",
        location: data.location || null,
        meetingLink: data.meetingLink || null,
        priority: (data.priority || "medium").toUpperCase(),
        isPrivate: data.isPrivate || false,
        notes: data.notes || null,
        attendeeIds: data.attendees?.map((a) => a.id) || [],
        leadId: data.leadId || null,
        clientId: data.clientId || null,
      };
      const created = (await createCalendarEvent(payload)) as any;
      if (created) setEvents((prev) => [...prev, mapApiEvent(created)]);
      toast({ title: "Event Created", description: `${data.title} has been added to your calendar.` });
      return true;
    } catch (error: any) {
      console.error("Failed to create event:", error);
      toast({ title: "Error", description: error?.response?.data?.message || "Failed to create event.", variant: "destructive" });
      return false;
    }
  };

  const handleEditEvent = async (data: Partial<CalendarEvent>, target: CalendarEvent | null) => {
    if (!target) return false;
    try {
      const payload: any = {};
      if (data.title !== undefined) payload.title = data.title;
      if (data.description !== undefined) payload.description = data.description || null;
      if (data.start) payload.startTime = data.start.toISOString();
      if (data.end) payload.endTime = data.end.toISOString();
      if (data.allDay !== undefined) payload.isAllDay = data.allDay;
      if (data.category !== undefined) payload.category = data.category;
      if (data.color !== undefined) payload.color = data.color;
      if (data.location !== undefined) payload.location = data.location || null;
      if (data.meetingLink !== undefined) payload.meetingLink = data.meetingLink || null;
      if (data.priority !== undefined) payload.priority = data.priority.toUpperCase();
      if (data.isPrivate !== undefined) payload.isPrivate = data.isPrivate;
      if (data.notes !== undefined) payload.notes = data.notes || null;
      if (data.type || data.category) payload.eventType = toBackendEventType({ ...target, ...data });
      if (data.attendees) payload.attendeeIds = data.attendees.map((a) => a.id);
      if (data.leadId !== undefined) payload.leadId = data.leadId || null;
      if (data.clientId !== undefined) payload.clientId = data.clientId || null;

      const updated = (await updateCalendarEvent(target.id, payload)) as any;
      if (updated) {
        const mapped = mapApiEvent(updated);
        setEvents((prev) => prev.map((e) => (e.id === target.id ? mapped : e)));
        setCurrentEvent((cur) => (cur?.id === target.id ? mapped : cur));
      }
      toast({ title: "Event Updated", description: "The event has been updated successfully." });
      return true;
    } catch (error: any) {
      console.error("Failed to update event:", error);
      toast({ title: "Error", description: error?.response?.data?.message || "Failed to update event.", variant: "destructive" });
      return false;
    }
  };

  const handleDeleteEvent = async () => {
    if (!currentEvent || !canDeleteEvent(currentEvent)) return;
    try {
      await deleteCalendarEvent(currentEvent.id);
      setEvents((prev) => prev.filter((e) => e.id !== currentEvent.id));
      setIsDeleteAlertOpen(false);
      setIsDetailsOpen(false);
      setCurrentEvent(null);
      toast({ title: "Event Deleted", description: "The event has been removed from your calendar.", variant: "destructive" });
    } catch (error: any) {
      console.error("Failed to delete event:", error);
      toast({ title: "Error", description: error?.response?.data?.message || "Failed to delete event.", variant: "destructive" });
    }
  };

  const openEdit = (e: CalendarEvent) => {
    if (!canEditEvent(e)) return;
    setCurrentEvent(e);
    setFormEvent(e);
    setFormKey((k) => k + 1);
    setIsFormOpen(true);
  };

  const rowActions: RowActions = {
    open: (e) => {
      setCurrentEvent(e);
      setIsDetailsOpen(true);
    },
    canEdit: canEditEvent,
    canRemove: canDeleteEvent,
    edit: canUpdate || canManageCalendar ? openEdit : undefined,
    reschedule: canUpdate || canManageCalendar
      ? (e) => {
          setCurrentEvent(e);
          setIsRescheduleOpen(true);
        }
      : undefined,
    remove: canDelete || canManageCalendar
      ? (e) => {
          setCurrentEvent(e);
          setIsDeleteAlertOpen(true);
        }
      : undefined,
  };

  // ---------- filtering ----------
  const query = searchQuery.trim().toLowerCase();
  const visible = useMemo(
    () =>
      events
        .filter((e) => e.status !== "cancelled")
        .filter((e) => !hidden.includes(categoryOf(e.category).id))
        .filter((e) => priorityFilter === "all" || e.priority === priorityFilter)
        .filter(
          (e) =>
            !query ||
            e.title.toLowerCase().includes(query) ||
            e.description?.toLowerCase().includes(query) ||
            e.location?.toLowerCase().includes(query) ||
            e.clientName?.toLowerCase().includes(query),
        )
        .sort(byStart),
    [events, hidden, priorityFilter, query],
  );
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    visible.forEach((e) => {
      const k = isoDay(e.start);
      m.set(k, [...(m.get(k) ?? []), e]);
    });
    return m;
  }, [visible]);
  const filtersOn = (query ? 1 : 0) + (priorityFilter !== "all" ? 1 : 0);

  const selDate = fromIsoDay(sel);
  const weekStart = startOfWeek(selDate);
  const weekDays: Date[] = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const gridStart = startOfWeek(anchor);
  const cells: Date[] = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const columns = view === "day" ? [selDate] : weekDays;

  // ---------- navigation ----------
  const step = (s: number) => {
    setDir(s);
    if (view === "week" || view === "day") {
      const next = addDays(selDate, s * (view === "day" ? 1 : 7));
      setSel(isoDay(next));
      setAnchor(monthOf(next));
      return;
    }
    const next = new Date(anchor.getFullYear(), anchor.getMonth() + s, 1);
    setAnchor(next);
    setSel(next.getMonth() === today.getMonth() && next.getFullYear() === today.getFullYear() ? todayIso : isoDay(next));
  };
  const goToday = () => {
    setDir(sel < todayIso ? 1 : -1);
    setSel(todayIso);
    setAnchor(monthOf(today));
  };
  const pick = (iso: string) => {
    setSel(iso);
    const d = fromIsoDay(iso);
    if (d.getMonth() !== anchor.getMonth() || d.getFullYear() !== anchor.getFullYear()) {
      setDir(iso < sel ? -1 : 1);
      setAnchor(monthOf(d));
    }
  };
  const newOn = (iso: string, category = "work") => openNewEvent(category, fromIsoDay(iso));

  // ---------- numbers ----------
  const active = events.filter((e) => e.status !== "cancelled");
  const monthCount = visible.filter((e) => e.start.getMonth() === anchor.getMonth() && e.start.getFullYear() === anchor.getFullYear()).length;
  const todayList = active.filter((e) => sameDay(e.start, today));
  const todayCount = todayList.length;
  const weekIso = weekDays.map(isoDay);
  const weekEvents = active.filter((e) => weekIso.includes(isoDay(e.start)));
  const weekHours = weekEvents.reduce((s, e) => s + lenH(e), 0);
  const dayList = byDay.get(sel) ?? [];
  const upcomingCount = active.filter((e) => e.start.getTime() > now).length;
  const highPriorityCount = active.filter((e) => e.priority === "high" && e.start.getTime() >= now).length;

  // today: meetings and focus time (an 8h working day)
  const todayMeetings = todayList.filter(isMeeting).sort(byStart);
  const meetingCount = todayMeetings.length;
  // Overlapping meetings are merged into blocks: 23 follow-ups at 4:00 are
  // one half-hour block, not 23.5 hours or 22 "back-to-back" meetings.
  const meetingBlocks = todayMeetings
    .filter((e) => !e.allDay)
    .reduce<Array<{ start: number; end: number }>>((blocks, e) => {
      const last = blocks[blocks.length - 1];
      const start = e.start.getTime();
      const end = e.end.getTime();
      if (last && start < last.end) last.end = Math.max(last.end, end);
      else blocks.push({ start, end });
      return blocks;
    }, []);
  const totalMeetingHours = meetingBlocks.reduce((s, b) => s + (b.end - b.start) / 3600000, 0);
  // Focus time = free hours inside today's 9–5 working day. Meetings are
  // clipped to that window and overlaps merged, so an evening or overlapping
  // meeting can't push focus time below what is really left.
  const workStart = new Date(today); workStart.setHours(9, 0, 0, 0);
  const workEnd = new Date(today); workEnd.setHours(17, 0, 0, 0);
  const busyInWorkday = todayMeetings
    .filter((e) => !e.allDay)
    .map((e) => [Math.max(e.start.getTime(), workStart.getTime()), Math.min(e.end.getTime(), workEnd.getTime())] as const)
    .filter(([s, e]) => e > s)
    .reduce<{ end: number; ms: number }>((acc, [s, e]) => {
      const from = Math.max(s, acc.end);
      return e > from ? { end: e, ms: acc.ms + (e - from) } : acc;
    }, { end: 0, ms: 0 }).ms / 3600000;
  const focusHours = Math.max(0, WORKDAY_H - busyInWorkday);
  const focusShare = focusHours / WORKDAY_H;

  // this calendar week (Mon–Sun) against the one before
  const thisWeekStart = startOfWeek(today);
  const thisWeekEnd = addDays(thisWeekStart, 7);
  const prevWeekStart = addDays(thisWeekStart, -7);
  const thisWeekEvents = active.filter((e) => e.start >= thisWeekStart && e.start < thisWeekEnd);
  const prevWeekCount = active.filter((e) => e.start >= prevWeekStart && e.start < thisWeekStart).length;
  const weeklyChange = prevWeekCount === 0 ? null : Math.round(((thisWeekEvents.length - prevWeekCount) / prevWeekCount) * 100);
  const weeklyActivity = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(thisWeekStart, i);
    return { label: DAYS[d.getDay()], v: thisWeekEvents.filter((e) => sameDay(e.start, d)).length };
  });
  const todayIndex = (today.getDay() + 6) % 7;
  const weekOf = (id: string) => thisWeekEvents.filter((e) => e.category === id).length;

  // by roofing appointment type, over everything booked
  const fieldIds = eventCategories.filter((c) => c.field).map((c) => c.id);
  const eventTypes = [
    ...eventCategories.filter((c) => c.field).map((c) => ({ name: c.name, color: c.tone, v: active.filter((e) => e.category === c.id).length })),
    { name: "Meetings", color: "var(--blue)", v: active.filter((e) => isMeeting(e) && !fieldIds.includes(e.category)).length },
  ];
  eventTypes.push({ name: "Other", color: "var(--c6)", v: Math.max(0, active.length - eventTypes.reduce((s, t) => s + t.v, 0)) });
  const typed = eventTypes.filter((t) => t.v > 0);

  // back-to-back meetings (≤ 15 min apart), pending RSVPs
  const backToBackCount = meetingBlocks.reduce((count, b, i) => (i > 0 && b.start - meetingBlocks[i - 1].end <= 15 * 60000 ? count + 1 : count), 0);
  const pendingRsvpCount = active.filter((e) => e.start.getTime() > now && e.attendees?.some((a) => a.status === "pending")).length;

  type ScheduleAlert = { id: string; tone: "amber" | "red" | "blue"; icon: string; title: string; message: string };
  const scheduleAlerts: ScheduleAlert[] = [];
  if (backToBackCount > 0) scheduleAlerts.push({ id: "b2b", tone: "amber", icon: "clock", title: "Back-to-Back Meetings", message: `${backToBackCount} consecutive meetings today with no break` });
  if (totalMeetingHours > 5) scheduleAlerts.push({ id: "overload", tone: "red", icon: "info", title: "Meeting Overload", message: `${totalMeetingHours.toFixed(1)}h of meetings — consider declining non-essential ones` });
  if (pendingRsvpCount > 0) scheduleAlerts.push({ id: "rsvp", tone: "blue", icon: "users", title: "Pending RSVPs", message: `${plural(pendingRsvpCount, "event")} awaiting attendee responses` });
  if (highPriorityCount > 0) scheduleAlerts.push({ id: "highpri", tone: "amber", icon: "flag", title: "High Priority", message: `${plural(highPriorityCount, "high-priority event")} coming up` });
  const visibleAlerts = scheduleAlerts.filter((a) => !dismissedAlerts.includes(a.id));

  // the first free hour in today's 9–5 after now
  const nextFreeSlot = (() => {
    for (let h = Math.max(today.getHours() + (today.getMinutes() ? 1 : 0), 9); h < 17; h++) {
      const s = new Date(today);
      s.setHours(h, 0, 0, 0);
      const e = new Date(today);
      e.setHours(h + 1, 0, 0, 0);
      if (!todayList.some((ev) => ev.start < e && ev.end > s)) return { label: ampmShort(`${h}:00`), when: "Today" };
    }
    return { label: "9 AM", when: "Tomorrow" };
  })();

  const suggestions: { icon: string; text: string }[] = [];
  if (focusHours < 2) suggestions.push({ icon: "target", text: "Low focus time today. Block a deep work slot." });
  if (meetingCount > 4) suggestions.push({ icon: "bolt", text: "Heavy meeting day. Schedule a break." });
  if (pendingRsvpCount > 2) suggestions.push({ icon: "users", text: `${pendingRsvpCount} events need RSVPs. Send reminders.` });
  if (thisWeekEvents.length === 0) suggestions.push({ icon: "calendar", text: "Empty week ahead. Book inspections and client visits." });
  if (suggestions.length === 0) suggestions.push({ icon: "checkCircle", text: "Schedule looks balanced. No action needed." });
  const suggestion = suggestions.find((s) => !dismissedSuggestions.includes(s.text));

  // ---------- week/day grid hours: 7 AM – 7 PM, widened to fit what's booked ----------
  const timed = columns.flatMap((d) => (byDay.get(isoDay(d)) ?? []).filter((e) => !e.allDay));
  const h0 = Math.min(H0, ...timed.map((e) => Math.floor(minutesOfDate(e.start) / 60)));
  const h1 = Math.max(H1, ...timed.map((e) => Math.ceil(endMinutes(e) / 60)));
  const hours = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);

  const label =
    view === "week"
      ? `${weekDays[0].getDate()} ${weekDays[0].getMonth() !== weekDays[6].getMonth() ? MONTHS[weekDays[0].getMonth()] : ""} – ${weekDays[6].getDate()} ${MONTHS[weekDays[6].getMonth()]} ${weekDays[6].getFullYear()}`.replace(/\s+/g, " ")
      : view === "day"
        ? `${DAYS_LONG[selDate.getDay()]}, ${selDate.getDate()} ${MONTHS_LONG[selDate.getMonth()]}`
        : view === "agenda"
          ? "Agenda"
          : `${MONTHS_LONG[anchor.getMonth()]} ${anchor.getFullYear()}`;

  // agenda: from today on (or everything, with earlier events shown)
  const fromIso = isoDay(startOfDay(new Date(now)));
  const pastCount = visible.filter((e) => isoDay(e.start) < fromIso).length;
  const agenda = useMemo(() => {
    const groups: { date: string; items: CalendarEvent[] }[] = [];
    visible
      .filter((e) => showPast || isoDay(e.start) >= fromIso)
      .forEach((e) => {
        const k = isoDay(e.start);
        const g = groups[groups.length - 1];
        if (g && g.date === k) g.items.push(e);
        else groups.push({ date: k, items: [e] });
      });
    return groups;
  }, [visible, showPast, fromIso]);

  const nowMin = today.getHours() * 60 + today.getMinutes();

  const kpis: TplTile[] = [
    { id: "today", label: "Today", value: todayCount, icon: "calendar", tone: "var(--accent)", note: nextFreeSlot.when === "Today" ? `Next free ${nextFreeSlot.label}` : today.getHours() >= 16 ? "Workday is over" : "Fully booked today" },
    { id: "inspections", label: "Inspections", value: weekOf("inspection"), icon: "search", tone: "var(--teal)", note: "This week" },
    { id: "installs", label: "Installs", value: weekOf("install"), icon: "home", tone: "var(--amber)", note: "This week" },
    { id: "visits", label: "Client visits & estimates", value: weekOf("client") + weekOf("estimate"), icon: "pin", tone: "var(--green)", note: "This week" },
    { id: "focus", label: "Focus Time", value: `${focusHours.toFixed(1)}h`, icon: "clock", tone: "var(--green)", ring: focusShare, note: `${totalMeetingHours.toFixed(1)}h in meetings` },
  ];

  return (
    <div className="pl-tpl" data-testid="calendar-page">
      <div className={cx("main", "quick", settled && "settled")} style={vars({ "--base": "0ms", "--stagger": NAV_STAGGER })}>
        <div className="cl">
          <PageHead
            eyebrow={meta?.section ?? "Workspace"}
            title={meta?.title ?? "Job Calendar"}
            sub={`${plural(monthCount, "event")} in ${MONTHS_LONG[anchor.getMonth()]} · ${todayCount ? `${todayCount} today` : "nothing booked today"}`}
          >
            <button type="button" className="btn outline" onClick={goToday}>
              <Icon name="target" size={17} /> Today
            </button>
          </PageHead>

          <TplKpis tiles={kpis} />

          {visibleAlerts.length ? (
            <div className="cl-alerts">
              {visibleAlerts.map((a, i) => (
                <div key={a.id} className={cx("cl-alert rv", a.tone)} style={vars({ "--i": i })}>
                  <Icon name={a.icon} size={15} />
                  <strong>{a.title}</strong>
                  <span>{a.message}</span>
                  <button type="button" className="icon-btn sm" onClick={() => setDismissedAlerts((p) => [...p, a.id])} aria-label={`Dismiss ${a.title}`}>
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="cl-page">
            <Card className="cl-main" d={0}>
              <div className="cl-bar rv" style={vars({ "--i": 0 })}>
                <div className="cl-nav">
                  {view !== "agenda" ? (
                    <>
                      <button type="button" className="cl-arrow" onClick={() => step(-1)} aria-label="Previous period">
                        <Icon name="chevLeft" size={17} stroke={2.2} />
                      </button>
                      <button type="button" className="cl-arrow" onClick={() => step(1)} aria-label="Next period">
                        <Icon name="chevRight" size={17} stroke={2.2} />
                      </button>
                    </>
                  ) : null}
                  <h2 key={label} className="cl-label">
                    {label}
                  </h2>
                </div>
                <div className="card-actions">
                  <button
                    ref={filterAnchor}
                    type="button"
                    className={cx("icon-btn sm cl-filter-btn", filterOpen && "on")}
                    onClick={() => setFilterOpen((o) => !o)}
                    aria-label="Calendar filters and settings"
                    aria-haspopup="dialog"
                    aria-expanded={filterOpen}
                    data-tip="Filters"
                  >
                    <Icon name="sliders" size={17} />
                    {filtersOn ? <i className="cl-filter-dot" /> : null}
                  </button>
                  <button type="button" className="icon-btn sm" onClick={fetchCalendarEvents} aria-label="Refresh calendar overview" data-tip="Refresh">
                    <Icon name="refresh" size={17} />
                  </button>
                  <ViewSwitch value={view} onChange={setView} />
                </div>
              </div>
              <Popover open={filterOpen} onClose={() => setFilterOpen(false)} anchor={filterAnchor} align="end" width={320}>
                <div className="cl-filter">
                  <div className="field">
                    <span className="field-label">Search</span>
                    <label className="search-input">
                      <Icon name="search" size={17} />
                      <input aria-label="Filter calendar events" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search events, clients, properties..." />
                    </label>
                  </div>
                  <div className="field">
                    <span className="field-label">Priority</span>
                    <Segmented size="sm" items={PRIORITIES} value={priorityFilter} onChange={setPriorityFilter} label="Priority" />
                  </div>
                  <Field label="Jump to date">
                    <input
                      className="input"
                      type="date"
                      value={sel}
                      onChange={(e) => {
                        if (ISO_RE.test(e.target.value)) pick(e.target.value);
                      }}
                    />
                  </Field>
                  {filtersOn ? (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => {
                        setSearchQuery("");
                        setPriorityFilter("all");
                      }}
                    >
                      <Icon name="close" size={15} /> Clear filters
                    </button>
                  ) : null}
                </div>
              </Popover>

              {isLoading ? (
                <div className="cl-skel rv" style={vars({ "--i": 1 })} aria-busy="true" aria-label="Loading calendar">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span key={i} style={vars({ "--i": i })} />
                  ))}
                </div>
              ) : null}

              {!isLoading && view === "month" ? (
                <div className="cl-month rv" style={vars({ "--i": 1 })}>
                  <div className="cl-mhead">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                  <div key={isoDay(anchor)} className={cx("cl-mgrid", dir > 0 && "from-r", dir < 0 && "from-l")}>
                    {cells.map((d, i) => {
                      const iso = isoDay(d);
                      const list = byDay.get(iso) ?? [];
                      const out = d.getMonth() !== anchor.getMonth();
                      return (
                        <button
                          key={iso}
                          type="button"
                          className={cx("cl-mc", out && "out", iso === todayIso && "today", iso === sel && "on", (d.getDay() === 0 || d.getDay() === 6) && "wkend")}
                          onClick={() => pick(iso)}
                          onDoubleClick={() => canCreate && newOn(iso)}
                          style={vars({ "--j": i })}
                          aria-label={`${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}, ${plural(list.length, "event")}`}
                          aria-pressed={iso === sel}
                        >
                          <span className="cl-num">{d.getDate()}</span>
                          <span className="cl-chips">
                            {list.slice(0, 2).map((e) => (
                              <span key={e.id} className="cl-chip" style={vars({ "--tc": categoryOf(e.category).tone })}>
                                <i />
                                <span>
                                  {e.allDay ? "" : `${ampmShort(hhmm(e.start)).replace(" ", "").toLowerCase()} `}
                                  {e.title}
                                </span>
                              </span>
                            ))}
                            {list.length > 2 ? <em className="cl-more">+{list.length - 2} more</em> : null}
                          </span>
                          {list.length ? (
                            <span className="cl-dots" aria-hidden="true">
                              {list.slice(0, 3).map((e) => (
                                <i key={e.id} style={{ background: categoryOf(e.category).tone }} />
                              ))}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="cl-hint">
                    <Icon name="info" size={14} /> {canCreate ? "Double-click a day to book an inspection or visit there." : "Pick a day to see what's booked."}
                  </p>
                </div>
              ) : null}

              {!isLoading && (view === "week" || view === "day") ? (
                <div className="cl-week-wrap rv" style={vars({ "--i": 1 })}>
                  <div key={`${view}-${isoDay(columns[0])}`} className={cx("cl-week", view === "day" && "is-day", dir > 0 && "from-r", dir < 0 && "from-l")}>
                    <div className="cl-whead">
                      <span />
                      {columns.map((d) => {
                        const iso = isoDay(d);
                        const allDay = (byDay.get(iso) ?? []).filter((e) => e.allDay);
                        return (
                          <div key={iso} className="cl-allday-col">
                            <button type="button" className={cx("cl-wd", iso === sel && "on", iso === todayIso && "today")} onClick={() => setSel(iso)} aria-pressed={iso === sel}>
                              <small>{DAYS[d.getDay()]}</small>
                              <strong>{d.getDate()}</strong>
                            </button>
                            {allDay.length ? (
                              <span className="cl-allday">
                                {allDay.map((e) => (
                                  <button key={e.id} type="button" className="cl-chip" style={vars({ "--tc": categoryOf(e.category).tone })} onClick={() => rowActions.open(e)} title={`${e.title} · All day`}>
                                    <i />
                                    <span>{e.title}</span>
                                  </button>
                                ))}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    <div className="cl-wbody" style={vars({ "--rows": h1 - h0, "--row": `${ROW}px` })}>
                      <div className="cl-gutter" aria-hidden="true">
                        {hours.map((h) => (
                          <span key={h} style={{ top: (h - h0) * ROW }}>
                            {ampmShort(`${h % 24}:00`)}
                          </span>
                        ))}
                      </div>
                      {columns.map((d) => {
                        const iso = isoDay(d);
                        const laneCap = narrowGrid ? (view === "day" ? 2 : 1) : Infinity;
                        const { shown: list, more } = capLanes(layout((byDay.get(iso) ?? []).filter((e) => !e.allDay)), laneCap);
                        return (
                          <div
                            key={iso}
                            className={cx("cl-wcol", iso === todayIso && "today", iso === sel && "on")}
                            onDoubleClick={(ev) => ev.target === ev.currentTarget && canCreate && newOn(iso)}
                          >
                            {list.map(({ e, lane, lanes }, k) => {
                              const s = Math.max(minutesOfDate(e.start), h0 * 60);
                              const en = Math.min(endMinutes(e), h1 * 60);
                              return (
                                <button
                                  key={e.id}
                                  type="button"
                                  className={cx("cl-wev", en - s <= 35 && "short")}
                                  style={vars({
                                    top: ((s - h0 * 60) / 60) * ROW,
                                    height: Math.max(22, ((en - s) / 60) * ROW - 4),
                                    left: `calc(${(lane / lanes) * 100}% + 3px)`,
                                    width: `calc(${100 / lanes}% - 6px)`,
                                    "--tc": categoryOf(e.category).tone,
                                    "--k": k,
                                  })}
                                  onClick={() => {
                                    setSel(iso);
                                    rowActions.open(e);
                                  }}
                                  title={`${e.title} · ${timeRange(e)}`}
                                >
                                  <strong>{e.title}</strong>
                                  <small>
                                    {ampm(hhmm(e.start))} – {sameDay(e.start, e.end) ? ampm(hhmm(e.end)) : "12:00 AM"}
                                    {view === "day" && e.property ? ` · ${e.property}` : ""}
                                  </small>
                                </button>
                              );
                            })}
                            {more.map((m) => {
                              const top = Math.max(m.top, h0 * 60);
                              if (top >= h1 * 60) return null;
                              return (
                                <button
                                  key={`more-${m.top}`}
                                  type="button"
                                  className="cl-wmore touch-exempt"
                                  style={{ top: ((top - h0 * 60) / 60) * ROW + 4 }}
                                  onClick={() => {
                                    setSel(iso);
                                    setView("day");
                                  }}
                                  aria-label={`${m.count} more event${m.count === 1 ? "" : "s"} at this time, open the day`}
                                >
                                  +{m.count}
                                </button>
                              );
                            })}
                            {iso === todayIso && nowMin > h0 * 60 && nowMin < h1 * 60 ? <i className="cl-now" style={{ top: ((nowMin - h0 * 60) / 60) * ROW }} data-time={hhmm(today)} /> : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}

              {!isLoading && view === "agenda" ? (
                <div className="cl-agenda rv" style={vars({ "--i": 1 })}>
                  {agenda.length ? (
                    agenda.map((g, gi) => {
                      const d = fromIsoDay(g.date);
                      const rel = g.date === todayIso ? "Today" : sameDay(d, addDays(today, 1)) ? "Tomorrow" : DAYS_LONG[d.getDay()];
                      return (
                        <section key={g.date} className={cx("cl-agroup", g.date === todayIso && "today")} style={vars({ "--i": gi })}>
                          <button type="button" className="cl-adate" onClick={() => pick(g.date)}>
                            <strong>{d.getDate()}</strong>
                            <small>
                              {MONTHS[d.getMonth()]}
                              {d.getFullYear() !== today.getFullYear() ? ` ${d.getFullYear()}` : ""} · {rel}
                            </small>
                          </button>
                          <div className="cl-alist">
                            {g.items.map((e, i) => (
                              <EventRow key={e.id} e={e} i={i} actions={rowActions} heading />
                            ))}
                          </div>
                        </section>
                      );
                    })
                  ) : (
                    <Empty
                      icon="calendar"
                      title={query || priorityFilter !== "all" ? "No events to display" : "Nothing coming up"}
                      body={query || priorityFilter !== "all" ? "Try adjusting your filters" : "Book an inspection, install or client visit and it will show up here."}
                      action={
                        canCreate ? (
                          <button type="button" className="btn sm accent" onClick={() => newOn(todayIso)}>
                            Add Event
                          </button>
                        ) : null
                      }
                    />
                  )}
                  {pastCount ? (
                    <button type="button" className="link-btn cl-agenda-more" onClick={() => setShowPast((v) => !v)}>
                      <Icon name={showPast ? "chevUp" : "chevDown"} size={14} /> {showPast ? "Hide earlier events" : `Show ${plural(pastCount, "earlier event")}`}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </Card>

            <aside className="cl-side">
              <Card className="cl-day" d={80}>
                <CardHead
                  title={`${DAYS_LONG[selDate.getDay()]}, ${selDate.getDate()} ${MONTHS_LONG[selDate.getMonth()]}`}
                  sub={sel === todayIso ? `Today · ${plural(dayList.length, "event")}` : plural(dayList.length, "event")}
                >
                  {canCreate ? (
                    <button type="button" className="icon-btn sm on" onClick={() => newOn(sel)} aria-label="Add event on this day" data-tip="Add event">
                      <Icon name="plus" size={17} stroke={2.4} />
                    </button>
                  ) : null}
                </CardHead>
                <div key={sel} className="cl-daylist">
                  {dayList.length ? (
                    dayList.map((e, i) => <EventRow key={e.id} e={e} i={i} actions={rowActions} />)
                  ) : (
                    <div className="cl-free">
                      <span>
                        <Icon name="sparkle" size={18} />
                      </span>
                      <p>
                        <strong>A free day</strong>
                        No inspections or visits booked — room for a site visit.
                      </p>
                    </div>
                  )}
                </div>
              </Card>

              <Card className="cl-stats" d={160}>
                <CardHead title="This week" sub={`${weekDays[0].getDate()} ${MONTHS[weekDays[0].getMonth()]} – ${weekDays[6].getDate()} ${MONTHS[weekDays[6].getMonth()]}`} />
                <div className="cl-stats-body rv" style={vars({ "--i": 1 })}>
                  <Ring value={weekHours / WEEK_TARGET_H} size={104} stroke={10}>
                    <span className="cl-ring-txt">
                      <strong>
                        <CountUp value={weekHours} format={(n: number) => `${n.toFixed(1)}h`} duration={900} />
                      </strong>
                      <small>booked</small>
                    </span>
                  </Ring>
                  <ul>
                    <li>
                      <small>Events</small>
                      <strong>
                        <CountUp value={weekEvents.length} duration={800} />
                      </strong>
                    </li>
                    <li>
                      <small>Upcoming</small>
                      <strong>{upcomingCount}</strong>
                    </li>
                    <li>
                      <small>High priority</small>
                      <strong>{highPriorityCount}</strong>
                    </li>
                  </ul>
                </div>
                <div className="cl-split rv" style={vars({ "--i": 2 })}>
                  {eventCategories.map((t) => {
                    const n = weekEvents.filter((e) => categoryOf(e.category).id === t.id).length;
                    return n ? <i key={t.id} style={{ flex: n, background: t.tone }} data-tip={`${t.name} · ${n}`} /> : null;
                  })}
                  {!weekEvents.length ? <i style={{ flex: 1, background: "var(--soft-2)" }} /> : null}
                </div>
              </Card>

              <Card className="cl-stats" d={200}>
                <CardHead title="Focus Time" sub={`${plural(todayList.length, "event")} today · ${plural(meetingCount, "meeting")}`} />
                <div className="cl-stats-body rv" style={vars({ "--i": 1 })}>
                  <Ring value={focusShare} size={104} stroke={10} color="var(--green)">
                    <span className="cl-ring-txt">
                      <strong>{Math.round(focusShare * 100)}%</strong>
                      <small>{focusShare >= 0.7 ? "Balanced" : "Busy"}</small>
                    </span>
                  </Ring>
                  <ul>
                    <li>
                      <small>Available</small>
                      <strong>
                        {focusHours.toFixed(1)}h / {WORKDAY_H}h
                      </strong>
                    </li>
                    <li>
                      <small>Next Free Slot</small>
                      <strong>
                        {nextFreeSlot.label} · {nextFreeSlot.when}
                      </strong>
                    </li>
                  </ul>
                </div>
                <div className="cl-split rv" style={vars({ "--i": 2 })}>
                  {focusHours > 0 ? <i style={{ flex: focusHours, background: "var(--green)" }} data-tip={`Focus · ${focusHours.toFixed(1)}h`} /> : null}
                  {totalMeetingHours > 0 ? <i style={{ flex: totalMeetingHours, background: "var(--accent)" }} data-tip={`Meetings · ${totalMeetingHours.toFixed(1)}h`} /> : null}
                </div>
              </Card>

              <Card className="cl-types" d={240}>
                <CardHead title="Calendars" sub="Show or hide appointment types" />
                <ul>
                  {eventCategories.map((t, i) => {
                    const on = !hidden.includes(t.id);
                    return (
                      <li key={t.id} className={cx("rv", !on && "off")} style={vars({ "--i": i + 1, "--tc": t.tone })}>
                        <span className="cl-type-ic">
                          <Icon name={t.icon} size={16} />
                        </span>
                        <span className="cl-type-txt">
                          <strong>{t.name}</strong>
                          <small>{plural(active.filter((e) => categoryOf(e.category).id === t.id).length, "event")}</small>
                        </span>
                        <Toggle size="sm" on={on} onChange={(v: boolean) => setHidden((h) => (v ? h.filter((x) => x !== t.id) : [...h, t.id]))} label={`Show ${t.name} events`} />
                      </li>
                    );
                  })}
                </ul>
              </Card>

              {suggestion ? (
                <Card className="cl-insights" d={300}>
                  <CardHead title="Suggestions" sub="Based on today's schedule">
                    <button type="button" className="icon-btn sm" aria-label="Dismiss suggestion" onClick={() => setDismissedSuggestions((c) => [...c, suggestion.text])}>
                      <Icon name="close" size={15} />
                    </button>
                  </CardHead>
                  <div className="cl-suggest rv" style={vars({ "--i": 1 })}>
                    <span>
                      <Icon name={suggestion.icon} size={15} /> {suggestion.text}
                    </span>
                    <div className="cl-suggest-actions">
                      {canCreate ? (
                        <button type="button" className="btn accent sm" onClick={() => newOn(sel)}>
                          <Icon name="plus" size={15} stroke={2.4} /> Add Event
                        </button>
                      ) : null}
                      <button type="button" className="btn outline sm" onClick={() => setView("agenda")}>
                        View Agenda
                      </button>
                    </div>
                  </div>
                </Card>
              ) : null}
            </aside>
          </div>

          <div className="an-row r2">
            <Card className="cl-activity" d={340}>
              <CardHead title="Weekly Activity" sub={`${plural(thisWeekEvents.length, "event")} this week`}>
                {weeklyChange !== null ? <Delta value={weeklyChange} /> : null}
              </CardHead>
              <div className="rv" style={vars({ "--i": 1 })}>
                {thisWeekEvents.length ? (
                  <Bars data={weeklyActivity} height={200} highlight={todayIndex} format={(v: number) => plural(v, "event")} />
                ) : (
                  <Empty icon="chart" title="A quiet week" body="No inspections, installs or visits booked this week yet." />
                )}
              </div>
            </Card>
            <Card className="cl-bytype" d={400}>
              <CardHead title="Events By Type" sub="Everything on this calendar" />
              {typed.length ? (
                <div className="ind-body">
                  <Donut data={typed} colors={typed.map((t) => t.color)} size={186} stroke={24} active={typeHover} onActive={setTypeHover}>
                    <span key={typeHover ?? "all"} className="ind-center">
                      <small>{typeHover != null ? typed[typeHover].name : "Total"}</small>
                      <strong>{typeHover != null ? typed[typeHover].v : active.length}</strong>
                      <em>{typeHover != null ? `${Math.round((typed[typeHover].v / active.length) * 100)}% of all` : plural(typed.length, "type")}</em>
                    </span>
                  </Donut>
                  <ul className="ind-legend">
                    {typed.map((t, i) => (
                      <li
                        key={t.name}
                        className={cx(typeHover === i && "on", typeHover != null && typeHover !== i && "dim")}
                        onMouseEnter={() => setTypeHover(i)}
                        onMouseLeave={() => setTypeHover(null)}
                        style={vars({ "--i": i })}
                      >
                        <i className="sw" style={{ background: t.color }} />
                        <span>{t.name}</span>
                        <b>
                          {t.v} ({Math.round((t.v / active.length) * 100)}%)
                        </b>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <Empty icon="pie" title="No events yet" body="Types show up here once something is booked." />
              )}
            </Card>
          </div>
        </div>
      </div>

      {formMounted ? (
        <EventFormModal
          key={formKey}
          open={isFormOpen}
          onClose={() => setIsFormOpen(false)}
          event={formEvent}
          selectedDate={formDate}
          initialCategory={newEventCategory}
          events={events}
          onSubmit={(data) => (formEvent ? handleEditEvent(data, formEvent) : handleAddEvent(data))}
        />
      ) : null}

      {detailsMounted && currentEvent ? (
        <EventDrawer
          open={isDetailsOpen}
          onClose={() => setIsDetailsOpen(false)}
          event={currentEvent}
          onEdit={() => {
            setIsDetailsOpen(false);
            openEdit(currentEvent);
          }}
          onReschedule={() => canEditEvent(currentEvent) && setIsRescheduleOpen(true)}
          onDelete={() => canDeleteEvent(currentEvent) && setIsDeleteAlertOpen(true)}
          canEdit={canEditEvent(currentEvent)}
          canDelete={canDeleteEvent(currentEvent)}
        />
      ) : null}

      {rescheduleMounted && currentEvent ? (
        <RescheduleModal
          key={currentEvent.id}
          open={isRescheduleOpen}
          onClose={() => setIsRescheduleOpen(false)}
          event={currentEvent}
          onSave={(start, end) => handleEditEvent({ start, end }, currentEvent)}
        />
      ) : null}

      {deleteMounted ? (
        <Modal
          open={isDeleteAlertOpen}
          onClose={() => setIsDeleteAlertOpen(false)}
          title="Delete Event"
          sub={`Are you sure you want to delete "${currentEvent?.title ?? ""}"? This action cannot be undone.`}
          icon="trash"
          width={440}
          footer={
            <>
              <button type="button" className="btn ghost" onClick={() => setIsDeleteAlertOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn danger" onClick={handleDeleteEvent}>
                <Icon name="trash" size={17} /> Delete
              </button>
            </>
          }
        />
      ) : null}
    </div>
  );
};

export default CalendarPage;
