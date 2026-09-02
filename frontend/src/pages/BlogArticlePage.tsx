import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/public-v2/LandingSections";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";
import NotFound from "@/pages/NotFound";

const articles = {
  "faster-roofing-estimates": {
    category: "Estimating",
    title: "How to create accurate roofing estimates without slowing down sales",
    summary: "A practical workflow for moving from property details to measurements, scope, pricing, and a customer-ready quote.",
    points: [
      "Capture the property address, roof type, damage notes, and customer priorities once.",
      "Use consistent material, labor, waste, tax, and margin assumptions across every estimator.",
      "Review measurements and scope before generating a branded proposal.",
      "Keep estimate approval, job creation, invoice, and payment records connected.",
    ],
  },
  "faster-lead-response": {
    category: "Sales CRM",
    title: "Why faster lead response wins more roofing jobs",
    summary: "Use assignment rules, tasks, email, and calendar follow-ups to make every new roofing inquiry actionable.",
    points: [
      "Route new leads to the right salesperson while customer intent is still high.",
      "Create an inspection task and follow-up date as part of lead intake.",
      "Keep email, call notes, estimates, and status changes in one timeline.",
      "Measure response time and conversion rate by source and representative.",
    ],
  },
  "roofing-team-management": {
    category: "Operations",
    title: "A clearer way to coordinate roofing sales, office, and field teams",
    summary: "Give every role the customer, job, schedule, files, and financial context needed for a clean handoff.",
    points: [
      "Define roles and permissions around real responsibilities.",
      "Assign owners for inspection, estimating, production, invoicing, and collection.",
      "Use shared files and job stages instead of disconnected chats and spreadsheets.",
      "Review workload, overdue tasks, inspections, and jobs from one dashboard.",
    ],
  },
} as const;

export default function BlogArticlePage() {
  const { slug = "" } = useParams();
  const article = articles[slug as keyof typeof articles];

  if (!article) return <NotFound />;

  return (
    <PublicV2Shell>
      <MarketingNavbar />
      <article>
        <header className="border-b border-border/60 bg-hero-bg py-14 md:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <Link to="/blog" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-cyan hover:text-foreground">
              <ArrowLeft className="h-4 w-4" /> Back to blog
            </Link>
            <p className="mt-10 text-xs font-bold uppercase tracking-[0.2em] text-brand-cyan">{article.category}</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight text-foreground md:text-6xl">{article.title}</h1>
            <p className="mt-6 max-w-3xl text-lg leading-8 text-muted-foreground">{article.summary}</p>
          </div>
        </header>

        <div className="mx-auto grid max-w-4xl gap-10 px-4 py-14 sm:px-6 md:py-20">
          <img
            src="/landing/roofinghousemeasurement.webp"
            alt="Roofing measurements and estimating workflow"
            className="aspect-[16/8] w-full rounded-lg object-cover"
            loading="eager"
          />
          <section>
            <h2 className="text-3xl font-bold text-foreground">A repeatable workflow</h2>
            <p className="mt-4 text-base leading-8 text-muted-foreground">
              The best CRM process removes duplicate entry and gives the next person enough context to act. These four practices keep the customer lifecycle moving without hiding important decisions.
            </p>
            <div className="mt-8 divide-y divide-border rounded-lg border border-border bg-white px-5">
              {article.points.map((point) => (
                <div key={point} className="flex gap-3 py-5">
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-brand-green" />
                  <p className="leading-7 text-foreground/85">{point}</p>
                </div>
              ))}
            </div>
          </section>
          <section className="flex flex-col items-start justify-between gap-5 border-t border-border pt-10 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold text-foreground">See the workflow with your own team</h2>
              <p className="mt-2 text-sm text-muted-foreground">Walk through leads, estimates, jobs, invoices, and reporting in one session.</p>
            </div>
            <Button asChild>
              <Link to="/book-demo">Book a demo <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </section>
        </div>
      </article>
      <LandingFooter />
    </PublicV2Shell>
  );
}
