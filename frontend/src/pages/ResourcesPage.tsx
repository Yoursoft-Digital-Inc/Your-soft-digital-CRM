import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardList,
  FileText,
  Mail,
  Receipt,
  Sparkles,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import aiRoofEstimatorPreview from "@/assets/ai-roof-estimator-preview.webp";
import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/public-v2/LandingSections";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";

function SectionShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

const resourceGuides = [
  {
    icon: Users,
    title: "Lead capture and follow-up",
    description: "How to turn website, phone, referral, and storm leads into organized roofing opportunities.",
  },
  {
    icon: Calculator,
    title: "AI roof estimate workflow",
    description: "How ZODO moves from property address to roof measurements, pricing, report PDF, and quote PDF.",
  },
  {
    icon: FileText,
    title: "Proposal and quote system",
    description: "How to send professional roofing quotes with scope, totals, signature space, and branded PDFs.",
  },
  {
    icon: ClipboardList,
    title: "Project and job pipeline",
    description: "How roofers track inspection, estimate, permit, production, quality check, completed, and invoiced stages.",
  },
  {
    icon: Receipt,
    title: "Invoicing and collections",
    description: "How to manage taxes, payment records, reminders, and thank-you emails after payment.",
  },
  {
    icon: Mail,
    title: "Client communication",
    description: "How Zodo Mail keeps quotes, invoices, and follow-ups connected to the right lead or client.",
  },
];

const playbookSteps = [
  "Create a lead with property, service, phone, email, source, and follow-up details.",
  "Generate an AI roof estimate and send the quote PDF to the client.",
  "Convert the lead into a client and let the project pipeline carry the job forward.",
  "Track production, documents, invoice, payment, and final customer communication.",
];

export default function ResourcesPage() {
  return (
    <PublicV2Shell>
      <MarketingNavbar />

      <section className="relative overflow-hidden bg-hero-bg py-16 md:py-24">
        <div className="pointer-events-none absolute left-[7%] top-14 h-72 w-72 rounded-full bg-brand-cyan/[0.05] blur-3xl" />
        <div className="pointer-events-none absolute right-[8%] top-16 h-80 w-80 rounded-full bg-brand-orange/[0.04] blur-3xl" />

        <SectionShell className="relative grid items-center gap-10 lg:grid-cols-[0.88fr_1.12fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-cyan/20 bg-brand-cyan/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-cyan">
              Roofing CRM Resources
            </div>
            <h1 className="mt-6 text-5xl font-bold leading-none tracking-[-0.05em] text-foreground md:text-6xl">
              Learn how modern roofers run sales, estimates, jobs, and payments.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-8 text-muted-foreground md:text-lg">
              Practical roofing CRM playbooks for teams that want faster estimates, cleaner proposals, stronger follow-up,
              and one workflow from first lead to final invoice.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/contact">
                  Book a walkthrough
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
              src={aiRoofEstimatorPreview}
              alt="AI roof estimator preview showing a measured roof estimate"
              className="h-[360px] w-full rounded-[1.5rem] object-cover object-center md:h-[500px]"
            />
            <div className="absolute bottom-6 left-6 right-6 rounded-[1.4rem] border border-white/50 bg-white/90 p-5 shadow-[0_16px_40px_rgba(15,23,42,0.12)] backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-cyan/10">
                  <BookOpen className="h-5 w-5 text-brand-cyan" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Featured playbook</p>
                  <p className="text-sm text-muted-foreground">From lead to AI quote in minutes</p>
                </div>
              </div>
            </div>
          </motion.div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell>
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-cyan">What you can learn</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Resources built around real roofing CRM features.
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {resourceGuides.map((guide, index) => {
              const Icon = guide.icon;
              return (
                <motion.article
                  key={guide.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.45, delay: index * 0.05 }}
                  className="group rounded-[1.8rem] border border-border/60 bg-white p-7 shadow-[0_18px_46px_rgba(15,23,42,0.06)] transition hover:-translate-y-1 hover:shadow-[0_24px_58px_rgba(15,23,42,0.08)]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-cyan/15 bg-brand-cyan/[0.06]">
                    <Icon className="h-5 w-5 text-brand-cyan" />
                  </div>
                  <h3 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">{guide.title}</h3>
                  <p className="mt-4 text-sm leading-7 text-muted-foreground">{guide.description}</p>
                  <div className="mt-7 flex items-center gap-2 text-sm font-semibold text-foreground transition group-hover:gap-3">
                    View guide
                    <ArrowRight className="h-4 w-4 text-brand-cyan" />
                  </div>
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
              <Sparkles className="h-4 w-4" />
              Roofing playbook
            </div>
            <h2 className="mt-5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              The simple flow every roofing team should document.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              ZODO resources explain the whole operating rhythm: lead intake, estimate, quote, job delivery, invoice, and
              collection.
            </p>
          </div>

          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-6 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-8">
            <div className="space-y-4">
              {playbookSteps.map((step, index) => (
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 24 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.4, delay: index * 0.05 }}
                  className="flex gap-4 rounded-[1.3rem] border border-border/60 bg-white p-5"
                >
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand-cyan text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <p className="text-sm leading-7 text-foreground/84">{step}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </SectionShell>
      </section>

      <section className="bg-background py-20 md:py-24">
        <SectionShell className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-[2rem] border border-brand-cyan/15 bg-[linear-gradient(135deg,#ECFDF5_0%,#FFFFFF_48%,#ECFEFF_76%,#FFF7ED_100%)] p-8 shadow-[0_24px_70px_rgba(6,182,212,0.10)] md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-green">Built for adoption</p>
            <h2 className="mt-4 text-4xl font-bold tracking-tight text-foreground">
              Give every role the exact roofing workflow they need.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              Owners, sales reps, office admins, estimators, crews, and managers can all learn the same process from the same
              source of truth.
            </p>
          </div>
          <div className="rounded-[2rem] border border-border/60 bg-white p-8 shadow-[0_18px_50px_rgba(15,23,42,0.06)] md:p-10">
            {["Sales scripts and follow-up notes", "Estimate and quote checklist", "Production and permit handoff", "Invoice and payment reminder workflow"].map((item) => (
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
            <h2 className="text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Want the full roofing CRM walkthrough?
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">
              See how ZODO connects lead capture, AI estimating, quote PDFs, jobs, invoices, and client communication.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row">
              <Button asChild size="xl" variant="accent">
                <Link to="/contact">Book a demo</Link>
              </Button>
              <Button asChild size="xl" variant="heroOutline">
                <Link to="/features">See all features</Link>
              </Button>
            </div>
          </div>
        </SectionShell>
      </section>

      <LandingFooter />
    </PublicV2Shell>
  );
}
