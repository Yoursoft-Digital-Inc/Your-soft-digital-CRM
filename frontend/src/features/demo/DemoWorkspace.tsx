import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  DollarSign,
  Eye,
  FileText,
  Mail,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import OriginalDashboard from "@/pages/Index";
import CalendarPage from "@/pages/Calendar";
import TasksPage from "@/pages/Tasks";
import AllLeads from "@/pages/Leads/AllLeads";
import ClientListPage from "@/pages/ClientList";
import ClientContactListPage from "@/pages/ClientContactList";
import ClientGroupPage from "@/pages/ClientGroups";
import ProjectsPage from "@/pages/Projects";
import KanbanPage from "@/pages/Kanban";
import FileManagerPage from "@/pages/FileManager";
import InvoicePage from "@/pages/Invoice";
import PaymentsPage from "@/pages/Payments";
import QuotesPage from "@/pages/Quotes";
import RoofEstimatorPage from "@/pages/RoofEstimator";
import InspectionList from "@/pages/Inspections/InspectionList";
import LetterBoxPage from "@/pages/LetterBoxPage";
import ChatPage from "@/pages/Chat";
import NotificationsPage from "@/pages/Notifications";
import AllEmployeesPage from "@/pages/employees/AllEmployees";
import DepartmentsPage from "@/pages/employees/Departments";
import AttendancePage from "@/pages/employees/Attendance";
import LeaveRequestsPage from "@/pages/employees/LeaveRequests";
import UsersPage from "@/pages/Users";
import RolesPage from "@/pages/roles/RolesPage";
import ReportsPage from "@/pages/reports/ReportsPage";
import AnalyticsPage from "@/pages/analytics/AnalyticsPage";
import SettingsPage from "@/pages/settings/SettingsPage";
import WorkspaceIntegrationsPage from "@/pages/integrations/IntegrationsPage";
import HelpCenterPage from "@/pages/HelpCenter";
import SupportPage from "@/pages/Support";
import ProfilePage from "@/pages/Profile";
import { DemoProvider, useDemo } from "./DemoContext";
import {
  DEMO_BADGE,
  demoEmployees,
  demoExperiences,
  demoEstimates,
  demoInvoices,
  demoPayments,
  demoRoles,
  demoTours,
  type DemoExperienceId,
  type DemoStatus,
} from "./demo-data";

const money = (value: number) => `$${value.toLocaleString()}`;
const trialPath = "/signup";
const bookDemoPath = "/contact";
const panelClass = "rounded-md border border-[rgba(15,23,42,0.06)] bg-white shadow-sm";

function ExperienceModal() {
  const demo = useDemo();

  return (
    <Dialog open={!demo.selectedExperience}>
      <DialogContent className="max-h-[88svh] overflow-y-auto sm:max-w-5xl" data-testid="demo-experience-modal">
        <DialogHeader>
          <DialogTitle className="text-2xl">Choose your demo experience</DialogTitle>
          <DialogDescription>
            Explore a ready-made workspace with sample leads, jobs, invoices, messages, and AI roofing tools. No signup required.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {demoExperiences.map((experience) => (
            <button
              key={experience.id}
              type="button"
              data-testid={`demo-experience-${experience.id}`}
              onClick={() => demo.selectExperience(experience.id)}
              className={cn(
                "flex min-h-[260px] flex-col rounded-lg border bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#6637F4] hover:shadow-lg",
                experience.recommended && "border-[#6637F4] ring-2 ring-[#6637F4]/15"
              )}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#0F172A]">{experience.title}</h3>
                {experience.recommended && (
                  <span className="rounded-full bg-[#6637F4] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white">Recommended</span>
                )}
              </div>
              <div className="mb-4 flex flex-wrap gap-1.5">
                {experience.includes.map((item) => (
                  <span key={item} className="rounded-md bg-[#F1F5F9] px-2 py-1 text-[11px] font-medium text-[#475569]">{item}</span>
                ))}
              </div>
              <p className="mt-auto text-xs leading-5 text-[#475569]">{experience.flow}</p>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DemoTour() {
  const demo = useDemo();
  const navigate = useNavigate();
  const selected = demo.selectedExperience || "roofing-ai";
  const steps = demoTours[selected];
  const step = steps[Math.min(demo.tourStep, steps.length - 1)];

  useEffect(() => {
    if (demo.tourActive && step?.path) {
      navigate(step.path);
    }
  }, [demo.tourActive, navigate, step?.path]);

  if (!demo.tourActive || !step) return null;

  return (
    <div className="fixed inset-x-3 bottom-40 z-[60] mx-auto max-w-xl rounded-lg border border-[#CBD5E1] bg-white p-4 shadow-2xl md:bottom-6 md:right-6 md:left-auto" data-testid="demo-tour-card">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6637F4]">
          Step {demo.tourStep + 1} of {steps.length}
        </span>
        <button className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]" onClick={demo.skipTour} data-testid="demo-tour-skip">Skip tour</button>
      </div>
      <h3 className="text-lg font-semibold text-[#0F172A]">{step.title}</h3>
      <p className="mt-1 text-sm leading-6 text-[#475569]">{step.body}</p>
      <Progress value={((demo.tourStep + 1) / steps.length) * 100} className="mt-4 h-1.5" />
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={demo.prevTour} disabled={demo.tourStep === 0} data-testid="demo-tour-prev">
          <ArrowLeft className="mr-2 h-4 w-4" /> Previous
        </Button>
        <Button
          size="sm"
          onClick={() => {
            const isLastStep = demo.tourStep === steps.length - 1;
            demo.nextTour(steps.length);
            if (isLastStep) navigate("/demo/complete");
          }}
          data-testid="demo-tour-next"
        >
          {demo.tourStep === steps.length - 1 ? "Finish" : "Next"} <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function DemoModePill() {
  return (
    <div className="fixed bottom-[calc(8.75rem+var(--mobile-browser-bottom-offset,0px))] right-4 z-40 rounded-full border border-[#6637F4]/20 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#6637F4] shadow-sm backdrop-blur md:bottom-auto md:left-[270px] md:right-auto md:top-[70px]" data-testid="demo-mode-badge">
      {DEMO_BADGE}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const containDemoNavigation = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target as Element | null;
    const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
    if (!anchor || anchor.target === "_blank") return;
    const href = anchor.getAttribute("href") || "";
    if (!href.startsWith("/") || href.startsWith("/demo") || ["/signup", "/contact", "/login"].includes(href)) return;
    event.preventDefault();
    navigate(href === "/dashboard" ? "/demo" : `/demo${href}`);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-28 md:pb-0" onClickCapture={containDemoNavigation}>
      <DemoModePill />
      <main className="w-full">{children}</main>
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+var(--mobile-browser-bottom-offset,0px))] z-40 border-t border-[rgba(15,23,42,0.06)] bg-white px-3 py-2 shadow-lg md:bottom-4 md:left-auto md:right-6 md:w-auto md:rounded-md md:border" data-testid="demo-persistent-cta">
        <div className="flex items-center justify-center gap-2">
          <Button asChild variant="outline" size="sm"><Link to={bookDemoPath}>Book Live Demo</Link></Button>
          <Button asChild size="sm"><Link to={trialPath}>Start Free Trial</Link></Button>
        </div>
      </div>
    </div>
  );
}

function Dashboard() {
  return <OriginalDashboard />;
}

function DataTable({ title, icon: Icon, children, action }: { title: string; icon: typeof Users; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-[#F1F5F9] p-6 md:p-8">
        <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-[#0891B2]/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white text-[#0891B2] shadow-sm"><Icon className="h-5 w-5" /></div>
            <div>
              <p className="text-sm font-medium text-[#D97706]">Sample data only</p>
              <h2 className="text-3xl font-bold text-[#0F172A] md:text-4xl">{title}</h2>
              <p className="mt-1 text-sm text-[#475569]">Local demo interactions do not call production APIs.</p>
            </div>
          </div>
          {action}
        </div>
      </div>
      <div className={`overflow-hidden ${panelClass}`}>
        <div className="overflow-x-auto">{children}</div>
      </div>
    </div>
  );
}

function Leads() {
  const demo = useDemo();
  return (
    <DataTable title="Leads" icon={Users} action={<Button onClick={demo.createLead} data-testid="demo-create-lead"><Plus className="mr-2 h-4 w-4" />Create fake lead</Button>}>
      <table className="w-full min-w-[760px] text-left text-sm" data-testid="demo-leads-table">
        <thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="px-4 py-3">Lead</th><th>Request</th><th>Location</th><th>Priority</th><th>Value</th><th>Action</th></tr></thead>
        <tbody>
          {demo.leads.map((lead) => (
            <tr key={lead.id} className="border-t border-[#E2E8F0]">
              <td className="px-4 py-3 font-medium text-[#0F172A]">{lead.name}</td><td>{lead.request}</td><td>{lead.location}</td><td>{lead.priority}</td><td>{money(lead.value)}</td>
              <td><Button variant="outline" size="sm" onClick={() => demo.convertLead(lead.id)} disabled={demo.convertedLeadIds.includes(lead.id)}>{demo.convertedLeadIds.includes(lead.id) ? "Converted" : "Convert locally"}</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTable>
  );
}

function Clients() {
  const demo = useDemo();
  return (
    <DataTable title="Clients" icon={Users}>
      <table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="px-4 py-3">Client</th><th>Contact</th><th>Location</th><th>Open jobs</th><th>Balance</th></tr></thead><tbody>{demo.clients.map((client) => <tr key={client.id} className="border-t border-[#E2E8F0]"><td className="px-4 py-3 font-medium">{client.name}</td><td>{client.contact}</td><td>{client.location}</td><td>{client.openJobs}</td><td>{money(client.balance)}</td></tr>)}</tbody></table>
    </DataTable>
  );
}

function Tasks() {
  const demo = useDemo();
  return (
    <DataTable title="Tasks" icon={CheckCircle2} action={<Button onClick={demo.addTask} data-testid="demo-add-task"><Plus className="mr-2 h-4 w-4" />Add fake task</Button>}>
      <table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="px-4 py-3">Task</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>{demo.tasks.map((task) => <tr key={task.id} className="border-t border-[#E2E8F0]"><td className="px-4 py-3 font-medium">{task.title}</td><td>{task.owner}</td><td>{task.due}</td><td>{task.status}</td></tr>)}</tbody></table>
    </DataTable>
  );
}

function Jobs() {
  const demo = useDemo();
  return (
    <DataTable title="All Jobs" icon={FileText}>
      <table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="px-4 py-3">Job</th><th>Client</th><th>Stage</th><th>Crew</th><th>Due</th><th>Value</th></tr></thead><tbody>{demo.jobs.map((job) => <tr key={job.id} className="border-t border-[#E2E8F0]"><td className="px-4 py-3 font-medium">{job.title}</td><td>{job.client}</td><td>{job.stage}</td><td>{job.crew}</td><td>{job.due}</td><td>{money(job.value)}</td></tr>)}</tbody></table>
    </DataTable>
  );
}

function Kanban() {
  const demo = useDemo();
  return (
    <div className="space-y-4" data-testid="demo-kanban">
      <div><h2 className="text-2xl font-semibold text-[#0F172A]">Kanban Board</h2><p className="text-sm text-[#64748B]">Move cards locally across the roofing lifecycle.</p></div>
      <div className="overflow-x-auto pb-3">
        <div className="grid min-w-[1200px] grid-cols-8 gap-3">
          {demo.stages.map((stage) => (
            <div key={stage} className="rounded-lg border border-[#E2E8F0] bg-white p-3">
              <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">{stage}</h3>
              <div className="space-y-2">
                {demo.jobs.filter((job) => job.stage === stage).map((job) => (
                  <div key={job.id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3" data-testid={`demo-kanban-card-${job.id}`}>
                    <p className="text-sm font-semibold text-[#0F172A]">{job.title}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{job.client} · {money(job.value)}</p>
                    <select className="mt-3 w-full rounded-md border border-[#CBD5E1] bg-white p-2 text-xs" value={job.stage} onChange={(event) => demo.moveJob(job.id, event.target.value as DemoStatus)} data-testid={`demo-move-job-${job.id}`}>
                      {demo.stages.map((nextStage) => <option key={nextStage} value={nextStage}>{nextStage}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Finance({ type }: { type: "estimates" | "invoices" | "payments" }) {
  const demo = useDemo();
  const data = type === "estimates" ? demoEstimates : type === "invoices" ? demoInvoices : demoPayments;
  return (
    <DataTable title={type === "estimates" ? "Estimates" : type === "invoices" ? "Invoices" : "Payments"} icon={DollarSign}>
      <table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#F8FAFC] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="px-4 py-3">Record</th><th>Customer</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.map((item) => <tr key={item.id} className="border-t border-[#E2E8F0]"><td className="px-4 py-3 font-medium">{item.id} · {item.title}</td><td>{"client" in item ? item.client : "Sample customer"}</td><td>{money(item.amount)}</td><td>{item.status}</td><td><Button variant="outline" size="sm" onClick={() => type === "payments" ? demo.guardAction("Payment blocked") : undefined} data-testid={type === "invoices" ? "demo-preview-invoice" : type === "estimates" ? "demo-preview-estimate" : "demo-block-payment"}><Eye className="mr-2 h-4 w-4" />{type === "payments" ? "Process" : "Preview"}</Button></td></tr>)}</tbody></table>
    </DataTable>
  );
}

function RoofEstimator() {
  const demo = useDemo();
  const [loading, setLoading] = useState(false);
  const run = () => {
    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      demo.generateRoofEstimate();
    }, 900);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]" data-testid="demo-roof-estimator">
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-3"><Bot className="h-6 w-6 text-[#6637F4]" /><h2 className="text-2xl font-semibold">AI Roof Estimator</h2></div>
        <p className="mt-2 text-sm text-[#64748B]">Sample property: Johnson Residence. This demo simulates analysis and does not call a paid AI service.</p>
        <Button className="mt-5" onClick={run} disabled={loading} data-testid="demo-generate-roof-estimate"><Sparkles className="mr-2 h-4 w-4" />{loading ? "Analyzing..." : "Generate fake roof estimate"}</Button>
        {loading && <div className="mt-5 space-y-2 text-sm text-[#475569]"><p>Preparing property data...</p><p>Analyzing roof...</p><p>Calculating area...</p><p>Generating estimate...</p></div>}
      </div>
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-semibold text-[#0F172A]">Sample/demo output</h3>
        {demo.roofEstimateGenerated ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Object.entries(demo.roofResult).map(([key, value]) => <div key={key} className="rounded-lg bg-[#F8FAFC] p-3"><p className="text-xs capitalize text-[#64748B]">{key.replace(/([A-Z])/g, " $1")}</p><p className="font-semibold text-[#0F172A]">{value}</p></div>)}
          </div>
        ) : <p className="mt-4 text-sm text-[#64748B]">Run the analysis to view the Johnson Residence sample estimate.</p>}
      </div>
    </div>
  );
}

function CalendarAndMail({ type }: { type: "calendar" | "mail" | "chat" }) {
  const demo = useDemo();
  const isMail = type === "mail";
  const isChat = type === "chat";
  return (
    <DataTable title={isChat ? "Chats" : isMail ? "Zodo Mail" : "Calendar"} icon={isChat ? MessageSquare : isMail ? Mail : CalendarDays}>
      <div className="grid gap-3 p-4 md:grid-cols-3">
        {(isMail || isChat ? demo.mail : demo.calendarEvents).map((item) => (
          <button key={item.id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-left hover:border-[#6637F4]" data-testid={isMail ? "demo-open-mail" : "demo-open-calendar"}>
            <p className="font-semibold text-[#0F172A]">{"subject" in item ? item.subject : item.title}</p>
            <p className="mt-1 text-sm text-[#64748B]">{"preview" in item ? `${item.from}: ${item.preview}` : `${item.time} · ${item.location}`}</p>
          </button>
        ))}
      </div>
      <div className="border-t border-[#E2E8F0] p-4"><Button variant="outline" onClick={() => demo.guardAction(isMail ? "Email blocked" : "Message blocked")} data-testid={isMail ? "demo-block-email" : "demo-block-message"}>{isMail ? "Send email" : "Send message"}</Button></div>
    </DataTable>
  );
}

function Preview({ kind }: { kind: string }) {
  const demo = useDemo();
  const title = kind.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const isAdmin = ["employees", "users", "roles"].includes(kind);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-2xl font-semibold text-[#0F172A]">{title}</h2><p className="text-sm text-[#64748B]">Sample preview state for the public demo workspace.</p></div>
        {["integrations", "settings", "users", "roles", "filemanager", "insurance-claims"].includes(kind) && <Button variant="outline" onClick={() => demo.guardAction(`${title} action blocked`)} data-testid={`demo-block-${kind}`}><AlertTriangle className="mr-2 h-4 w-4" />Try protected action</Button>}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {(kind === "employees" || kind === "users" ? demoEmployees : kind === "roles" ? demoRoles : [
          { id: "preview-1", name: title, role: "Sample overview", status: "Ready" },
          { id: "preview-2", name: "Johnson Residence", role: "Connected sample record", status: "In review" },
          { id: "preview-3", name: "Northview Plaza", role: "Supporting sample data", status: "Active" },
        ]).map((item) => (
          <div key={item.id} className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <p className="font-semibold text-[#0F172A]">{item.name}</p><p className="mt-1 text-sm text-[#64748B]">{item.role}</p><p className="mt-3 text-xs font-semibold text-[#6637F4]">{item.status}</p>
          </div>
        ))}
      </div>
      {isAdmin && <div className="rounded-lg border border-[#E2E8F0] bg-white p-4"><ShieldCheck className="mb-2 h-5 w-5 text-[#6637F4]" /><p className="text-sm text-[#475569]">Invites, role changes, and permission updates are blocked in demo mode.</p></div>}
    </div>
  );
}

function Complete() {
  return (
    <div className="mx-auto max-w-3xl rounded-lg border border-[#E2E8F0] bg-white p-8 text-center" data-testid="demo-complete">
      <Sparkles className="mx-auto h-10 w-10 text-[#6637F4]" />
      <h2 className="mt-4 text-3xl font-semibold text-[#0F172A]">Ready to run this with your own customers?</h2>
      <p className="mt-3 text-[#64748B]">Move from sample roofing data to your real leads, jobs, estimates, invoices, payments, and team workflows.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild><Link to={trialPath}>Start Free Trial</Link></Button>
        <Button asChild variant="outline"><Link to={bookDemoPath}>Book Live Demo</Link></Button>
        <Button asChild variant="outline"><Link to="/contact">Talk to Sales</Link></Button>
      </div>
    </div>
  );
}

function RoutedDemoContent() {
  const location = useLocation();
  const path = location.pathname.replace(/^\/demo\/?/, "") || "dashboard";
  const normalized = path.replace(/^workspace\//, "");

  if (normalized === "dashboard") return <Dashboard />;
  if (normalized.startsWith("calendar")) return <CalendarPage />;
  if (normalized.startsWith("tasks")) return <TasksPage />;
  if (normalized.startsWith("leads")) return <AllLeads />;
  if (normalized.startsWith("client-list")) return <ClientListPage />;
  if (normalized === "contacts") return <ClientContactListPage />;
  if (normalized.startsWith("clients/groups")) return <ClientGroupPage />;
  if (normalized.startsWith("projects") || normalized.startsWith("jobs")) return <ProjectsPage />;
  if (normalized.startsWith("kanban")) return <KanbanPage />;
  if (normalized.startsWith("filemanager") || normalized.startsWith("documents")) return <FileManagerPage />;
  if (normalized.startsWith("invoice")) return <InvoicePage />;
  if (normalized.startsWith("quotes")) return <QuotesPage />;
  if (normalized.startsWith("payments")) return <PaymentsPage />;
  if (normalized.startsWith("roof-estimator")) return <RoofEstimatorPage />;
  if (normalized.startsWith("inspections")) return <InspectionList />;
  if (normalized.startsWith("letterbox")) return <LetterBoxPage />;
  if (normalized.startsWith("chats")) return <ChatPage />;
  if (normalized.startsWith("notifications")) return <NotificationsPage />;
  if (normalized === "employees/departments") return <DepartmentsPage />;
  if (normalized === "employees/attendance") return <AttendancePage />;
  if (normalized === "employees/leave-requests") return <LeaveRequestsPage />;
  if (normalized === "employees" || normalized === "employees/all") return <AllEmployeesPage />;
  if (normalized === "users") return <UsersPage />;
  if (normalized === "roles") return <RolesPage />;
  if (normalized === "reports" || normalized.startsWith("reports/")) return <ReportsPage />;
  if (normalized === "analytics") return <AnalyticsPage />;
  if (normalized.startsWith("settings")) return <SettingsPage />;
  if (normalized.startsWith("integrations") || normalized.startsWith("workspace/integrations")) return <WorkspaceIntegrationsPage />;
  if (normalized.startsWith("help")) return <HelpCenterPage />;
  if (normalized.startsWith("support")) return <SupportPage />;
  if (normalized === "profile") return <ProfilePage />;
  if (normalized === "complete") return <Complete />;
  if (normalized.startsWith("insurance-claims")) return <Preview kind="insurance-claims" />;
  return <Dashboard />;
}

function DemoWorkspaceInner() {
  const demo = useDemo();
  const location = useLocation();
  const selected = demo.selectedExperience as DemoExperienceId | null;
  const path = location.pathname.replace(/^\/demo\/?/, "") || "dashboard";
  const isDashboard = path === "dashboard";

  useEffect(() => {
    document.title = "Zodo Roofing CRM Demo";
  }, []);

  const selectedTitle = useMemo(() => demoExperiences.find((item) => item.id === selected)?.title, [selected]);

  return (
    <Shell>
      <div className={isDashboard ? "" : "mx-auto w-full max-w-[1600px] p-4 pt-14 md:p-6"}>
        {selectedTitle && !isDashboard && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#6637F4]">Guided path: {selectedTitle}</p>}
        <RoutedDemoContent />
      </div>
      <ExperienceModal />
      <DemoTour />
    </Shell>
  );
}

export default function DemoWorkspace() {
  return (
    <DemoProvider>
      <DemoWorkspaceInner />
    </DemoProvider>
  );
}
