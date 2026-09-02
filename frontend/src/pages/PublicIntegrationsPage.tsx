import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileImage,
  Mail,
  MessageCircle,
  Plug,
  Receipt,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Webhook,
} from "lucide-react";
import { Link } from "react-router-dom";

import aiRoofEstimateHero from "@/assets/ai-roof-estimate-hero.webp";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/public-v2/LandingSections";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";

function SectionShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

const integrationStories = [
  {
    icon: Mail,
    title: "Email and Zodo Mail",
    description: "Send quotes, invoices, OTPs, and follow-ups from the tenant company identity, not a generic sender.",
  },
  {
    icon: CalendarDays,
    title: "Calendar and scheduling",
    description: "Connect inspections, meetings, production dates, reminders, and field appointments to the CRM timeline.",
  },
  {
    icon: FileImage,
    title: "Roof imagery and reports",
    description: "Keep AI roof measurements, EagleView-style imagery, estimate PDFs, and quote PDFs tied to the client record.",
  },
  {
    icon: Receipt,
    title: "Invoices and payments",
    description: "Support clean billing with tax controls, payment records, due reminders, and payment thank-you emails.",
  },
  {
    icon: MessageCircle,
    title: "Client communication",
    description: "Keep quote questions, job updates, invoice conversations, and follow-ups connected to leads and clients.",
  },
  {
    icon: Webhook,
    title: "Automation and APIs",
    description: "Prepare CRM events for custom handoffs, reporting, notifications, and future workflow automations.",
  },
];

const connectedWorkflow = [
  {
    title: "Lead comes in",
    description: "Source, contact, address, service, and follow-up data enter the CRM.",
    icon: Plug,
  },
  {
    title: "Estimate is generated",
    description: "AI measurements, material pricing, report PDF, and quote PDF are created.",
    icon: Sparkles,
  },
  {
    title: "Job moves forward",
    description: "Project, calendar, files, invoice, and communication stay connected.",
    icon: RefreshCcw,
  },
];

const integrationBenefits = [
  "No double entry between estimates, quotes, projects, and invoices.",
  "Client emails can include the right quote PDF automatically.",
  "Company profile, logo, sender name, and workspace settings stay consistent.",
  "Projects keep inspection, estimate, quote, and invoice documents in one place.",
  "Managers can see the connected journey from lead to collected payment.",
];

export default function PublicIntegrationsPage() {
  return (
    <PublicV2Shell>
      <MarketingNavbar />

      <section className="relative overflow-hidden bg-hero-bg py-16 md:py-24">
        <div className="pointer-events-none absolute left-[7%] top-14 h-72 w-72 rounded-full bg-brand-cyan/[0.05] blur-3xl" />
        <div className="pointer-events-none absolute right-[9%] top-16 h-80 w-80 rounded-full bg-brand-orange/[0.04] blur-3xl" />

        <SectionShell className="relative grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-cyan/20 bg-brand-cyan/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-cyan">
              Roofing CRM Integrations
            </div>
            <h1 className="mt-6 text-5xl font-bold leading-none tracking-[-0.05em] text-foreground md:text-6xl">
              Connect the tools that keep roofing jobs moving.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-8 text-muted-foreground md:text-lg">
              ZODO connects email, scheduling, roof imagery, estimates, quotes, invoices, payments, files, and automation so
              roofers can work from one customer journey.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/contact">
                  Request integration
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="xl" variant="heroOutline">
                <Link to="/features">Explore features</Link>
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.08 }}
            className="relative overflow-hidden rounded-[2rem] border border-brand-cyan/15 bg-white p-3 shadow-[0_24px_70px_rgba(6,182,212,0.13)]"
          >
            <img
              src={aiRoofEstimateHero}
              alt="AI roof estimate and roofing workflow preview"
              className="h-[360px] w-full rounded-[1.5rem] object-cover object-center md:h-[500px]"
            />
            <div className="absolute bottom-6 left-6 right-6 rounded-[1.4rem] border border-white/50 bg-white/90 p-5 shadow-[0_16px_40px_rgba(15,23,42,0.12)] backdrop-blur">
              <div className="flex flex-wrap items-center gap-3">
                {["CRM", "Estimator", "Quotes", "Calendar", "Invoices"].map((item) => (
                  <span key={item} className="rounded-full border border-brand-cyan/15 bg-brand-cyan/10 px-3 py-1.5 text-xs font-semibold text-brand-cyan">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell>
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-cyan">Connected features</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Integrations that support the roofing workflow, not just app logos.
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {integrationStories.map((story, index) => {
              const Icon = story.icon;
              return (
                <motion.article
                  key={story.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.45, delay: index * 0.05 }}
                  className="rounded-[1.8rem] border border-border/60 bg-white p-7 shadow-[0_18px_46px_rgba(15,23,42,0.06)] transition hover:-translate-y-1 hover:shadow-[0_24px_58px_rgba(15,23,42,0.08)]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-cyan/15 bg-brand-cyan/[0.06]">
                    <Icon className="h-5 w-5 text-brand-cyan" />
                  </div>
                  <h3 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">{story.title}</h3>
                  <p className="mt-4 text-sm leading-7 text-muted-foreground">{story.description}</p>
                </motion.article>
              );
            })}
          </div>
        </SectionShell>
      </section>

      <section className="bg-hero-bg py-20 md:py-24">
        <SectionShell className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-green/20 bg-brand-green/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-green">
              <RefreshCcw className="h-4 w-4" />
              Connected journey
            </div>
            <h2 className="mt-5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              One customer journey from first click to final payment.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Integrations are valuable when they reduce handoffs. ZODO keeps the important roofing data attached to the lead,
              client, project, quote, invoice, and communication history.
            </p>
          </div>

          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-6 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-8">
            <div className="grid gap-4">
              {connectedWorkflow.map((step, index) => {
                const Icon = step.icon;
                return (
                  <motion.div
                    key={step.title}
                    initial={{ opacity: 0, x: 24 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.4, delay: index * 0.05 }}
                    className="flex gap-4 rounded-[1.3rem] border border-border/60 bg-white p-5"
                  >
                    <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-cyan/10">
                      <Icon className="h-5 w-5 text-brand-cyan" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold tracking-tight text-foreground">{step.title}</h3>
                      <p className="mt-1 text-sm leading-7 text-muted-foreground">{step.description}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-8 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-green">Why it matters</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
              Roofing teams should not copy the same data five times.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              The right integrations help sales, estimating, office, production, and finance work from the same customer truth.
            </p>
          </div>
          <div className="rounded-[2rem] border border-border/60 bg-white p-8 shadow-[0_18px_50px_rgba(15,23,42,0.06)] md:p-10">
            {integrationBenefits.map((item) => (
              <div key={item} className="flex items-start gap-3 border-b border-border/60 py-4 last:border-b-0">
                <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-brand-green" />
                <p className="text-sm leading-7 text-foreground/84">{item}</p>
              </div>
            ))}
          </div>
        </SectionShell>
      </section>

      <section className="bg-hero-bg py-20 md:py-24">
        <SectionShell className="text-center">
          <div className="mx-auto max-w-3xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-orange/20 bg-brand-orange/10">
              <ShieldCheck className="h-6 w-6 text-brand-orange" />
            </div>
            <h2 className="mt-6 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Need a specific roofing integration?
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Tell us the tool your team uses today. We will map where it belongs in the ZODO roofing CRM workflow.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/contact">Request integration</Link>
              </Button>
              <Button asChild size="xl" variant="heroOutline">
                <Link to="/resources">View resources</Link>
              </Button>
            </div>
          </div>
        </SectionShell>
      </section>

      <LandingFooter />
    </PublicV2Shell>
  );
}
