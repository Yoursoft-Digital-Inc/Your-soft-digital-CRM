import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CircleDollarSign,
  FileClock,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getInsuranceClaims,
  type InsuranceClaimEntity,
} from "@/features/leads/services/insurance-claims-service";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-success-soft text-[#168653]",
  denied: "bg-destructive-soft text-[#C53D49]",
  "in review": "bg-warning-soft text-[#B26A10]",
  supplement: "bg-primary-soft text-primary",
  open: "bg-info-soft text-[#3578C5]",
  closed: "bg-soft text-ink-2",
};

function currency(value: number | null): string {
  if (value == null) return "Not entered";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(value);
}

function displayStatus(claim: InsuranceClaimEntity): string {
  return claim.claimStatus?.trim() || "Open";
}

function leadName(claim: InsuranceClaimEntity): string {
  const person = [claim.lead?.firstName, claim.lead?.lastName].filter(Boolean).join(" ");
  return person || claim.lead?.companyName || "Lead unavailable";
}

function leadAddress(claim: InsuranceClaimEntity): string {
  return [
    claim.lead?.propertyAddress,
    claim.lead?.city,
    claim.lead?.state,
    claim.lead?.zipCode,
  ].filter(Boolean).join(", ");
}

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-semibold",
        STATUS_STYLES[key] || STATUS_STYLES.open,
      )}
    >
      {status}
    </span>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading insurance claims">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 bg-[var(--zcrm-border)]" />
        ))}
      </div>
      <div className="rounded-lg border border-[var(--zcrm-border)] bg-[var(--zcrm-surface)] p-4">
        <Skeleton className="mb-4 h-10 w-full max-w-sm bg-[var(--zcrm-border)]" />
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 bg-[var(--zcrm-border)]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function InsuranceClaimsPage() {
  const navigate = useNavigate();
  const [claims, setClaims] = useState<InsuranceClaimEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const loadClaims = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setClaims(await getInsuranceClaims());
    } catch {
      setError("Insurance claims could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  const statusOptions = useMemo(
    () => Array.from(new Set(claims.map(displayStatus))).sort(),
    [claims],
  );

  const filteredClaims = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return claims.filter((claim) => {
      const matchesStatus = status === "all" || displayStatus(claim) === status;
      const haystack = [
        claim.claimNumber,
        leadName(claim),
        claim.lead?.companyName,
        claim.lead?.email,
        leadAddress(claim),
        claim.mortgageCompanyName,
      ].filter(Boolean).join(" ").toLowerCase();
      return matchesStatus && (!normalizedQuery || haystack.includes(normalizedQuery));
    });
  }, [claims, query, status]);

  const stats = useMemo(() => ({
    total: claims.length,
    review: claims.filter((claim) => displayStatus(claim).toLowerCase() === "in review").length,
    approved: claims.filter((claim) => displayStatus(claim).toLowerCase() === "approved").length,
    value: claims.reduce((sum, claim) => sum + (claim.fullRCVAmount ?? claim.insuranceEstimateACV ?? 0), 0),
  }), [claims]);

  const openLead = (claim: InsuranceClaimEntity) => {
    navigate(`/leads/${claim.leadId}`);
  };

  return (
    <main
      data-testid="insurance-claims-page"
      className="min-h-screen bg-[var(--zcrm-canvas)] px-4 py-5 text-[var(--zcrm-text)] sm:px-6 lg:px-8"
    >
      <div className="mx-auto w-full max-w-[1500px] space-y-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-[var(--zcrm-primary)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Business
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">Insurance Claims</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--zcrm-muted)]">
              Track claim values, supplements, and approval progress across accessible roofing leads.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => navigate("/leads")}
            className="w-full bg-[var(--zcrm-primary)] hover:bg-[var(--zcrm-primary-hover)] sm:w-auto"
          >
            <Users aria-hidden="true" />
            Manage claims in Leads
          </Button>
        </header>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <section className="flex min-h-72 flex-col items-center justify-center rounded-lg border border-[var(--zcrm-border)] bg-[var(--zcrm-surface)] px-5 text-center">
            <AlertCircle className="mb-3 h-9 w-9 text-[var(--zcrm-danger)]" aria-hidden="true" />
            <h2 className="font-semibold">Unable to load insurance claims</h2>
            <p className="mt-1 max-w-md text-sm text-[var(--zcrm-muted)]">{error}</p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => void loadClaims()}>
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          </section>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Insurance claim summary">
              {[
                { label: "Total claims", value: String(stats.total), icon: ShieldCheck, tone: "text-primary bg-primary-soft" },
                { label: "In review", value: String(stats.review), icon: FileClock, tone: "text-[#B26A10] bg-warning-soft" },
                { label: "Approved", value: String(stats.approved), icon: ShieldCheck, tone: "text-[#168653] bg-success-soft" },
                { label: "Claim value", value: currency(stats.value), icon: CircleDollarSign, tone: "text-[#3578C5] bg-info-soft" },
              ].map(({ label, value, icon: Icon, tone }) => (
                <article key={label} className="min-w-0 rounded-lg border border-[var(--zcrm-border)] bg-[var(--zcrm-surface)] p-4 shadow-sm sm:p-5">
                  <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-lg", tone)}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-[var(--zcrm-muted)] sm:text-sm">{label}</p>
                  <p className="mt-1 break-words text-xl font-bold sm:text-2xl">{value}</p>
                </article>
              ))}
            </section>

            <section className="overflow-hidden rounded-lg border border-[var(--zcrm-border)] bg-[var(--zcrm-surface)] shadow-sm">
              <div className="flex flex-col gap-3 border-b border-[var(--zcrm-border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--zcrm-muted)]" aria-hidden="true" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search claims or customers..."
                    aria-label="Search insurance claims"
                    className="pl-9"
                  />
                </div>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="w-full sm:w-48" aria-label="Filter by claim status">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {statusOptions.map((option) => (
                      <SelectItem key={option} value={option}>{option}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {filteredClaims.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                  <ShieldCheck className="mb-3 h-9 w-9 text-[var(--zcrm-primary)]" aria-hidden="true" />
                  <h2 className="font-semibold">{claims.length === 0 ? "No insurance claims yet" : "No matching claims"}</h2>
                  <p className="mt-1 max-w-md text-sm text-[var(--zcrm-muted)]">
                    {claims.length === 0
                      ? "Insurance claims created from a lead will appear here."
                      : "Try changing the search or status filter."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="hidden lg:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Claim</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>RCV / ACV</TableHead>
                          <TableHead>Supplement</TableHead>
                          <TableHead>Updated</TableHead>
                          <TableHead className="w-16"><span className="sr-only">Actions</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredClaims.map((claim) => (
                          <TableRow key={claim.id}>
                            <TableCell className="font-semibold text-[var(--zcrm-text)]">{claim.claimNumber || "Not assigned"}</TableCell>
                            <TableCell>
                              <div className="font-medium text-[var(--zcrm-text)]">{leadName(claim)}</div>
                              {leadAddress(claim) && <div className="mt-0.5 max-w-64 truncate text-xs text-[var(--zcrm-muted)]">{leadAddress(claim)}</div>}
                            </TableCell>
                            <TableCell><StatusBadge status={displayStatus(claim)} /></TableCell>
                            <TableCell className="font-medium text-[var(--zcrm-text)]">{currency(claim.fullRCVAmount ?? claim.insuranceEstimateACV)}</TableCell>
                            <TableCell>{claim.supplementNeeded ? currency(claim.supplementAmount) : "Not needed"}</TableCell>
                            <TableCell>{dateLabel(claim.updatedAt)}</TableCell>
                            <TableCell>
                              <Button type="button" variant="ghost" size="icon" onClick={() => openLead(claim)} aria-label={`Open ${leadName(claim)} lead`}>
                                <ArrowRight aria-hidden="true" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="divide-y divide-[var(--zcrm-border)] lg:hidden">
                    {filteredClaims.map((claim) => (
                      <article key={claim.id} className="space-y-4 p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{leadName(claim)}</p>
                            <p className="mt-0.5 text-xs text-[var(--zcrm-muted)]">{claim.claimNumber || "Claim number pending"}</p>
                          </div>
                          <StatusBadge status={displayStatus(claim)} />
                        </div>
                        {leadAddress(claim) && (
                          <div className="flex items-start gap-2 text-xs text-[var(--zcrm-muted)]">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{leadAddress(claim)}</span>
                          </div>
                        )}
                        <dl className="grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <dt className="text-xs text-[var(--zcrm-muted)]">Claim value</dt>
                            <dd className="mt-1 font-semibold">{currency(claim.fullRCVAmount ?? claim.insuranceEstimateACV)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-[var(--zcrm-muted)]">Updated</dt>
                            <dd className="mt-1 font-semibold">{dateLabel(claim.updatedAt)}</dd>
                          </div>
                        </dl>
                        <Button type="button" variant="outline" className="w-full" onClick={() => openLead(claim)}>
                          Open lead
                          <ArrowRight aria-hidden="true" />
                        </Button>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
