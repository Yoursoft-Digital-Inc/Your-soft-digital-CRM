import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  Mail,
  ShieldCheck,
  Smartphone,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";
import { LandingFooter } from "@/components/public-v2/LandingSections";

function SectionShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

const featureGroups = [
  {
    icon: Calculator,
    title: "AI Roof Estimator",
    description:
      "Generate roof measurements, materials, estimate reports, and client-ready quote PDFs from one guided estimator flow.",
    points: ["Satellite-based measurements", "Quote PDF auto-generation", "Client email with quote attachment"],
    iconWrap: "border-brand-cyan/20 bg-brand-cyan/10",
    iconColor: "text-brand-cyan",
  },
  {
    icon: Users,
    title: "Lead & Client CRM",
    description:
      "Capture roofing leads, convert them into clients, preserve source history, and keep every activity tied to the right record.",
    points: ["Lead pipeline", "Client profiles", "Contacts, notes, and inspection history"],
    iconWrap: "border-brand-green/20 bg-brand-green/10",
    iconColor: "text-brand-green",
  },
  {
    icon: FileText,
    title: "Proposals & Quotes",
    description:
      "Create polished roofing proposals with estimate totals, scope, signature space, and branded PDF output.",
    points: ["Quote builder", "Branded PDF templates", "Signature-ready proposal pages"],
    iconWrap: "border-brand-orange/20 bg-brand-orange/10",
    iconColor: "text-brand-orange",
  },
  {
    icon: ClipboardList,
    title: "Projects & Jobs",
    description:
      "Move from converted lead to job delivery with project stages, permits, crew readiness, production, and quality checks.",
    points: ["Kanban job pipeline", "Stage skip notes", "Inspection and estimate files stored on projects"],
    iconWrap: "border-brand-cyan/20 bg-brand-cyan/10",
    iconColor: "text-brand-cyan",
  },
  {
    icon: CreditCard,
    title: "Invoicing & Payments",
    description:
      "Build invoices from company profile data, control GST/PST, record payments, and trigger payment communication.",
    points: ["Live invoice totals", "Flexible tax controls", "Payment receipt emails"],
    iconWrap: "border-brand-green/20 bg-brand-green/10",
    iconColor: "text-brand-green",
  },
  {
    icon: Mail,
    title: "Zodo Mail",
    description:
      "Send tenant-branded email from the CRM with compose workflows, quote attachments, and client context.",
    points: ["Tenant sender identity", "CRM-linked compose", "Quote and report attachments"],
    iconWrap: "border-brand-orange/20 bg-brand-orange/10",
    iconColor: "text-brand-orange",
  },
  {
    icon: Bot,
    title: "Ask Zodo AI",
    description:
      "Ask questions about business health, pipeline, leads, clients, contacts, and CRM records with contextual answers.",
    points: ["Business overview", "CRM record lookup", "Safe confirmation for updates"],
    iconWrap: "border-brand-cyan/20 bg-brand-cyan/10",
    iconColor: "text-brand-cyan",
  },
  {
    icon: Smartphone,
    title: "Team, Roles & Mobile",
    description:
      "Manage staff, roles, employee details, documents, and field-ready workflows for teams on the move.",
    points: ["Employee profiles", "Role permissions", "Mobile-friendly operations"],
    iconWrap: "border-brand-green/20 bg-brand-green/10",
    iconColor: "text-brand-green",
  },
];

const workflowSteps = [
  {
    icon: Zap,
    title: "Capture",
    description: "A lead enters the CRM with source, contact, property, service, and follow-up details.",
  },
  {
    icon: Calculator,
    title: "Estimate",
    description: "AI Roof Estimator calculates roof data, pricing, report PDF, and quote PDF.",
  },
  {
    icon: Workflow,
    title: "Deliver",
    description: "The lead becomes a client, a project is created, and the job moves through production stages.",
  },
  {
    icon: CreditCard,
    title: "Collect",
    description: "Invoices, reminders, payment records, and thank-you emails close the revenue loop.",
  },
];

const automationItems = [
  "Auto-create projects when a lead converts into a client.",
  "Store inspection, estimate, and quote PDFs against the right project.",
  "Advance project stages when estimates, permits, production, and invoices are completed.",
  "Send quote PDFs to clients after AI estimate generation.",
  "Trigger invoice reminders two days before due date and after payment recording.",
  "Keep tenant branding, company profile, logo, sender name, and team access connected.",
];

function FeatureCommandCenter() {
  const stages = ["Lead", "Estimate", "Proposal", "Job", "Invoice"];

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_44%,#ECFEFF_74%,#FFF7ED_100%)] p-5 shadow-[0_24px_70px_rgba(6,182,212,0.12)] md:p-7">
      <div className="absolute -right-12 top-10 h-40 w-40 rounded-full bg-brand-orange/10 blur-3xl" />
      <div className="absolute -bottom-14 left-8 h-44 w-44 rounded-full bg-brand-cyan/12 blur-3xl" />

      <div className="relative rounded-[1.5rem] border border-border/60 bg-white/88 p-5 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand-cyan">Live workflow</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground">Roof Replacement - John Doe</h2>
          </div>
          <span className="rounded-full border border-brand-green/20 bg-brand-green/10 px-3 py-1 text-xs font-semibold text-brand-green">
            Active
          </span>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
          {stages.map((stage, index) => (
            <div key={stage} className="rounded-2xl border border-border/60 bg-card p-3">
              <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    index < 3 ? "bg-brand-cyan text-white" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {index + 1}
                </span>
                <span className="text-sm font-semibold text-foreground">{stage}</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className={`h-full rounded-full ${index < 3 ? "w-full bg-brand-cyan" : "w-1/3 bg-brand-orange/45"}`} />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_0.8fr]">
          <div className="rounded-2xl border border-brand-cyan/15 bg-brand-cyan/[0.06] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-card">
                <Bot className="h-5 w-5 text-brand-cyan" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Ask Zodo AI</p>
                <p className="text-xs text-muted-foreground">Context pulled from CRM records</p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              "Show me this lead, skipped project steps, overdue tasks, quote status, and next action."
            </p>
          </div>

          <div className="rounded-2xl border border-border/60 bg-card p-4">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-700">Automation</p>
            <div className="mt-4 space-y-3">
              {["Quote emailed", "Project updated", "Invoice ready"].map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-brand-green" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FeaturesPage() {
  return (
    <PublicV2Shell>
      <MarketingNavbar />

      <section className="relative overflow-hidden bg-hero-bg py-16 md:py-24">
        <div className="pointer-events-none absolute left-[8%] top-14 h-72 w-72 rounded-full bg-brand-cyan/[0.05] blur-3xl" />
        <div className="pointer-events-none absolute right-[10%] top-16 h-80 w-80 rounded-full bg-brand-orange/[0.04] blur-3xl" />

        <SectionShell className="relative grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-cyan/20 bg-brand-cyan/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-800">
              Features
            </div>
            <h1 className="mt-6 text-5xl font-bold leading-none tracking-[-0.05em] text-foreground md:text-6xl">
              Every roofing workflow in one clean operating system.
            </h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-muted-foreground md:text-lg">
              ZODO connects AI estimating, CRM, proposals, jobs, invoices, communication, reporting, and team operations so
              roofing teams can move from first lead to final payment without scattered tools.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/signup">
                  Start free trial
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="xl" variant="heroOutline">
                <Link to="/contact">Book a demo</Link>
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06 }}
          >
            <FeatureCommandCenter />
          </motion.div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell>
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-800">Core modules</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Built around how roofing companies actually work.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Each feature can stand alone, but the real power is how the data moves automatically between them.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {featureGroups.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.article
                  key={item.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.45, delay: index * 0.04 }}
                  className="flex h-full flex-col rounded-[1.6rem] border border-border/60 bg-card p-6 shadow-[0_16px_42px_rgba(15,23,42,0.05)]"
                >
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${item.iconWrap}`}>
                    <Icon className={`h-5 w-5 ${item.iconColor}`} />
                  </div>
                  <h3 className="mt-5 text-xl font-semibold tracking-tight text-foreground">{item.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.description}</p>
                  <div className="mt-5 space-y-3">
                    {item.points.map((point) => (
                      <div key={point} className="flex items-start gap-2 text-sm text-foreground/82">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand-green" />
                        <span>{point}</span>
                      </div>
                    ))}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </SectionShell>
      </section>

      <section className="bg-hero-bg py-20 md:py-24">
        <SectionShell>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-800">End-to-end flow</p>
              <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
                From lead to paid invoice with fewer manual handoffs.
              </h2>
              <p className="mt-5 text-base leading-8 text-muted-foreground">
                The feature set is designed as one connected job lifecycle: sales captures the opportunity, estimating prices
                it, production delivers it, and finance closes it.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {workflowSteps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <motion.div
                    key={step.title}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.45, delay: index * 0.06 }}
                    className="rounded-[1.6rem] border border-border/60 bg-card p-6 shadow-[0_16px_42px_rgba(15,23,42,0.05)]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-cyan/15 bg-brand-cyan/[0.06]">
                        <Icon className="h-5 w-5 text-brand-cyan" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
                          Step {index + 1}
                        </p>
                        <h3 className="text-xl font-semibold tracking-tight text-foreground">{step.title}</h3>
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-7 text-muted-foreground">{step.description}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-8 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-green/20 bg-brand-green/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-green">
              <ShieldCheck className="h-4 w-4" />
              Automation ready
            </div>
            <h2 className="mt-5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Smart automation without losing control.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              ZODO automates the repetitive work around CRM, estimates, projects, email, and invoices while keeping important
              changes visible to the team.
            </p>
          </div>

          <div className="rounded-[2rem] border border-border/60 bg-card p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] md:p-8">
            <div className="grid gap-4">
              {automationItems.map((item, index) => (
                <motion.div
                  key={item}
                  initial={{ opacity: 0, x: 20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.4, delay: index * 0.04 }}
                  className="flex items-start gap-3 rounded-2xl border border-border/60 bg-hero-bg p-4"
                >
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-cyan/10">
                    <CheckCircle2 className="h-4 w-4 text-brand-cyan" />
                  </div>
                  <p className="text-sm leading-7 text-foreground/84">{item}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </SectionShell>
      </section>

      <section className="bg-hero-bg py-20 md:py-24">
        <SectionShell className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-8 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-green">Why it works</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
              ZODO keeps the whole roofing business in one place.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Leads, estimates, proposals, projects, employees, invoices, email, files, and AI answers all share the same
              workspace context.
            </p>
          </div>
          <div className="rounded-[2rem] border border-border/60 bg-card p-8 shadow-[0_18px_50px_rgba(15,23,42,0.06)] md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-800">Next step</p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              See the complete workflow with your roofing team.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Walk through a real lead, AI estimate, quote email, job pipeline, invoice, and payment flow with the same ZODO
              theme and system.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/contact">Book a demo</Link>
              </Button>
              <Button asChild size="xl" variant="heroOutline">
                <Link to="/pricing">See pricing</Link>
              </Button>
            </div>
          </div>
        </SectionShell>
      </section>

      <LandingFooter />
    </PublicV2Shell>
  );
}
