import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Activity, AlertCircle, ArrowRight, BarChart3, CalendarDays, CheckCircle2, ChevronRight, Clock3, KeyRound, LayoutGrid, List, LockKeyhole, Mail, Plug, RefreshCw, Search, Settings, ShieldCheck, Webhook, Zap, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getEmailSettings } from "@/features/settings/services/settings-service";
import { isDemoPath } from "@/features/demo/demo-safety";
import { categories, getIntegrationCatalog, type EmailConfigurationState, type Integration, type IntegrationCategory, type IntegrationStatus } from "./data";
import "./integrations-reference.css";

type TabId = "marketplace" | "connected" | "webhooks" | "api-keys" | "activity";

const tabs: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "marketplace", label: "Marketplace", icon: LayoutGrid },
  { id: "connected", label: "Connected", icon: CheckCircle2 },
  { id: "webhooks", label: "Webhooks", icon: Webhook },
  { id: "api-keys", label: "API Keys", icon: KeyRound },
  { id: "activity", label: "Activity Log", icon: Activity },
];

const statusLabels: Record<IntegrationStatus, string> = {
  configured: "Configured",
  not_configured: "Not configured",
  coming_soon: "Coming soon",
  loading: "Checking configuration",
  unavailable: "Status unavailable",
};

type MetricTone = "purple" | "green" | "blue" | "orange" | "red";

function MetricCard({ icon: Icon, value, label, detail, tone }: { icon: LucideIcon; value: string | number; label: string; detail: string; tone: MetricTone }) {
  return <article className={cn("ir-detail-metric", `ir-tone-${tone}`)}><span className="ir-detail-metric-icon"><Icon size={21} /></span><div><strong>{value}</strong><span>{label}</span><small>{detail}</small></div></article>;
}

function DetailHero({ icon: Icon, title, description, kind }: { icon: LucideIcon; title: string; description: string; kind: string }) {
  return <header className={cn("ir-detail-hero", `ir-detail-hero-${kind}`)}><span className="ir-detail-hero-icon"><Icon size={25} /></span><div><h2>{title}</h2><p>{description}</p></div><div className="ir-detail-hero-art" aria-hidden="true"><span><Icon size={30} /></span><i /><span><CheckCircle2 size={28} /></span><i /><span><Zap size={29} /></span></div></header>;
}

function UnavailableState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return <div className="ir-detail-empty"><span><Icon size={29} /></span><h3>{title}</h3><p>{description}</p></div>;
}

function IntegrationArt() {
  return (
    <svg viewBox="0 0 440 270" fill="none" aria-hidden="true">
      <path d="M44 88c80-54 159-62 240-29M302 72c41 9 77 41 91 77M59 188c39 22 88 23 131 7" stroke="#c9c0f2" strokeWidth="2" strokeDasharray="5 7" />
      <rect x="113" y="68" width="211" height="143" rx="17" fill="#8c7bf0" />
      <rect x="122" y="76" width="193" height="123" rx="12" fill="#5c4bd1" />
      <path d="M95 211h247l19 25H75l20-25Z" fill="#c6bcf8" />
      <rect x="144" y="98" width="58" height="58" rx="14" fill="#8877ed" />
      <rect x="234" y="98" width="58" height="58" rx="14" fill="#8877ed" />
      <path d="m155 126 11-11 13 13-12 12m34-12 16-16 16 16-16 16-16-16Zm35 0 14-14 14 14-14 14-14-14Z" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
      <circle cx="62" cy="78" r="22" fill="#fff" /><path d="M52 78h20m-10-10v20" stroke="#6c5ce7" strokeWidth="4" strokeLinecap="round" />
      <circle cx="371" cy="95" r="23" fill="#fff" /><path d="m359 95 8 8 16-18" stroke="#22a06b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="374" cy="198" r="17" fill="#e9f8ef" /><circle cx="65" cy="185" r="13" fill="#efeaff" />
    </svg>
  );
}

export default function IntegrationsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demo = isDemoPath(pathname);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("marketplace");
  const [activeCategory, setActiveCategory] = useState<IntegrationCategory>("All");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [email, setEmail] = useState<EmailConfigurationState>({ status: "loading" });
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let request = 0;
    const loadConfiguration = async () => {
      const currentRequest = ++request;
      if (demo) {
        setEmail({ status: "demo" });
        return;
      }
      setEmail({ status: "loading" });
      try {
        const settings = await getEmailSettings();
        if (currentRequest !== request) return;
        setEmail({ status: "loaded", smtp: settings?.smtp?.configured, imap: settings?.imap?.configured });
      } catch {
        if (currentRequest === request) setEmail({ status: "error" });
      }
    };
    void loadConfiguration();
    window.addEventListener("zodo:auth-access-updated", loadConfiguration);
    return () => {
      request++;
      window.removeEventListener("zodo:auth-access-updated", loadConfiguration);
    };
  }, [demo, refresh]);

  const catalog = useMemo(() => getIntegrationCatalog(email), [email]);
  const configured = useMemo(() => catalog.filter((item) => item.status === "configured"), [catalog]);
  const configurationKnown = email.status === "loaded" && typeof email.smtp === "boolean" && typeof email.imap === "boolean";
  const query = searchQuery.trim().toLowerCase();
  const matches = (item: Integration) => (activeCategory === "All" || item.category === activeCategory)
    && (!query || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query));
  const visibleCatalog = catalog.filter(matches);
  const visibleConnected = configured.filter(matches);
  const popular = catalog.filter((item) => ["whatsapp", "slack", "google-cal", "stripe"].includes(item.id));
  const configurationMessage = email.status === "loading"
    ? "Checking mailbox configuration…"
    : demo
      ? "Demo preview does not load mailbox configuration."
      : !configurationKnown
        ? "Mailbox configuration could not be verified. Your account may not have access, or the service may be unavailable."
        : `${configured.length} email ${configured.length === 1 ? "service" : "services"} configured for your mailbox. Configuration does not confirm delivery or sync health.`;

  const openSettings = (item: Integration) => {
    if (item.setupPath) navigate(`${demo ? "/demo" : ""}${item.setupPath}`);
    else if (item.settingsKey) navigate(`${demo ? "/demo" : ""}/settings/email`);
  };

  const card = (item: Integration, compact = false) => (
    <article key={item.id} data-integration-id={item.id} className={cn("ir-integration-card", compact && "ir-compact-card")}>
      <div className="ir-card-top">
        <span className={cn("ir-app-icon", item.bgColor)}><item.icon size={23} className={item.color} /></span>
        <span className={cn("ir-status", item.status === "configured" ? "ir-status-on" : item.status === "coming_soon" ? "ir-status-soon" : "ir-status-off")}>{statusLabels[item.status]}</span>
      </div>
      <h3>{item.name}</h3>
      <p>{item.description}</p>
      {item.setupPath || item.settingsKey ? (
        <button type="button" onClick={() => openSettings(item)} disabled={demo && Boolean(item.settingsKey)} className="ir-card-action">
          {item.status === "configured" ? "Manage" : "Configure"}<ArrowRight size={15} />
        </button>
      ) : <span className="ir-card-unavailable">Connection setup is not available</span>}
    </article>
  );

  return (
    <div className={cn("ir-page min-h-screen bg-background", activeTab !== "marketplace" && "ir-page-detail")}>
      <main className="ir-main">
        {activeTab === "marketplace" && <div className="ir-page-heading"><div><h1>Integrations</h1><p>Connect tools and manage workspace services.</p></div><button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={demo || email.status === "loading"} className="ir-refresh" title="Refresh configuration" aria-label="Refresh configuration"><RefreshCw size={16} className={email.status === "loading" ? "animate-spin" : ""} /></button></div>}

        {activeTab === "marketplace" && (
          <section className="ir-hero">
            <div className="ir-hero-copy"><span className="ir-kicker">INTEGRATIONS HUB</span><h2>Connect everything.<br /><em>Work smarter.</em></h2><p>Explore the services available to your workspace and configure supported connections.</p><div className="ir-hero-points"><span><ShieldCheck size={16} /> Workspace controls</span><span><Settings size={16} /> Service settings</span><span><Mail size={16} /> Mailbox configuration</span></div></div>
            <div className="ir-hero-art"><IntegrationArt /></div>
          </section>
        )}

        {activeTab === "connected" && <DetailHero icon={Plug} title="Connected Integrations" description="Manage and monitor the services configured for your workspace" kind="connected" />}
        {activeTab === "api-keys" && <DetailHero icon={KeyRound} title="API Keys" description="Manage programmatic access to your workspace" kind="keys" />}
        {activeTab === "webhooks" && <DetailHero icon={Webhook} title="Webhooks" description="Receive real-time event notifications at your endpoints" kind="webhooks" />}
        {activeTab === "activity" && <DetailHero icon={Activity} title="Activity Log" description="History of integration events and sync operations" kind="activity" />}

        <nav className="ir-tabs" aria-label="Integration views">
          {tabs.map((tab) => <button key={tab.id} type="button" onClick={() => { setActiveTab(tab.id); setActiveCategory("All"); setSearchQuery(""); setView(tab.id === "connected" ? "list" : "grid"); }} aria-current={activeTab === tab.id ? "page" : undefined} className={cn("ir-tab", activeTab === tab.id && "ir-tab-active")}><tab.icon size={16} />{tab.label}{tab.id === "connected" && configurationKnown && <span className="ir-tab-count">{configured.length}</span>}</button>)}
        </nav>

        {activeTab === "marketplace" && (
          <>
              <div className="ir-overview-grid">
                <section className="ir-overview-panel"><div className="ir-panel-head"><div><h2>Connected Integrations</h2><p>Your configured services</p></div><button type="button" onClick={() => { setActiveTab("connected"); setView("list"); }}>Manage All <ArrowRight size={14} /></button></div>{configurationKnown && configured.length > 0 ? configured.map((item) => <button key={item.id} type="button" className="ir-overview-row" onClick={() => openSettings(item)}><span className={cn("ir-app-icon", item.bgColor)}><item.icon size={20} className={item.color} /></span><span><strong>{item.name}</strong><small>{item.description}</small></span><span className="ir-status ir-status-on">Configured</span><ChevronRight size={16} /></button>) : <p className="ir-overview-empty">{configurationKnown ? "No mailbox services are configured yet." : "Connected services cannot be verified yet."}</p>}</section>
                <section className="ir-overview-panel"><div className="ir-panel-head"><div><h2>Explore Integrations</h2><p>Tools in the workspace catalog</p></div></div>{popular.map((item) => <div key={item.id} className="ir-overview-row"><span className={cn("ir-app-icon", item.bgColor)}><item.icon size={20} className={item.color} /></span><span><strong>{item.name}</strong><small>{item.description}</small></span><span className={cn("ir-status", item.status === "configured" ? "ir-status-on" : "ir-status-off")}>{statusLabels[item.status]}</span></div>)}</section>
              </div>

            <section className="ir-catalog">
              <div className="ir-catalog-heading"><div><h2>All Integrations</h2><p>{catalog.length} services in the workspace catalog</p></div><div className="ir-catalog-tools"><label className="ir-search"><Search size={16} /><input type="search" aria-label="Search integrations" placeholder="Search integrations..." value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /></label><div className="ir-view-toggle" aria-label="Layout"><button type="button" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={17} /></button><button type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={17} /></button></div></div></div>
              <div className="ir-categories" aria-label="Integration categories">{categories.map((category) => <button key={category} type="button" onClick={() => setActiveCategory(category)} aria-pressed={activeCategory === category} className={cn(activeCategory === category && "ir-category-active")}>{category}</button>)}</div>
              <div className={cn("ir-card-grid", view === "list" && "ir-card-list")}>{visibleCatalog.map((item) => card(item))}</div>
              {visibleCatalog.length === 0 && <div className="ir-empty"><Plug size={26} /><h3>No integrations found</h3><p>Try another search or category.</p></div>}
            </section>
          </>
        )}

        {activeTab === "connected" && <section className="ir-detail-view">
          <div className="ir-detail-metrics">
            <MetricCard icon={Plug} value={configurationKnown ? configured.length : "—"} label="Configured Services" detail={configurationKnown ? "Verified mailbox settings" : "Configuration unavailable"} tone="purple" />
            <MetricCard icon={CheckCircle2} value={configurationKnown ? "Known" : "—"} label="Configuration Status" detail={configurationKnown ? "Mailbox settings checked" : "Could not verify settings"} tone="green" />
            <MetricCard icon={ShieldCheck} value="—" label="Sync Health" detail="No health endpoint available" tone="blue" />
            <MetricCard icon={Clock3} value="—" label="Last Synced" detail="Sync history unavailable" tone="orange" />
          </div>
          <div className="ir-detail-filters"><label className="ir-detail-search"><Search size={17} /><input type="search" aria-label="Search connected integrations" placeholder="Search connected integrations..." value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /></label><select aria-label="Filter connected integrations" value={activeCategory} onChange={(event) => setActiveCategory(event.target.value as IntegrationCategory)}>{categories.map((category) => <option key={category} value={category}>{category === "All" ? "View: All" : category}</option>)}</select><div className="ir-view-toggle" aria-label="Layout"><button type="button" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={17} /></button><button type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={17} /></button></div></div>
          {configurationKnown && visibleConnected.length > 0 ? <div className={cn("ir-connected-list", view === "grid" && "ir-connected-grid")}>{visibleConnected.map((item) => <article key={item.id} className="ir-connected-row"><span className={cn("ir-app-icon", item.bgColor)}><item.icon size={24} className={item.color} /></span><div className="ir-connected-name"><strong>{item.name}</strong><small>{item.description}</small></div><div className="ir-connected-cell"><strong>—</strong><small>Events today</small></div><div className="ir-connected-cell"><strong>—</strong><small>Sync health</small></div><div className="ir-connected-cell"><strong>—</strong><small>Response time</small></div><div className="ir-connected-state"><span className="ir-status ir-status-on">Configured</span><small>Delivery not verified</small></div><button type="button" className="ir-connected-manage" onClick={() => openSettings(item)} disabled={demo && Boolean(item.settingsKey)} aria-label={`Manage ${item.name}`}><Settings size={17} /></button></article>)}</div> : <section className="ir-detail-panel"><UnavailableState icon={Plug} title={configurationKnown ? "No matching configured services" : "Connection status unavailable"} description={configurationKnown ? (configured.length ? "Try another search or category." : "No mailbox services are configured yet. Available services appear in Marketplace.") : configurationMessage} /></section>}
        </section>}

        {activeTab === "api-keys" && <section className="ir-detail-view">
          <div className="ir-detail-metrics"><MetricCard icon={KeyRound} value="—" label="Active Keys" detail="Key inventory unavailable" tone="purple" /><MetricCard icon={CheckCircle2} value="—" label="Success Rate" detail="Usage data unavailable" tone="green" /><MetricCard icon={LockKeyhole} value="—" label="API Calls" detail="Call history unavailable" tone="orange" /><MetricCard icon={CalendarDays} value="—" label="Oldest Key" detail="Rotation data unavailable" tone="blue" /></div>
          <div className="ir-detail-columns"><section className="ir-detail-panel"><div className="ir-detail-panel-head"><div><h3>Your API Keys</h3><p>Create and manage keys for different environments and integrations</p></div><span className="ir-unavailable-pill">Management unavailable</span></div><UnavailableState icon={KeyRound} title="API key management is unavailable" description="This workspace has no API key inventory or key creation endpoint. Key counts and usage cannot be verified here." /></section><aside className="ir-detail-side"><section className="ir-detail-panel"><div className="ir-detail-panel-head"><h3>API Usage Overview</h3></div><div className="ir-usage-placeholder"><span>—</span><small>Usage data unavailable</small></div><p className="ir-detail-note">API calls, success rates, and rate limits cannot be verified.</p></section><section className="ir-detail-panel"><div className="ir-detail-panel-head"><h3><ShieldCheck size={18} /> Keep Your API Keys Secure</h3></div><p className="ir-detail-note">Keep keys private, use separate keys for each integration, and rotate them when access changes.</p></section></aside></div>
        </section>}

        {activeTab === "webhooks" && <section className="ir-detail-view">
          <div className="ir-detail-metrics"><MetricCard icon={Webhook} value="—" label="Active Endpoints" detail="Endpoint inventory unavailable" tone="purple" /><MetricCard icon={Activity} value="—" label="Events Today" detail="Delivery data unavailable" tone="green" /><MetricCard icon={ShieldCheck} value="—" label="Success Rate" detail="Delivery health unavailable" tone="blue" /><MetricCard icon={Clock3} value="—" label="Avg. Response Time" detail="Timing data unavailable" tone="orange" /></div>
          <section className="ir-detail-panel ir-webhook-panel"><div className="ir-detail-panel-head"><h3><Webhook size={19} /> Webhook Endpoints</h3><span className="ir-unavailable-pill">Endpoint management unavailable</span></div><UnavailableState icon={Webhook} title="No endpoint data available" description="Webhook creation, endpoint status, test delivery, and retry controls are not supported by this workspace yet." /></section>
          <section className="ir-detail-panel ir-webhook-activity"><div className="ir-detail-panel-head"><h3>Webhook Activity</h3><span>Last 7 Days</span></div><UnavailableState icon={BarChart3} title="Delivery history unavailable" description="Event volume and response trends will appear when webhook delivery data is supported." /></section>
        </section>}

        {activeTab === "activity" && <section className="ir-detail-view">
          <div className="ir-detail-metrics ir-detail-metrics-five"><MetricCard icon={Activity} value="—" label="Total Events" detail="Event feed unavailable" tone="purple" /><MetricCard icon={CheckCircle2} value="—" label="Successful" detail="No event data" tone="green" /><MetricCard icon={AlertCircle} value="—" label="Failed" detail="No event data" tone="red" /><MetricCard icon={RefreshCw} value="—" label="In Progress" detail="No event data" tone="orange" /><MetricCard icon={Clock3} value="—" label="Avg. Response Time" detail="No timing data" tone="blue" /></div>
          <div className="ir-detail-filters"><label className="ir-detail-search"><Search size={17} /><input type="search" aria-label="Search integration activity" placeholder="Search events, integrations, or details..." disabled /></label><select aria-label="Activity date range" disabled><option>Last 7 Days</option></select><select aria-label="Activity integration" disabled><option>All Integrations</option></select><select aria-label="Activity status" disabled><option>All Status</option></select></div>
          <section className="ir-detail-panel ir-activity-panel"><div className="ir-activity-table-head"><span>Event</span><span>Integration</span><span>Event Type</span><span>Status</span><span>Response</span><span>Time</span><span>Details</span></div><UnavailableState icon={Activity} title="Integration activity is unavailable" description="No event feed is connected to this workspace. Sync and delivery events cannot be verified here." /></section>
        </section>}
      </main>
    </div>
  );
}
