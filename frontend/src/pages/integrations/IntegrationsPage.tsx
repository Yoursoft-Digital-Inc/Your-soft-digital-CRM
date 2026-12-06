// Integrations catalog in the Planora template layout (pages/Integrations.jsx):
// word-by-word page head, featured cards, a toolbar and the app-card grid.
// The template's local "Connect" simulation is replaced by honest status:
// only the mailbox settings returned by the server count as configured, every
// provider without a workspace connection is "Coming soon", and the webhook,
// API key and activity views say plainly that they are unavailable.
// The template markup (`.page-head`, `.chip`, `.logo`, `.empty`) is written
// out here with lucide icons so the page stays a leaf module.
import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronDown, Clock3, Home, Info, KeyRound, LayoutGrid, Link2, Lock, Plug, RefreshCw, Search, type LucideIcon } from "lucide-react";
import { cn as cx } from "@/lib/utils";
import { getEmailSettings } from "@/features/settings/services/settings-service";
import { isDemoPath } from "@/features/demo/demo-safety";
import { categories, getIntegrationCatalog, type EmailConfigurationState, type Integration, type IntegrationCategory, type IntegrationStatus } from "./data";
import "./integrations-planora.css";

type TabId = "marketplace" | "configured" | "webhooks" | "api-keys" | "activity";

const tabs: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "marketplace", label: "Catalog", icon: LayoutGrid },
  { id: "configured", label: "Configured", icon: CheckCircle2 },
  { id: "webhooks", label: "Webhooks", icon: Link2 },
  { id: "api-keys", label: "API Keys", icon: KeyRound },
  { id: "activity", label: "Activity Log", icon: Clock3 },
];

const statusLabels: Record<IntegrationStatus, string> = {
  configured: "Configured",
  not_configured: "Not configured",
  coming_soon: "Coming soon",
  loading: "Checking configuration",
  unavailable: "Status unavailable",
};

const statusTone: Record<IntegrationStatus, string> = {
  configured: "green",
  not_configured: "amber",
  coming_soon: "muted",
  loading: "blue",
  unavailable: "muted",
};

const FEATURED = ["stripe", "eagleview", "whatsapp"];

/** Brand colour for the template `Logo` from the catalog's Tailwind class. */
const brandColor = (item: Integration) => item.color.match(/#[0-9a-f]{3,8}/i)?.[0] ?? "var(--accent)";

function Logo({ item, size }: { item: Integration; size: number }) {
  return (
    <span className="logo" style={{ width: size, height: size, "--lc": brandColor(item), fontSize: size * 0.42 } as CSSProperties} aria-hidden="true">
      {item.name[0]}
    </span>
  );
}

function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cx("chip sm", tone)}>{children}</span>;
}

function Empty({ icon: Glyph, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-ic"><Glyph size={22} /></span>
      <strong>{title}</strong>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  );
}

const UNAVAILABLE_VIEWS: Record<Exclude<TabId, "marketplace" | "configured">, { icon: LucideIcon; title: string; body: string; heading: string; sub: string }> = {
  webhooks: {
    icon: Link2,
    heading: "Webhooks",
    sub: "Send job, estimate and invoice events to your own endpoints",
    title: "Outbound webhooks unavailable",
    body: "Webhook endpoints, delivery history and retries are not supported by this workspace yet. Nothing is sent from this page.",
  },
  "api-keys": {
    icon: KeyRound,
    heading: "API Keys",
    sub: "Programmatic access to your roofing workspace",
    title: "API key management unavailable",
    body: "This workspace has no API key inventory or key creation endpoint, so key counts and usage cannot be shown here.",
  },
  activity: {
    icon: Clock3,
    heading: "Activity Log",
    sub: "History of integration events and sync operations",
    title: "Activity log unavailable",
    body: "No integration event feed is connected to this workspace. Sync and delivery events cannot be verified here.",
  },
};

export default function IntegrationsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demo = isDemoPath(pathname);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("marketplace");
  const [activeCategory, setActiveCategory] = useState<IntegrationCategory>("All");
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

  // Top-bar "Connect App": show the full catalog and bring the app grid into
  // view with the search focused, so the user can pick a provider to connect.
  const catalogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [focusCatalog, setFocusCatalog] = useState(0);
  useEffect(() => {
    const showCatalog = () => {
      setActiveTab("marketplace");
      setActiveCategory("All");
      setSearchQuery("");
      setFocusCatalog((value) => value + 1);
    };
    window.addEventListener("zodo:integrations-connect", showCatalog);
    return () => window.removeEventListener("zodo:integrations-connect", showCatalog);
  }, []);
  useEffect(() => {
    if (!focusCatalog) return;
    catalogRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    searchRef.current?.focus?.({ preventScroll: true });
  }, [focusCatalog]);

  const catalog = useMemo(() => getIntegrationCatalog(email), [email]);
  const configured = useMemo(() => catalog.filter((item) => item.status === "configured"), [catalog]);
  const configurationKnown = email.status === "loaded" && typeof email.smtp === "boolean" && typeof email.imap === "boolean";
  const query = searchQuery.trim().toLowerCase();
  const matches = (item: Integration) => (activeCategory === "All" || item.category === activeCategory)
    && (!query || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query));
  const listed = activeTab === "configured" ? configured : catalog;
  const visible = listed.filter(matches);
  const featured = FEATURED.map((id) => catalog.find((item) => item.id === id)).filter(Boolean) as Integration[];
  const configurationMessage = email.status === "loading"
    ? "Checking mailbox configuration…"
    : demo
      ? "Demo preview does not load mailbox configuration."
      : !configurationKnown
        ? "Mailbox configuration could not be verified. Your account may not have access, or the service may be unavailable."
        : `${configured.length} email services configured for your mailbox. Configuration does not confirm delivery or sync health.`;

  const openSettings = (item: Integration) => {
    if (item.setupPath) navigate(`${demo ? "/demo" : ""}${item.setupPath}`);
    else if (item.settingsKey) navigate(`${demo ? "/demo" : ""}/settings/email`);
  };

  const action = (item: Integration, solid = false) => {
    if (item.settingsKey) {
      return (
        <button type="button" className={cx("btn sm", solid ? "solid" : "soft")} onClick={() => openSettings(item)} disabled={demo}>
          Email Settings
        </button>
      );
    }
    if (item.setupPath) {
      return (
        <button type="button" className={cx("btn sm", solid ? "solid" : "accent")} onClick={() => openSettings(item)}>
          {item.actionLabel ?? "Open settings"}
        </button>
      );
    }
    return <small className="igx-soon"><Lock size={13} /> Not available yet</small>;
  };

  const selectTab = (tab: TabId) => {
    setActiveTab(tab);
    setActiveCategory("All");
    setSearchQuery("");
  };

  const unavailable = activeTab === "webhooks" || activeTab === "api-keys" || activeTab === "activity" ? UNAVAILABLE_VIEWS[activeTab] : null;

  return (
    <div className="pl-tpl igx-root">
      <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as CSSProperties}>
        <div className="ig-page">
          <header className="page-head">
            <div>
              <span className="page-eyebrow">Connected apps</span>
              <h1>Integrations</h1>
              <p>Connect the tools your roofing office and crews already use: payments, measurements, messaging and email.</p>
            </div>
            <div className="page-actions">
            <span className="ig-count">
              <b>{configurationKnown ? configured.length : "—"}</b> / {catalog.length} set up
            </span>
            <button
              type="button"
              className="btn outline"
              onClick={() => setRefresh((value) => value + 1)}
              disabled={demo || email.status === "loading"}
              title="Refresh configuration"
              aria-label="Refresh configuration"
            >
              <RefreshCw size={17} className={email.status === "loading" ? "spin" : undefined} /> Refresh
            </button>
            </div>
          </header>

          <div className={cx("lp-notice igx-notice", configurationKnown ? "accent" : email.status === "error" ? "red" : "")} role="status">
            <Info size={16} />
            <span>{configurationMessage}</span>
          </div>

          <div className="seg igx-tabs" role="group" aria-label="Integration views">
            {tabs.map((tab) => (
              <button key={tab.id} type="button" className={cx(activeTab === tab.id && "on")} aria-pressed={activeTab === tab.id} onClick={() => selectTab(tab.id)}>
                <tab.icon size={16} />
                <span>{tab.label}</span>
                {tab.id === "configured" && configurationKnown ? <em>{configured.length}</em> : null}
              </button>
            ))}
          </div>

          {activeTab === "marketplace" && featured.length > 0 && (
            <section className="ig-featured" aria-label="Built for roofing">
              {featured.map((item, i) => (
                <div key={item.id} className="card ig-feat" style={{ "--lc": brandColor(item), "--d": `${80 + i * 80}ms` } as CSSProperties}>
                  <span className="ig-feat-glow" aria-hidden="true" />
                  <div className="ig-feat-top">
                    <Logo item={item} size={54} />
                    <Chip tone="amber"><Home size={11} strokeWidth={2.4} /> Roofing pick</Chip>
                  </div>
                  <h4>{item.name}</h4>
                  <p>{item.description}</p>
                  <div className="ig-feat-foot">
                    <Chip tone={statusTone[item.status]}>{statusLabels[item.status]}</Chip>
                    {action(item, true)}
                  </div>
                </div>
              ))}
            </section>
          )}

          {unavailable ? (
            <section className="card igx-unavailable">
              <header className="card-head">
                <div>
                  <h3>{unavailable.heading}</h3>
                  <p>{unavailable.sub}</p>
                </div>
                <div className="card-actions"><Chip tone="muted">Not supported yet</Chip></div>
              </header>
              <div className="empty">
                <span className="empty-ic"><unavailable.icon size={22} /></span>
                <h3 className="igx-empty-title">{unavailable.title}</h3>
                <p>{unavailable.body}</p>
              </div>
            </section>
          ) : (
            <>
              <div ref={catalogRef} className="toolbar ig-toolbar igx-toolbar">
                <label className="igx-select">
                  <span className="sr-only">Integration category</span>
                  <select aria-label="Integration category" value={activeCategory} onChange={(event) => setActiveCategory(event.target.value as IntegrationCategory)}>
                    {categories.map((category) => (
                      <option key={category} value={category}>{category === "All" ? "All categories" : category}</option>
                    ))}
                  </select>
                  <ChevronDown size={15} />
                </label>
                <span className="grow" />
                <label className="search-input">
                  <Search size={17} />
                  <input ref={searchRef} type="search" aria-label="Search integrations" placeholder="Search integrations…" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />
                </label>
              </div>

              {activeTab === "configured" && !configurationKnown ? (
                <section className="card">
                  <Empty icon={Plug} title="Configured integrations cannot be verified yet." body={configurationMessage} />
                </section>
              ) : visible.length ? (
                <div className="ig-grid">
                  {visible.map((item) => (
                    <article
                      key={item.id}
                      data-integration-id={item.id}
                      className={cx("card ig", item.status === "configured" && "on")}
                      style={{ "--lc": brandColor(item) } as CSSProperties}
                    >
                      <div className="ig-top">
                        <Logo item={item} size={46} />
                        <Chip tone={statusTone[item.status]}>{statusLabels[item.status]}</Chip>
                      </div>
                      <h4>{item.name}</h4>
                      <p>{item.description}</p>
                      <div className="ig-foot">
                        <span className="igx-cat">{item.category}</span>
                        {action(item)}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="card">
                  <Empty
                    icon={Plug}
                    title="No integrations match"
                    body={activeTab === "configured" && !configured.length ? "No mailbox services are configured yet. Available services appear in the catalog." : "Try a different search or category."}
                    action={
                      <button type="button" className="btn sm accent" onClick={() => selectTab("marketplace")}>
                        Show all integrations
                      </button>
                    }
                  />
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
