import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, MessageSquare, Plug, ShieldCheck } from "lucide-react";
import { isDemoPath } from "@/features/demo/demo-safety";
import "./whatsapp-reference.css";

const providers = [
  { id: "meta", name: "Meta WhatsApp Business", description: "Use a Meta Business account and your own WhatsApp number.", action: "Connect Meta", mark: "M" },
  { id: "twilio", name: "Twilio WhatsApp", description: "Connect a Twilio sender for customer conversations.", action: "Connect Twilio", mark: "T" },
] as const;

export default function WhatsAppIntegrationPage() {
  const { pathname } = useLocation();
  const routePrefix = isDemoPath(pathname) ? "/demo" : "";

  return (
    <div className="wi-page min-h-screen bg-[#F8FAFC]">
      <header className="crm-module-header wi-toolbar">
        <div className="crm-toolbar-row">
          <div className="flex min-w-0 items-center gap-3"><Plug size={20} className="text-[#6c5ce7]" /><div className="crm-toolbar-meta"><h1 className="crm-toolbar-title">Integrations Hub</h1><p className="crm-toolbar-copy">Workspace / Integrations / WhatsApp</p></div></div>
          <Link to={`${routePrefix}/workspace/integrations`} className="crm-toolbar-button"><ArrowLeft size={16} />Integrations</Link>
        </div>
      </header>
      <main className="wi-main">
        <div className="wi-page-heading"><span className="wi-page-icon"><MessageSquare size={23} /></span><div><h1>WhatsApp Integration</h1><p>Provider setup for customer messaging</p></div></div>
        <section className="wi-hero" aria-labelledby="wi-hero-title"><div className="wi-hero-copy"><span>COMMUNICATION INTEGRATION</span><h2 id="wi-hero-title">Connect with customers.<br /><em>From one workspace.</em></h2><p>WhatsApp Business setup is being prepared for workspace managed connections.</p></div><div className="wi-hero-art" aria-hidden="true"><svg viewBox="0 0 360 230" fill="none"><circle cx="195" cy="104" r="92" fill="#dcd5fb" /><rect x="144" y="29" width="114" height="169" rx="19" fill="#5e4dd6" /><rect x="151" y="40" width="100" height="140" rx="10" fill="#fff" /><rect x="161" y="61" width="66" height="23" rx="11" fill="#e9f8ed" /><rect x="176" y="96" width="65" height="23" rx="11" fill="#eeeaff" /><rect x="161" y="131" width="71" height="23" rx="11" fill="#e9f8ed" /><circle cx="201" cy="190" r="5" fill="#c9bfff" /><circle cx="96" cy="85" r="27" fill="#fff" /><path d="m86 85 7 7 14-15" stroke="#22a06b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="295" cy="130" r="23" fill="#fff" /><path d="M285 130h20m-10-10v20" stroke="#6c5ce7" strokeWidth="4" strokeLinecap="round" /></svg></div></section>
        <div className="wi-layout"><div className="wi-primary"><section className="wi-notice" id="whatsapp-availability" aria-labelledby="wi-availability-heading"><span className="wi-notice-icon"><ShieldCheck size={22} /></span><div><h2 id="wi-availability-heading">Connection setup is not available yet</h2><p role="status">Workspace managed Meta and Twilio connections are not available. This page cannot verify a connected number, sync messages, or send a test message.</p></div></section><div className="wi-providers"><div className="wi-section-heading"><div><h2>Choose a provider</h2><p>Connect your own business number when provider setup becomes available.</p></div></div><div className="wi-provider-grid">{providers.map((provider) => <article key={provider.id} data-whatsapp-provider={provider.id} className="wi-provider"><div className="wi-provider-top"><span className={`wi-provider-logo wi-${provider.id}`}>{provider.mark}</span><span className="wi-coming">Coming soon</span></div><h3>{provider.name}</h3><p>{provider.description}</p><button type="button" disabled aria-describedby="whatsapp-availability"><Plug size={15} />{provider.action}<ArrowRight size={14} /></button></article>)}</div></div></div><aside className="wi-rail"><section><span className="wi-rail-icon"><CheckCircle2 size={20} /></span><h3>Connection status</h3><p>No provider connection can be verified on this page.</p></section><section><span className="wi-rail-icon"><HelpCircle size={20} /></span><h3>Need help?</h3><p>Account verification and demo booking notifications use separate server managed services when enabled. Their delivery status is not shown here.</p><Link to={`${routePrefix}/support/tickets`}>Contact Support <ArrowRight size={14} /></Link></section></aside></div>
      </main>
    </div>
  );
}
