import { ArrowRight, BarChart3, LineChart, PieChart, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { LandingFooter } from "@/components/public-v2/LandingSections";
import { MarketingNavbar } from "@/components/public-v2/MarketingNavbar";
import { PublicV2Shell } from "@/components/public-v2/PublicV2Shell";

const reportTypes = [
  { icon: LineChart, title: "Sales performance", body: "Track pipeline value, win rate, response time, and revenue by salesperson and source." },
  { icon: BarChart3, title: "Job and production", body: "Review job volume, stage movement, inspections, completion, and team workload." },
  { icon: PieChart, title: "Financial visibility", body: "Compare estimates, invoices, payments, overdue balances, and collected revenue." },
];

export default function ProductReportsPage() {
  return (
    <PublicV2Shell>
      <MarketingNavbar />
      <main>
        <section className="border-b border-border/60 bg-hero-bg py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-cyan">Reports and analytics</p>
            <h1 className="mt-5 max-w-4xl text-5xl font-bold leading-tight text-foreground md:text-7xl">Know what is moving your roofing business forward.</h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">Turn live CRM, job, and finance data into clear operational reports without exporting disconnected spreadsheets.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild><Link to="/demo/reports">Explore sample reports <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
              <Button asChild variant="outline"><Link to="/book-demo">Book a walkthrough</Link></Button>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
          <div className="grid gap-6 md:grid-cols-3">
            {reportTypes.map(({ icon: Icon, title, body }) => (
              <article key={title} className="border-t-2 border-brand-cyan pt-6">
                <Icon className="h-6 w-6 text-brand-cyan" />
                <h2 className="mt-5 text-2xl font-bold text-foreground">{title}</h2>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-16 flex gap-4 border-y border-border py-8">
            <ShieldCheck className="h-6 w-6 shrink-0 text-brand-green" />
            <p className="max-w-3xl text-sm leading-7 text-muted-foreground">Reports follow the same tenant and role permissions as the underlying CRM records. Public visitors see sample data only.</p>
          </div>
        </section>
      </main>
      <LandingFooter />
    </PublicV2Shell>
  );
}
