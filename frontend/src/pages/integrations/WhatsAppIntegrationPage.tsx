// WhatsApp setup in the Planora template layout: word-style page head, an
// availability notice, provider cards from the Integrations grid and a side
// rail like the template's workflow detail. The workspace has no server-side
// WhatsApp connection yet, so nothing here connects, syncs, stores
// credentials or reads browser storage; the only actions are navigation.
import type { CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, BellRing, CalendarClock, CheckCircle2, HardHat, HelpCircle, Lock, MessageSquare, ShieldCheck } from "lucide-react";
import { isDemoPath } from "@/features/demo/demo-safety";
import "./whatsapp-planora.css";

const providers = [
  { id: "meta", name: "Meta WhatsApp Business", description: "Use a Meta Business account and your own WhatsApp number.", action: "Connect Meta", mark: "M", color: "#1877F2" },
  { id: "twilio", name: "Twilio WhatsApp", description: "Use a Twilio WhatsApp sender for homeowner conversations.", action: "Connect Twilio", mark: "T", color: "#F22F46" },
] as const;

const plannedUses = [
  { icon: CalendarClock, title: "Inspection reminders", body: "Remind homeowners before a roof inspection or adjuster meeting." },
  { icon: HardHat, title: "Crew arrival updates", body: "Let homeowners know when a crew is on the way to the job site." },
  { icon: BellRing, title: "Estimate follow-ups", body: "Follow up on sent estimates from the client record." },
];

export default function WhatsAppIntegrationPage() {
  const { pathname } = useLocation();
  const routePrefix = isDemoPath(pathname) ? "/demo" : "";

  return (
    <div className="pl-tpl wax-root">
      <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as CSSProperties}>
        <div className="wax-page">
          <header className="page-head">
            <div>
              <span className="page-eyebrow">Integrations / WhatsApp</span>
              <h1>WhatsApp Integration</h1>
              <p>Provider setup for homeowner messaging from your roofing workspace.</p>
            </div>
            <div className="page-actions">
              <Link to={`${routePrefix}/workspace/integrations`} className="btn outline">
                <ArrowLeft size={16} /> All integrations
              </Link>
            </div>
          </header>

          <section className="card wax-notice" id="whatsapp-availability" aria-labelledby="wax-availability-heading">
            <span className="wax-notice-ic"><ShieldCheck size={22} /></span>
            <div>
              <h2 id="wax-availability-heading">WhatsApp connection setup unavailable</h2>
              <p role="status">Workspace-managed Meta and Twilio connections are not available yet. This page cannot verify a connected number, sync messages, or send a test message.</p>
            </div>
            <span className="chip sm muted">Coming soon</span>
          </section>

          <div className="wax-layout">
            <div className="wax-primary">
              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>Choose a provider</h3>
                    <p>Connect your own business number once provider setup is available.</p>
                  </div>
                </header>
                <div className="wax-providers">
                  {providers.map((provider) => (
                    <article key={provider.id} data-whatsapp-provider={provider.id} className="ig wax-provider" style={{ "--lc": provider.color } as CSSProperties}>
                      <div className="ig-top">
                        <span className="logo" style={{ width: 46, height: 46, fontSize: 19, "--lc": provider.color } as CSSProperties} aria-hidden="true">{provider.mark}</span>
                        <span className="chip sm muted">Coming soon</span>
                      </div>
                      <h4>{provider.name}</h4>
                      <p>{provider.description}</p>
                      <div className="ig-foot">
                        <button type="button" className="btn sm soft" disabled aria-describedby="whatsapp-availability">
                          <Lock size={14} /> {provider.action}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              <section className="card">
                <header className="card-head">
                  <div>
                    <h3>Planned roofing uses</h3>
                    <p>What a verified WhatsApp connection is intended for. None of these run today.</p>
                  </div>
                </header>
                <ul className="wax-uses">
                  {plannedUses.map((use) => (
                    <li key={use.title}>
                      <span className="wax-use-ic"><use.icon size={18} /></span>
                      <div>
                        <strong>{use.title}</strong>
                        <small>{use.body}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <aside className="wax-rail">
              <section className="card">
                <span className="wax-rail-ic green"><CheckCircle2 size={20} /></span>
                <h3>Connection status</h3>
                <p>No provider connection can be verified on this page.</p>
              </section>
              <section className="card">
                <span className="wax-rail-ic"><MessageSquare size={20} /></span>
                <h3>Messaging costs</h3>
                <p>WhatsApp conversations are billed by your provider (Meta or Twilio) once a connection exists.</p>
              </section>
              <section className="card">
                <span className="wax-rail-ic amber"><HelpCircle size={20} /></span>
                <h3>Need help?</h3>
                <p>Account verification and demo-booking notifications use separate server-managed services when enabled. Their delivery status is not shown here.</p>
                <Link to={`${routePrefix}/support/tickets`} className="link-btn">
                  Contact Support <ArrowRight size={14} />
                </Link>
              </section>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
