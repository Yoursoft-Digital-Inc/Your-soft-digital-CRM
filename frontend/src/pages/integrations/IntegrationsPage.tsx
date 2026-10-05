import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Search, CheckCircle2, RefreshCw, Settings, Plug, Webhook, Key, Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { getEmailSettings } from "@/features/settings/services/settings-service";
import { isDemoPath } from "@/features/demo/demo-safety";
import { categories, getIntegrationCatalog, type EmailConfigurationState, type IntegrationCategory, type IntegrationStatus } from "./data";

type TabId = "marketplace" | "connected" | "webhooks" | "api-keys" | "activity";

const tabs = [
    { id: "marketplace", label: "Marketplace", icon: Plug },
    { id: "connected", label: "Configured", icon: CheckCircle2 },
    { id: "webhooks", label: "Webhooks", icon: Webhook },
    { id: "api-keys", label: "API Keys", icon: Key },
    { id: "activity", label: "Activity Log", icon: Activity },
] as const;

const statusLabels: Record<IntegrationStatus, string> = {
    configured: "Configured",
    not_configured: "Not configured",
    coming_soon: "Coming soon",
    loading: "Checking configuration",
    unavailable: "Status unavailable",
};

const unavailableTabs = {
    webhooks: { title: "Outbound webhooks unavailable", description: "Workspace webhook management is not available yet." },
    "api-keys": { title: "API key management unavailable", description: "Workspace API key creation and revocation are not available yet." },
    activity: { title: "Activity log unavailable", description: "No integration activity feed is available. Sync events and delivery history cannot be verified here." },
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
                // Keep only server configuration flags, not mailbox credentials.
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
    const configuredCount = catalog.filter((integration) => integration.status === "configured").length;
    const configurationKnown = email.status === "loaded" && typeof email.smtp === "boolean" && typeof email.imap === "boolean";
    const filteredIntegrations = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return catalog.filter((integration) => (
            (activeTab !== "connected" || integration.status === "configured")
            && (activeCategory === "All" || integration.category === activeCategory)
            && (!query || `${integration.name} ${integration.description} ${integration.category}`.toLowerCase().includes(query))
        ));
    }, [catalog, activeTab, activeCategory, searchQuery]);

    const configurationMessage = email.status === "loading"
        ? "Checking mailbox configuration..."
        : demo
            ? "Demo preview does not load mailbox configuration."
            : !configurationKnown
                ? "Mailbox configuration could not be verified. Your account may not have access, or the service may be unavailable."
                : `${configuredCount} email services configured for your mailbox. Saved configuration does not confirm delivery or sync health.`;

    return (
        <div className="min-h-screen bg-[#F8FAFC]">
            <header className="crm-module-header border-b border-[#E2E8F0] bg-white px-6 py-4">
                <div className="crm-toolbar-row">
                    <div className="flex min-w-0 items-center gap-3">
                        <Plug size={20} className="shrink-0 text-[#0891B2]" />
                        <div className="crm-toolbar-meta">
                            <h1 className="crm-toolbar-title">Integrations</h1>
                            <p className="crm-toolbar-copy">{configurationKnown ? `${configuredCount} configured` : "Configuration status pending or unavailable"}</p>
                        </div>
                    </div>
                    <div className="crm-toolbar-actions">
                        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={demo || email.status === "loading"} className="crm-toolbar-button" title="Refresh configuration" aria-label="Refresh configuration">
                            <RefreshCw size={16} className={email.status === "loading" ? "animate-spin" : ""} />
                        </button>
                        <div className="crm-toolbar-search w-full sm:w-56">
                            <Search className="crm-toolbar-search-icon" />
                            <input type="search" aria-label="Search integrations" placeholder="Search integrations..." value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} className="crm-toolbar-search-input" />
                        </div>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
                <p role="status" className="text-sm text-[#475569]">{configurationMessage}</p>
                <div className="overflow-x-auto border-b border-[#E2E8F0]">
                    <div className="flex min-w-max gap-1" aria-label="Integration views">
                        {tabs.map((tab) => (
                            <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-pressed={activeTab === tab.id} className={cn("flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium", activeTab === tab.id ? "border-[#0891B2] text-[#0891B2]" : "border-transparent text-[#475569]")}>
                                <tab.icon size={16} />{tab.label}
                                {tab.id === "connected" && configurationKnown && <span>{configuredCount}</span>}
                            </button>
                        ))}
                    </div>
                </div>

                {(activeTab === "marketplace" || activeTab === "connected") ? (
                    <>
                        <div className="flex flex-wrap items-center gap-3">
                            <label htmlFor="integration-category" className="text-sm font-medium text-[#475569]">Category</label>
                            <select id="integration-category" value={activeCategory} onChange={(event) => setActiveCategory(event.target.value as IntegrationCategory)} className="max-w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm">
                                {categories.map((category) => <option key={category}>{category}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {filteredIntegrations.map((integration) => (
                                <article key={integration.id} data-integration-id={integration.id} className="flex min-w-0 flex-col gap-3 rounded-md border border-[#E2E8F0] bg-white p-5">
                                    <div className="flex items-center gap-3">
                                        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-md", integration.bgColor)}><integration.icon size={20} className={integration.color} /></span>
                                        <h2 className="min-w-0 break-words text-base font-semibold text-[#0F172A]">{integration.name}</h2>
                                    </div>
                                    <p className="text-sm text-[#475569]">{integration.description}</p>
                                    <span className={cn("text-xs font-medium", integration.status === "configured" ? "text-[#15803D]" : "text-[#64748B]")}>{integration.setupPath ? "Review connection in payment settings" : statusLabels[integration.status]}</span>
                                    {integration.setupPath ? (
                                        <button type="button" onClick={() => navigate(`${demo ? "/demo" : ""}${integration.setupPath}`)} className="mt-auto flex items-center justify-center gap-2 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm font-medium"><Settings size={14} />Payment Settings</button>
                                    ) : integration.settingsKey ? (
                                        <button type="button" disabled={demo} onClick={() => navigate("/settings/email")} className="mt-auto flex items-center justify-center gap-2 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm font-medium disabled:opacity-50">
                                            <Settings size={14} />Email Settings
                                        </button>
                                    ) : <p className="mt-auto text-xs text-[#64748B]">Connection setup is not available.</p>}
                                </article>
                            ))}
                        </div>
                        {filteredIntegrations.length === 0 && <p className="py-10 text-center text-sm text-[#64748B]">{activeTab === "connected" && !configurationKnown ? "Configured integrations cannot be verified yet." : "No integrations match this view."}</p>}
                    </>
                ) : (
                    <section className="border-b border-[#E2E8F0] py-8">
                        <h2 className="text-base font-semibold text-[#0F172A]">{unavailableTabs[activeTab].title}</h2>
                        <p className="mt-2 text-sm text-[#475569]">{unavailableTabs[activeTab].description}</p>
                    </section>
                )}
            </main>
        </div>
    );
}
