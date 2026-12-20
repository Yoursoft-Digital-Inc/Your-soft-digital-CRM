// Roofing dashboard in the Planora template layout (template Dashboard.jsx):
// hero + board strip, KPI ribbon, card rows. Data, permissions, demo data and
// routes are the roofing CRM's own; the roofing touch is the house artwork on
// job cards, the roofing illustration boards and the roofing pipeline.
import { Children, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchDashboardData, type DashboardAccessOptions, type DashboardClient, type DashboardInspection, type DashboardInvoice, type DashboardLead, type DashboardPayload, type DashboardProject, type DashboardQuote } from "@/features/dashboard";
import { deleteNotification, getNotifications, markAllAsRead, markNotificationAsRead } from "@/features/notifications";
import { getSharedTaskList, updateTaskStatus } from "@/features/tasks";
import { getCalendarEvents } from "@/features/calendar";
import { DEMO_COMPANY, demoCalendarEvents, demoDashboardMetrics, demoEstimates, demoInvoices, demoTasks, initialDemoClients, initialDemoJobs, initialDemoLeads } from "@/features/demo/demo-data";
import { isDemoPath } from "@/features/demo/DemoContext";
import { useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { useToast } from "@/hooks/use-toast";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { Card, Empty } from "@/components/planora/tpl/ui";
import { DAYS, MONTHS, addDays, cx, hueOf, sameDay, startOfDay, usd } from "@/components/planora/tpl/format";
import { Boards, Hero, KpiRow } from "./dashboard/Top";
import { AssignmentsCard, CalendarCard, GoalCards, NotificationsCard, TodayTasks } from "./dashboard/Widgets";
import { LeadSourcesCard, RevenueCard } from "./dashboard/Graphs";
import { PipelineSection } from "./dashboard/Extras";
import { ActiveJobsSection, QueueCard, type RoofJob } from "./dashboard/Roofing";
import { changePct, mapEvent, mapNote, mapTask, perDay, perMonth, perWeek, type DashEvent, type DashNote, type DashTask, type Person } from "./dashboard/model";
import "./dashboard/dashboard.css";

type JobStatus = "on-track" | "at-risk" | "delayed" | "completed";
type Job = RoofJob & { status: JobStatus; started: Date | null };
type Client = { id: string; name: string; phone: string; email: string; detail: string };
type Estimate = { id: string; number: string; client: string; amount: number; status: string; validUntil: string; created: Date | null };
type Inspection = { id: string; client: string; address: string; time: string; date: string; at: Date | null };
type Payment = { id: string; number: string; client: string; amount: number; dueDate: string; overdue: boolean };
type Lead = { id: string; name: string; status: string; source: string; value: number; created: Date | null; updated: Date | null };
type Paid = { amount: number; date: Date };
type ViewData = { projectsCount: number; jobs: Job[]; clients: Client[]; estimates: Estimate[]; inspections: Inspection[]; payments: Payment[]; leads: Lead[]; paid: Paid[]; pendingTotal?: number; pendingCount?: number };

const number = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const toDate = (value?: string | null) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
const date = (value?: string | null, fallback = "Pending") => {
  const d = toDate(value);
  return d ? new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric" }).format(d) : fallback;
};
const time = (value?: string | null) => {
  const d = toDate(value);
  return d ? new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit" }).format(d) : "Time pending";
};
const entityName = (value?: { companyName?: string; firstName?: string; lastName?: string } | null) =>
  value?.companyName?.trim() || [value?.firstName, value?.lastName].filter(Boolean).join(" ") || "Unassigned client";
const jobStatus = (raw: string): Pick<Job, "status" | "statusLabel"> => {
  const value = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (["COMPLETED", "DONE", "CLOSED"].includes(value)) return { status: "completed", statusLabel: "Completed" };
  if (["DELAYED", "BLOCKED", "CANCELLED"].includes(value)) return { status: "delayed", statusLabel: "Delayed" };
  if (["AT_RISK", "ON_HOLD", "OVERDUE"].includes(value)) return { status: "at-risk", statusLabel: "At Risk" };
  return { status: "on-track", statusLabel: "On Track" };
};
type DashboardJob = DashboardProject & { clientName?: string | null; customerName?: string | null; jobSiteAddress?: string | null; jobSiteCity?: string | null; jobSiteState?: string | null; location?: string | null; client?: DashboardProject["client"] & { clientName?: string | null } };
const projectView = (project: DashboardJob): Job => ({
  id: project.id,
  name: project.name || "Untitled roofing job",
  client: project.client?.clientName?.trim() || project.clientName?.trim() || project.customerName?.trim() || entityName(project.client),
  address: [project.jobSiteAddress, project.jobSiteCity, project.jobSiteState].filter(Boolean).join(", ") || project.location || "Address pending",
  // The job's value is its contract value; budget is only a fallback.
  value: number(project.contractValue) || number(project.budget),
  crew: project.members?.map((m) => [m.employee?.firstName, m.employee?.lastName].filter(Boolean).join(" ")).filter(Boolean).join(", ") || "Assign crew",
  deadline: date(project.endDate),
  category: "Roofing project",
  started: toDate(project.startDate),
  ...jobStatus(project.status || ""),
});
const clientView = (client: DashboardClient, index: number): Client => ({
  id: String(client.id ?? client.Id ?? index),
  name: client.clientName || client.ClientName || client.name || client.Name || client.primaryContactName || "Unnamed client",
  phone: client.primaryPhone || client.primaryContactPhone || client.directPhone || client.phone || client.mobile || client.contactNo || "",
  email: client.primaryEmail || client.email || client.contactEmail || "",
  detail: (client.lastInteractionDate || client.lastContacted || client.updatedAt || client.createdAt) ? `Last contacted ${date(client.lastInteractionDate || client.lastContacted || client.updatedAt || client.createdAt)}` : "Newly added client",
});
const estimateView = (quote: DashboardQuote): Estimate => ({ id: quote.id, number: quote.quoteNumber || "Draft estimate", client: quote.client?.clientName || entityName(quote.lead), amount: number(quote.total), status: quote.status || "Draft", validUntil: date(quote.validUntil), created: toDate(quote.sentAt || quote.createdAt) });
const inspectionView = (row: DashboardInspection): Inspection => ({
  id: row.id,
  client: row.client?.clientName || row.client?.companyName || entityName(row.lead),
  address: [row.client?.streetAddress || row.lead?.propertyAddress, row.client?.city || row.lead?.city, row.client?.province || row.lead?.state].filter(Boolean).join(", ") || "Address pending",
  time: time(row.inspectionDate),
  date: date(row.inspectionDate),
  at: toDate(row.inspectionDate),
});
type DashboardPaymentInvoice = DashboardInvoice & { client?: DashboardInvoice["client"] & { clientName?: string | null } };
const paymentView = (invoice: DashboardPaymentInvoice): Payment => {
  const due = toDate(invoice.dueDate);
  return { id: invoice.id, number: invoice.invoiceNumber || "Invoice", client: invoice.client?.clientName?.trim() || entityName(invoice.client), amount: number(invoice.amountDue || invoice.total), dueDate: date(invoice.dueDate), overdue: Boolean(due && due.getTime() < Date.now()) };
};
const leadView = (lead: DashboardLead): Lead => ({
  id: lead.id,
  name: lead.companyName?.trim() || [lead.firstName, lead.lastName].filter(Boolean).join(" ") || "Unnamed lead",
  status: String(lead.status || "NEW").toUpperCase(),
  source: lead.leadSource?.name?.trim() || "Other",
  value: number(lead.potentialValue),
  created: toDate(lead.createdAt),
  updated: toDate(lead.updatedAt),
});
const CLOSED = ["PAID", "VOID", "CANCELLED"];
const toView = (payload: DashboardPayload, access: DashboardAccessOptions): ViewData => ({
  projectsCount: access.canViewProjects ? payload.projectsCount || payload.projects.length : 0,
  jobs: access.canViewProjects ? payload.projects.map(projectView) : [],
  clients: access.canViewClients ? payload.clients.map(clientView) : [],
  estimates: access.canViewQuotes ? payload.quotes.map(estimateView) : [],
  inspections: access.canViewInspections ? payload.inspections.map(inspectionView) : [],
  // Unsent drafts are not money the customer owes yet (QA #123).
  // Open invoices come from the server across all invoices, not the newest 20.
  payments: !access.canViewInvoices ? [] : payload.pendingPayments
    ? payload.pendingPayments.invoices.map(paymentView)
    : payload.invoices.filter((i) => !CLOSED.includes(String(i.status).toUpperCase()) && String(i.status).toUpperCase() !== "DRAFT").map(paymentView),
  pendingTotal: access.canViewInvoices && payload.pendingPayments ? payload.pendingPayments.total : undefined,
  pendingCount: access.canViewInvoices && payload.pendingPayments ? payload.pendingPayments.count : undefined,
  leads: access.canViewLeads ? (payload.leads ?? []).map(leadView) : [],
  // Revenue (paid): payments received per day from the server's shared
  // revenue helper (#119); the invoice list is only a fallback.
  paid: !access.canViewInvoices ? [] : payload.paidRevenue
    ? payload.paidRevenue.daily.map((point) => ({ amount: point.revenue, date: new Date(`${point.date}T12:00:00`) }))
    : payload.invoices.flatMap((i) => {
        const when = String(i.status).toUpperCase() === "PAID" ? toDate(i.paidAt) : null;
        return when ? [{ amount: number(i.total), date: when }] : [];
      }),
});

/* Demo dates are placed relative to today so the cards always have something current to show. */
const daysAgo = (n: number, hour = 10) => {
  const d = addDays(startOfDay(new Date()), -n);
  d.setHours(hour);
  return d;
};
const demoView = (): ViewData => ({
  projectsCount: 11,
  jobs: initialDemoJobs.map((job, index) => ({ id: job.id, name: job.title, client: job.client, address: ["Toronto, ON", "Mississauga, ON", "Brampton, ON", "Oakville, ON"][index], value: job.value, crew: job.crew, deadline: job.due, category: job.stage, started: daysAgo(index * 9 + 3), status: index === 0 ? "at-risk" : index === 2 ? "completed" : "on-track", statusLabel: index === 0 ? "At Risk" : index === 2 ? "Completed" : "On Track" })),
  clients: initialDemoClients.map((client) => ({ id: client.id, name: client.name, email: client.contact, phone: "", detail: "Newly added client" })),
  estimates: demoEstimates.map((item, index) => ({ id: item.id, number: item.id, client: item.client, amount: item.amount, status: item.status, validUntil: "Sep 2, 2026", created: daysAgo(index * 5 + 1) })),
  inspections: [
    { id: "inspection-johnson", client: "Sarah Johnson", address: "Toronto, ON", time: "2:00 PM", date: "Aug 27, 2026", at: daysAgo(0, 14) },
    { id: "inspection-wilson", client: "Wilson Property Group", address: "Oakville, ON", time: "10:30 AM", date: "Sep 2, 2026", at: daysAgo(-1, 10) },
    { id: "inspection-northview", client: "Northview Plaza Management", address: "Mississauga, ON", time: "9:00 AM", date: "Sep 4, 2026", at: daysAgo(-2, 9) },
    { id: "inspection-patel", client: "Patel Family Homes", address: "Brampton, ON", time: "3:30 PM", date: "Sep 5, 2026", at: daysAgo(-3, 15) },
  ],
  payments: demoInvoices.filter((i) => i.status !== "Paid").map((i, index) => ({ id: i.id, number: i.id, client: i.client, amount: i.amount, dueDate: index ? "Aug 20, 2026" : "Sep 15, 2026", overdue: index > 0 })),
  leads: initialDemoLeads.map((lead, index) => ({ id: lead.id, name: lead.name, status: lead.status === "Estimate Sent" ? "PROPOSAL" : lead.status === "Inspection" ? "QUALIFIED" : "NEW", source: lead.source, value: lead.value, created: daysAgo(index * 2), updated: daysAgo(index) })),
  paid: [2850, 4100, 6900, 3250, 9800, 5400, 7200, 12960, 3900, 6100].map((amount, i) => ({ amount, date: daysAgo(i * 3 + 1) })),
});
const demoTaskRows = (): DashTask[] =>
  demoTasks.map((task, i) => ({ id: task.id, title: task.title, status: "todo", priority: i === 0 ? "high" : "medium", due: task.due === "Today" ? daysAgo(0, 17) : daysAgo(-1, 17), created: daysAgo(2), assignee: { id: task.owner, name: task.owner, hue: hueOf(task.owner) }, tags: ["Roofing"], attachments: 0, comments: 0, estimate: null, progress: 0 }));
const demoEventRows = (): DashEvent[] =>
  demoCalendarEvents.map((event, i) => ({ id: event.id, title: event.title, start: daysAgo(-i, [14, 10, 9][i] ?? 9), end: null, kind: i === 2 ? "call" : "meeting", location: event.location, link: "", attendees: [event.owner], path: "/calendar" }));
const demoNotes = (): DashNote[] => [
  { id: "demo-1", title: "Inspection due tomorrow", message: "Johnson Residence at 2:00 PM", type: "inspection", unread: true, time: Date.now() - 20 * 60e3, link: "/inspections" },
  { id: "demo-2", title: "Invoice follow-up", message: "Northview Plaza payment is overdue", type: "invoice", unread: true, time: Date.now() - 3 * 3600e3, link: "/invoice" },
];

/* Roofing lead pipeline: the lead statuses the Sales Pipeline board uses. */
const PIPE_STAGES = [
  { id: "new", title: "New", statuses: ["NEW"], color: "var(--blue)" },
  { id: "contacted", title: "Contacted", statuses: ["CONTACTED"], color: "var(--accent)" },
  { id: "qualified", title: "Qualified", statuses: ["QUALIFIED"], color: "var(--teal)" },
  { id: "estimate", title: "Estimate sent", statuses: ["PROPOSAL", "NEGOTIATION"], color: "var(--amber)" },
  { id: "won", title: "Won", statuses: ["WON"], color: "var(--green)" },
];

/** A template `.dash-row`; when permissions hide some of its cards the rest share the row. */
function DashRow({ className, expected, children }: { className: string; expected: number; children: ReactNode }) {
  const items = Children.toArray(children);
  if (!items.length) return null;
  return <div className={cx("dash-row", className, items.length < expected && `n${items.length}`)}>{items}</div>;
}
const sumBetween = (points: Paid[], from: Date, to: Date) => points.reduce((total, p) => (p.date >= from && p.date < to ? total + p.amount : total), 0);

export default function Index() {
  const profile = useWorkspaceProfile();
  const navigate = useNavigate(), location = useLocation(), { toast } = useToast(), { branding } = useWorkspaceBranding();
  const demoMode = isDemoPath(location.pathname);
  const route = useCallback((path: string) => (demoMode ? (path === "/dashboard" ? "/demo" : `/demo${path}`) : path), [demoMode]);
  const go = useCallback((path: string) => navigate(route(path)), [navigate, route]);
  const canViewProjects = useCanPerformAction("projects") || demoMode;
  const canViewClients = useCanPerformAction("clients") || demoMode;
  const canViewQuotes = useCanPerformAction("quotes") || demoMode;
  const canViewInvoices = useCanPerformAction("invoices") || demoMode;
  const canViewLeads = useCanPerformAction("leads") || demoMode;
  const canViewInspections = canViewLeads;
  const canViewTasks = useCanPerformAction("tasks") || demoMode;
  const canViewCalendar = useCanPerformAction("calendar") || demoMode;
  const canViewNotifications = useCanPerformAction("notifications") || demoMode;
  const canCreateProjects = useCanPerformAction("projects", "create") || demoMode;
  const canUpdateProjects = useCanPerformAction("projects", "update") || demoMode;
  const canCreateClients = useCanPerformAction("clients", "create") || demoMode;
  const canCreateQuotes = (useCanPerformAction("quotes", "create") || demoMode) && canViewQuotes;
  const canCreateLeads = useCanPerformAction("leads", "create") || demoMode;
  const canCreateInspections = canCreateLeads;
  const canCreateTasks = useCanPerformAction("tasks", "create") || demoMode;
  const canUpdateTasks = useCanPerformAction("tasks", "update") || demoMode;
  const canCreateEvents = useCanPerformAction("calendar", "create") || demoMode;
  const canEmailClients = useCanPerformAction("emails", "send") || demoMode;
  const access = useMemo<DashboardAccessOptions>(() => ({
    canViewProjects, canViewClients, canViewQuotes, canViewInvoices, canViewInspections, canViewLeads,
    canViewTasks: false,
  }), [canViewProjects, canViewClients, canViewQuotes, canViewInvoices, canViewInspections, canViewLeads]);

  const [data, setData] = useState<ViewData | null>(null);
  const [notes, setNotes] = useState<DashNote[]>([]);
  const [tasks, setTasks] = useState<DashTask[]>([]);
  const [events, setEvents] = useState<DashEvent[]>([]);
  const [loadError, setLoadError] = useState(false), [notificationError, setNotificationError] = useState(false), [retryCount, setRetryCount] = useState(0);
  const [priority, setPriority] = useState("all");

  // Shell top bar: "Create Roofing Job" and the job priority filter.
  useEffect(() => {
    const createJob = () => navigate(route("/projects/add"));
    const changePriority = (event: Event) => setPriority((event as CustomEvent<string>).detail || "all");
    window.addEventListener("zodo:dashboard-create", createJob);
    window.addEventListener("zodo:dashboard-priority", changePriority);
    return () => {
      window.removeEventListener("zodo:dashboard-create", createJob);
      window.removeEventListener("zodo:dashboard-priority", changePriority);
    };
  }, [navigate, route]);

  useEffect(() => {
    setLoadError(false);
    if (demoMode) { setData(demoView()); return; }
    let cancelled = false;
    setData(null);
    fetchDashboardData(access).then((payload) => { if (!cancelled) setData(toView(payload, access)); }).catch((error) => {
      console.error("Failed to load dashboard", error);
      if (!cancelled) setLoadError(true);
    });
    return () => { cancelled = true; };
  }, [demoMode, access, retryCount]);

  useEffect(() => {
    setNotificationError(false);
    setNotes([]);
    if (demoMode) { setNotes(demoNotes()); return; }
    if (!canViewNotifications) return;
    let cancelled = false;
    getNotifications({ limit: 20 }).then((rows) => { if (!cancelled) setNotes(rows.map(mapNote)); }).catch(() => { if (!cancelled) setNotificationError(true); });
    return () => { cancelled = true; };
  }, [demoMode, canViewNotifications]);

  useEffect(() => {
    setTasks([]);
    setEvents([]);
    if (demoMode) { setTasks(demoTaskRows()); setEvents(demoEventRows()); return; }
    let cancelled = false;
    if (canViewTasks) getSharedTaskList().then((rows) => { if (!cancelled) setTasks(rows.map(mapTask)); }).catch(() => undefined);
    if (canViewCalendar) getCalendarEvents({ limit: 200 }).then((rows) => { if (!cancelled) setEvents(rows.map(mapEvent).filter(Boolean) as DashEvent[]); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [demoMode, canViewTasks, canViewCalendar]);

  const openTask = useCallback((task: DashTask) => go(`/tasks?taskId=${encodeURIComponent(task.id)}`), [go]);
  const toggleTask = useCallback(async (task: DashTask) => {
    if (!canUpdateTasks) { openTask(task); return; }
    const next: DashTask["status"] = task.status === "done" ? "todo" : "done";
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status: next, progress: next === "done" ? 100 : 0 } : t)));
    if (demoMode) return;
    try {
      await updateTaskStatus(task.id, next === "done" ? "DONE" : "TODO");
    } catch {
      setTasks((list) => list.map((t) => (t.id === task.id ? task : t)));
      toast({ title: "Task could not update", description: "Please try again.", variant: "destructive" });
    }
  }, [canUpdateTasks, demoMode, openTask, toast]);
  const readNote = useCallback((note: DashNote) => {
    setNotes((list) => list.map((item) => (item.id === note.id ? { ...item, unread: false } : item)));
    if (!demoMode) markNotificationAsRead(note.id).catch(() => undefined);
  }, [demoMode]);
  const removeNote = useCallback(async (note: DashNote) => {
    setNotes((list) => list.filter((item) => item.id !== note.id));
    if (demoMode) return;
    try {
      await deleteNotification(note.id);
      toast({ title: "Notification deleted", description: note.title });
    } catch {
      setNotes((list) => [note, ...list]);
      toast({ title: "Notification could not be deleted", variant: "destructive" });
    }
  }, [demoMode, toast]);
  const clearNotes = useCallback(async () => {
    const saved = notes;
    setNotes((list) => list.map((item) => ({ ...item, unread: false })));
    if (demoMode) return;
    try {
      await markAllAsRead();
      toast({ title: "Notifications updated", description: "All notifications are marked as read." });
    } catch {
      setNotes(saved);
      toast({ title: "Notifications could not update", description: "Please try again.", variant: "destructive" });
    }
  }, [demoMode, notes, toast]);
  const openNote = useCallback((note: DashNote) => {
    if (note.unread) readNote(note);
    if (/^https?:\/\//i.test(note.link)) window.open(note.link, "_blank", "noopener,noreferrer");
    else go(note.link || "/notifications");
  }, [go, readNote]);

  const company = demoMode ? DEMO_COMPANY : branding?.companyName?.trim() || "ZODO CRM";
  const firstName = profile.firstName || profile.name || "there";
  const heroSub = `Here’s what’s happening with ${company} today: jobs, estimates, inspections and payments in one calm place.`;
  const demoMetrics = demoMode ? (
    <div className="sr-only" aria-label="Complete demo workspace metrics">
      {demoDashboardMetrics.map((metric) => <span key={metric.id} data-testid={`demo-metric-${metric.id}`}>{metric.label}: {metric.value}</span>)}
    </div>
  ) : null;

  if (loadError) {
    return (
      <div className="pl-tpl" data-testid="roofing-dashboard">
        <div className="dash">
          <Card><Empty icon="refresh" title="Dashboard could not refresh" body="Check your connection and try again." action={<button type="button" className="btn accent sm" onClick={() => setRetryCount((c) => c + 1)}>Retry</button>} /></Card>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="pl-tpl" data-testid="roofing-dashboard" aria-busy="true">
        <div className="dash">
          <div className="dash-top"><Hero firstName={firstName} companyName={company} teamCount={null} live={null} sub={heroSub} /></div>
          <div className="kpis">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="card kpi dash-skel" />)}</div>
        </div>
      </div>
    );
  }

  const now = new Date();
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const atRisk = data.jobs.filter((j) => j.status === "at-risk" || j.status === "delayed").length;
  const pending = data.pendingTotal ?? data.payments.reduce((sum, p) => sum + p.amount, 0);
  const pendingCount = data.pendingCount ?? data.payments.length;
  const jobs = priority === "all" ? data.jobs : data.jobs.filter((job) => job.status === priority);

  const boards = [
    canViewProjects && { id: "jobs", art: "house", title: "Run your jobs", sub: "Every roof from sold to done", to: "/projects" },
    canViewProjects && { id: "estimator", art: "roofMeasure", title: "Measure a roof", sub: "AI roof reports in minutes", to: "/roof-estimator" },
    canViewInspections && { id: "inspections", art: "inspection", title: "Book inspections", sub: "Checklists, photos, findings", to: "/inspections" },
    canViewLeads && { id: "claims", art: "stormShield", title: "Storm claims", sub: "Track insurance work", to: "/insurance-claims" },
    canViewQuotes && { id: "estimates", art: "estimateSheet", title: "Send estimates", sub: "Quotes your clients can sign", to: "/quotes" },
  ].filter(Boolean);
  const createItems = [
    canCreateProjects && { label: "Create Roofing Job", icon: "home", run: () => go("/projects/add") },
    canCreateQuotes && { label: "New Estimate", icon: "file", run: () => go("/quotes?action=create") },
    canCreateInspections && { label: "Schedule inspection", icon: "checkCircle", run: () => go("/inspections/new") },
    canCreateLeads && { label: "New lead", icon: "userPlus", run: () => go("/leads?create=1") },
    canCreateClients && { label: "Add client", icon: "users", run: () => go("/client-list/add") },
    canEmailClients && { label: "Email Client", icon: "mail", run: () => go("/letterbox") },
  ].filter(Boolean);

  const kpiTiles = [
    canViewProjects && { id: "jobs", label: "Total Jobs", icon: "home", color: "var(--accent)", graph: "spark", value: data.projectsCount, fmt: (n: number) => Math.round(n).toLocaleString("en-CA"), delta: null, note: "Current workspace", spark: perWeek(data.jobs, 8, now, (j) => j.started), to: "/projects" },
    canViewProjects && { id: "risk", label: "Jobs At Risk", icon: "flag", color: "var(--red)", graph: "ring", value: data.jobs.length ? (atRisk / data.jobs.length) * 100 : 0, fmt: () => String(atRisk), delta: null, note: atRisk ? "Needs attention" : "All jobs on track", spark: [], to: "/projects" },
    canViewQuotes && { id: "estimates", label: "Estimate Queue", icon: "file", color: "var(--amber)", graph: "bars", value: data.estimates.filter((e) => /draft|sent|viewed/i.test(e.status)).length, fmt: (n: number) => Math.round(n).toLocaleString("en-CA"), delta: null, note: "Drafts and sent", spark: perDay(data.estimates, 12, now, (e) => e.created).values, to: "/quotes" },
    canViewInspections && { id: "inspections", label: "Inspections", icon: "checkCircle", color: "var(--green)", graph: "spark", value: data.inspections.length, fmt: (n: number) => Math.round(n).toLocaleString("en-CA"), delta: null, note: "Property visits", spark: perWeek(data.inspections, 8, addDays(now, 21), (i) => i.at), to: "/inspections" },
    canViewInvoices && { id: "payments", label: "Pending Payments", icon: "dollar", color: "var(--blue)", graph: "bars", value: pending, fmt: (n: number) => usd(n), delta: null, note: `${pendingCount} open invoice${pendingCount === 1 ? "" : "s"}`, spark: perWeek(data.paid, 8, now, (p) => p.date, (p) => p.amount), to: "/invoice" },
  ].filter(Boolean);

  const unreadNotes = notes.filter((note) => note.unread).sort((a, b) => b.time - a.time);
  const visibleTasks = tasks.filter((task) => task.status !== "cancelled");
  const assignments = visibleTasks
    .filter((task) => task.assignee)
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity))
    .slice(0, 6);
  const todayTasks = visibleTasks.filter((task) => task.due && sameDay(task.due, now)).sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
  const team: Person[] = [...new Map(visibleTasks.filter((t) => t.assignee).map((t) => [t.assignee!.id, t.assignee!])).values()];
  const agendaEvents: DashEvent[] = [
    ...(canViewCalendar ? events : []),
    ...data.inspections.filter((i) => i.at).map((i) => ({ id: `inspection-${i.id}`, title: `Inspection · ${i.client}`, start: i.at as Date, end: null, kind: "visit" as const, location: i.address, link: "", attendees: [], path: `/inspections/${i.id}` })),
  ];

  const dayLabel = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const weekSeries = perDay(data.paid, 7, now, (p) => p.date, (p) => p.amount);
  const monthSeries = perDay(data.paid, 30, now, (p) => p.date, (p) => p.amount);
  const yearSeries = perMonth(data.paid, 12, now, (p) => p.date, (p) => p.amount);
  const revenueSeries = {
    week: { labels: weekSeries.keys.map((key) => DAYS[dayLabel(key).getDay()]), revenue: weekSeries.values },
    month: { labels: monthSeries.keys.map((key) => `${dayLabel(key).getDate()} ${MONTHS[dayLabel(key).getMonth()]}`), revenue: monthSeries.values },
    year: { labels: yearSeries.labels, revenue: yearSeries.values },
  };
  const yearStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const revenueDeltas = {
    week: changePct(sumBetween(data.paid, addDays(today, -6), tomorrow), sumBetween(data.paid, addDays(today, -13), addDays(today, -6))),
    month: changePct(sumBetween(data.paid, addDays(today, -29), tomorrow), sumBetween(data.paid, addDays(today, -59), addDays(today, -29))),
    year: changePct(sumBetween(data.paid, yearStart, tomorrow), sumBetween(data.paid, new Date(yearStart.getFullYear() - 1, yearStart.getMonth(), 1), yearStart)),
  };
  const sources = [...data.leads.reduce((map, lead) => map.set(lead.source, (map.get(lead.source) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1])
    .map(([name, v]) => ({ name, v }));

  const pipeStages = PIPE_STAGES.map((stage) => {
    const rows = data.leads.filter((lead) => stage.statuses.includes(lead.status)).sort((a, b) => (b.updated?.getTime() ?? 0) - (a.updated?.getTime() ?? 0));
    return {
      id: stage.id, title: stage.title, color: stage.color, count: rows.length,
      value: rows.reduce((sum, lead) => sum + lead.value, 0),
      cards: rows.slice(0, 3).map((lead) => ({ id: lead.id, name: lead.name, company: lead.source, value: lead.value, path: `/leads/${lead.id}` })),
    };
  });
  const openLeads = data.leads.filter((lead) => !["WON", "LOST"].includes(lead.status));
  const wonLeads = data.leads.filter((lead) => lead.status === "WON").length;
  const trackedLeads = data.leads.filter((lead) => lead.status !== "LOST").length;

  const goals = [
    canViewQuotes && (() => {
      const approved = data.estimates.filter((e) => /approv|accept|won|signed/i.test(e.status)).length;
      return { id: "estimates", tone: "amber", pct: data.estimates.length ? Math.round((approved / data.estimates.length) * 100) : 0, eyebrow: "Estimates", title: "Approved estimates", line1: data.estimates.length ? `${approved} of ${data.estimates.length} approved` : "No estimates yet", line2: `${data.estimates.length - approved} awaiting the client`, action: "Open", to: "/quotes" };
    })(),
    canViewProjects && (() => {
      const done = data.jobs.filter((j) => j.status === "completed").length;
      return { id: "jobs", tone: "green", pct: data.jobs.length ? Math.round((done / data.jobs.length) * 100) : 0, eyebrow: "Production", title: "Jobs completed", line1: data.jobs.length ? `${done} of ${data.jobs.length} jobs done` : "No jobs yet", line2: `${data.jobs.length - done} still in production`, action: "Check", to: "/projects" };
    })(),
  ].filter(Boolean);

  const noModules = !canViewProjects && !canViewClients && !canViewQuotes && !canViewInspections && !canViewInvoices;

  return (
    <div className="pl-tpl" data-testid="roofing-dashboard">
      {demoMetrics}
      <div className="dash">
        <div className="dash-top">
          <Hero firstName={firstName} companyName={company} teamCount={team.length || null} live={null} sub={heroSub} />
          {boards.length || createItems.length ? <Boards boards={boards} createItems={createItems} onGo={go} /> : null}
        </div>

        {noModules ? (
          <Card><Empty icon="lock" title="No dashboard sections are available for your role." body="Ask a workspace admin for access to jobs, clients or estimates." /></Card>
        ) : null}

        {kpiTiles.length ? <KpiRow tiles={kpiTiles} onGo={go} className={kpiTiles.length !== 4 ? `n${kpiTiles.length}` : undefined} /> : null}

        {canViewProjects ? (
          <ActiveJobsSection
            d={420}
            jobs={jobs.slice(0, 4)}
            filter={priority}
            onFilter={setPriority}
            onOpen={(job) => go(`/projects/${job.id}`)}
            onEdit={canUpdateProjects ? (job) => go(`/projects/${job.id}/edit`) : null}
            onAll={() => go("/projects")}
            onCreate={canCreateProjects ? () => go("/projects/add") : null}
          />
        ) : null}

        <div data-guidance="checklist-slot" />

        <DashRow className="r-three" expected={3}>
          {canViewNotifications ? (
            notificationError ? (
              <Card className="dash-list-card" d={520}><Empty icon="bell" title="Notifications are unavailable." body="They will be back on the next refresh." /></Card>
            ) : (
              <NotificationsCard d={520} notes={unreadNotes} onClear={clearNotes} onRemove={removeNote} onOpenTarget={openNote} onRead={readNote} />
            )
          ) : null}
          {canViewTasks ? <AssignmentsCard d={600} tasks={assignments} onToggle={toggleTask} onOpen={openTask} onAdd={canCreateTasks ? () => go("/tasks?create=1") : null} /> : null}
          {canViewCalendar || canViewInspections ? <CalendarCard d={680} events={agendaEvents} onGo={go} onAdd={canViewCalendar && canCreateEvents ? () => go("/calendar?create=1") : null} /> : null}
        </DashRow>

        <DashRow className="r-charts" expected={2}>
          {canViewInvoices ? <RevenueCard d={760} series={revenueSeries} deltas={revenueDeltas} /> : null}
          {canViewLeads ? <LeadSourcesCard d={840} sources={sources} onGo={go} toast={toast} /> : null}
        </DashRow>

        {canViewLeads ? (
          <PipelineSection
            d={880}
            title="Roofing pipeline"
            addLabel="Add lead"
            emptyLabel="No leads yet"
            healthTip="Leads won out of every lead still in play"
            stages={pipeStages}
            summary={`${openLeads.length} open leads · ${usd(openLeads.reduce((sum, lead) => sum + lead.value, 0))} potential roofing work`}
            health={`${wonLeads} won of ${trackedLeads} tracked leads`}
            onGo={(path: string | null) => go(path ?? "/leads/pipeline")}
            onAdd={canCreateLeads ? () => go("/leads?create=1") : null}
          />
        ) : null}

        <DashRow className="r-three" expected={3}>
          {canViewQuotes ? (
            <QueueCard
              d={900} title="Estimate Queue" sub="Drafts and sent estimates ready for follow-up" icon="file" color="var(--amber)"
              onAll={() => go("/quotes")} allLabel="Estimate History" empty="No estimates in the queue"
              emptyAction={canCreateQuotes ? { label: "Create estimate", run: () => go("/quotes?action=create") } : null}
              items={data.estimates.slice(0, 4).map((item) => ({ id: item.id, title: item.client, meta: `${item.number} · ${item.status}`, value: usd(item.amount), sub: `Valid ${item.validUntil}`, onClick: () => go(`/quotes?preview=${item.id}`) }))}
            />
          ) : null}
          {canViewInspections ? (
            <QueueCard
              d={960} title="Inspections" sub="Upcoming inspections and property visits" icon="pin" color="var(--green)"
              onAll={() => go("/inspections")} empty="No inspections scheduled"
              emptyAction={canCreateInspections ? { label: "Schedule inspection", run: () => go("/inspections/new") } : null}
              items={data.inspections.slice(0, 4).map((item) => ({ id: item.id, title: item.client, meta: item.address, value: item.time, sub: item.date, onClick: () => go(`/inspections/${item.id}`) }))}
            />
          ) : null}
          {canViewInvoices ? (
            <QueueCard
              d={1020} title="Pending Payments" sub="Invoices waiting for payment or collection" icon="receipt" color="var(--blue)"
              onAll={() => go("/invoice")} empty="No pending payments right now."
              items={data.payments.slice(0, 4).map((item) => ({ id: item.id, title: item.client, meta: `${item.number} · Due ${item.dueDate}`, value: usd(item.amount), sub: item.overdue ? "Overdue" : "Pending", overdue: item.overdue, onClick: () => go(`/invoice/${item.id}`) }))}
            />
          ) : null}
        </DashRow>

        <DashRow className="r-bottom r-roof" expected={3}>
          {canViewTasks ? (
            <TodayTasks d={1080} tasks={todayTasks} team={team} openCount={visibleTasks.filter((t) => t.status !== "done").length} onToggle={toggleTask} onOpen={openTask} onGo={go} onAdd={canCreateTasks ? () => go("/tasks?create=1") : null} toast={toast} />
          ) : null}
          {canViewClients ? (
            <QueueCard
              d={1140} title="Recent Clients" sub="Recent homeowners and commercial accounts" icon="users" color="var(--accent)" logo
              onAll={() => go("/client-list")} allLabel="View Clients" empty="No clients yet"
              emptyAction={canCreateClients ? { label: "Add client", run: () => go("/client-list/add") } : null}
              items={data.clients.slice(0, 5).map((client) => ({
                id: client.id, title: client.name, meta: client.detail, onClick: () => go(`/client-list/${client.id}`),
                actions: [
                  client.phone ? { label: "Call", icon: "phone", run: () => { window.location.href = `tel:${client.phone}`; } } : null,
                  canCreateQuotes ? { label: "Create Estimate", icon: "file", run: () => go(`/quotes?action=create&clientId=${client.id}`) } : null,
                  canViewProjects ? { label: "View Jobs", icon: "briefcase", run: () => go(`/projects?clientId=${client.id}`) } : null,
                ].filter(Boolean) as Array<{ label: string; icon: string; run: () => void }>,
              }))}
            />
          ) : null}
          {goals.length ? <div className="side-stack"><GoalCards d={1200} goals={goals} onGo={go} /></div> : null}
        </DashRow>
      </div>
    </div>
  );
}
