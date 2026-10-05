import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, HelpCircle, MessageSquare, Plug } from "lucide-react";

import { isDemoPath } from "@/features/demo/demo-safety";

const providers = [
  { id: "meta", name: "Meta WhatsApp Business", action: "Connect Meta" },
  { id: "twilio", name: "Twilio WhatsApp", action: "Connect Twilio" },
] as const;

export default function WhatsAppIntegrationPage() {
  const { pathname } = useLocation();
  const routePrefix = isDemoPath(pathname) ? "/demo" : "";

  // Browser-local connection records are not proof of a provider connection.
  // No workspace connection API is implemented; do not collect credentials.
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="crm-module-header border-b border-[#E2E8F0] bg-white px-6 py-4">
        <div className="crm-toolbar-row">
          <div className="flex min-w-0 items-center gap-3">
            <MessageSquare size={20} className="shrink-0 text-[#15803D]" />
            <div className="crm-toolbar-meta">
              <h1 className="crm-toolbar-title">WhatsApp Integration</h1>
              <p className="crm-toolbar-copy">Workspace provider setup</p>
            </div>
          </div>
          <Link to={`${routePrefix}/workspace/integrations`} className="crm-toolbar-button">
            <ArrowLeft size={16} />Integrations
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <section className="border-b border-[#E2E8F0] pb-6" aria-labelledby="whatsapp-availability">
          <h2 id="whatsapp-availability" className="text-base font-semibold text-[#0F172A]">
            WhatsApp connection setup unavailable
          </h2>
          <p role="status" className="mt-2 text-sm leading-6 text-[#475569]">
            Workspace-managed Meta and Twilio connections are not available yet. This page cannot verify a connected number, sync messages, or send a test message.
          </p>
          <p className="mt-2 text-sm leading-6 text-[#475569]">
            Previously saved browser-local records are not verified provider connections. Do not enter provider credentials here.
          </p>
        </section>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {providers.map((provider) => (
            <article key={provider.id} data-whatsapp-provider={provider.id} className="flex min-w-0 flex-col gap-3 rounded-md border border-[#E2E8F0] bg-white p-5">
              <h2 className="break-words text-base font-semibold text-[#0F172A]">{provider.name}</h2>
              <p className="text-sm text-[#64748B]">Coming soon</p>
              <button type="button" disabled aria-describedby="whatsapp-availability" className="mt-auto flex items-center justify-center gap-2 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm font-medium text-[#64748B] disabled:cursor-not-allowed disabled:opacity-60">
                <Plug size={16} />{provider.action}
              </button>
            </article>
          ))}
        </div>

        <section className="border-t border-[#E2E8F0] pt-6">
          <h2 className="text-base font-semibold text-[#0F172A]">Platform-managed WhatsApp</h2>
          <p className="mt-2 text-sm leading-6 text-[#475569]">
            Account verification and demo-booking notifications use separate server-managed services when enabled. Their configuration and delivery status are not shown here.
          </p>
          <Link to={`${routePrefix}/support/tickets`} className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#0891B2]">
            <HelpCircle size={16} />Contact Support
          </Link>
        </section>
      </main>
    </div>
  );
}
