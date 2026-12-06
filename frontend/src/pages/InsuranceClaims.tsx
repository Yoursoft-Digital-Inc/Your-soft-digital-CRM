import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Card, Chip, PageHead, SearchInput, Segmented, Select as TSelect } from "@/components/planora/tpl/ui";
import { KpiRow, TplError, TplLoading, TplPage, TONE_COLOR } from "@/pages/Leads/tpl-kit";
import { houseFor } from "@/pages/dashboard/Roofing";
import {
  getInsuranceClaims,
  type InsuranceClaimEntity,
} from "@/features/leads/services/insurance-claims-service";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/lib/utils";
import "./Inspections/inspections-planora.css";

/** Claim stages in the order a roofing claim moves (statuses offered on the lead's claim form). */
const CLAIM_STAGES = ["Open", "In Review", "Supplement", "Approved", "Denied", "Closed"];

const STATUS_TONE: Record<string, string> = {
  approved: "green",
  denied: "red",
  "in review": "amber",
  supplement: "accent",
  open: "blue",
  closed: "muted",
};

const statusTone = (status: string) => STATUS_TONE[status.toLowerCase()] ?? "blue";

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

const claimValue = (claim: InsuranceClaimEntity) => claim.fullRCVAmount ?? claim.insuranceEstimateACV;

function StatusChip({ status }: { status: string }) {
  return (
    <Chip tone={statusTone(status)} dot>
      {status}
    </Chip>
  );
}

export default function InsuranceClaimsPage() {
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const [claims, setClaims] = useState<InsuranceClaimEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState<"table" | "board">("table");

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

  const stats = useMemo(() => {
    const byStatus = (name: string) => claims.filter((claim) => displayStatus(claim).toLowerCase() === name);
    const approved = byStatus("approved");
    return {
      total: claims.length,
      open: claims.filter((claim) => !["approved", "denied", "closed"].includes(displayStatus(claim).toLowerCase())).length,
      review: byStatus("in review").length,
      approved: approved.length,
      approvedValue: approved.reduce((sum, claim) => sum + (claimValue(claim) ?? 0), 0),
      supplements: claims.filter((claim) => claim.supplementNeeded).length,
      value: claims.reduce((sum, claim) => sum + (claim.fullRCVAmount ?? claim.insuranceEstimateACV ?? 0), 0),
    };
  }, [claims]);

  /** Board lanes: the standard stages, then any custom status found in the data. */
  const lanes = useMemo(() => {
    const extra = Array.from(new Set(filteredClaims.map(displayStatus)))
      .filter((name) => !CLAIM_STAGES.some((stage) => stage.toLowerCase() === name.toLowerCase()));
    return [...CLAIM_STAGES, ...extra].map((name) => {
      const items = filteredClaims.filter((claim) => displayStatus(claim).toLowerCase() === name.toLowerCase());
      return { name, items, total: items.reduce((sum, claim) => sum + (claimValue(claim) ?? 0), 0) };
    }).filter((lane) => lane.name !== "Closed" || lane.items.length > 0);
  }, [filteredClaims]);

  const openLead = (claim: InsuranceClaimEntity) => {
    navigate(`/leads/${claim.leadId}`);
  };

  const emptyState = (
    <div className="empty insp-empty">
      <Illustration name="stormShield" className="insp-empty-art" />
      <strong>{claims.length === 0 ? "No insurance claims yet" : "No matching claims"}</strong>
      <p>
        {claims.length === 0
          ? "Insurance claims created from a lead will appear here."
          : "Try changing the search or status filter."}
      </p>
      {claims.length > 0 ? (
        <button type="button" className="btn sm soft" onClick={() => { setQuery(""); setStatus("all"); }}>
          Clear filters
        </button>
      ) : null}
    </div>
  );

  let body: React.ReactNode;
  if (filteredClaims.length === 0) {
    body = emptyState;
  } else if (view === "board") {
    body = (
      <div className="lanes claims-lanes" aria-label="Claims by stage">
        {lanes.map((lane, laneIndex) => (
          <Card
            key={lane.name}
            className="lane"
            d={120 + laneIndex * 60}
            style={{ "--sc": TONE_COLOR[statusTone(lane.name)] ?? "var(--accent)" }}
            aria-label={`${lane.name} claims`}
          >
            <header className="lane-head">
              <span className="lane-name">
                <i />
                {lane.name}
                <em>{lane.items.length}</em>
              </span>
              <b>{currency(lane.total)}</b>
            </header>
            <div className="lane-body">
              {lane.items.map((claim, index) => (
                <button
                  key={claim.id}
                  type="button"
                  className="dcard claim-card"
                  style={{ "--i": index } as CSSProperties}
                  onClick={() => openLead(claim)}
                  aria-label={`Open ${leadName(claim)} lead`}
                >
                  <span className="dcard-top">
                    <span className="insp-house sm" aria-hidden="true">
                      <img src={houseFor(index + laneIndex)} alt="" loading="lazy" />
                    </span>
                    <span className="dcard-title">
                      <strong>{leadName(claim)}</strong>
                      <small>{claim.claimNumber || "Claim number pending"}</small>
                    </span>
                  </span>
                  {leadAddress(claim) ? (
                    <span className="insp-addr">
                      <Icon name="pin" size={13} />
                      <span>{leadAddress(claim)}</span>
                    </span>
                  ) : null}
                  <span className="dcard-mid">
                    <b>{currency(claimValue(claim))}</b>
                    {claim.supplementNeeded ? <Chip tone="accent" className="sm">Supplement</Chip> : null}
                  </span>
                  <span className="dcard-foot">
                    <span className="dcard-close">
                      <Icon name="clock" size={12} />
                      {dateLabel(claim.updatedAt)}
                    </span>
                    <Icon name="arrowRight" size={15} />
                  </span>
                </button>
              ))}
              {lane.items.length === 0 ? (
                <div className="lane-empty">
                  <Icon name="shield" size={18} />
                  No claims in this stage
                </div>
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    );
  } else if (isMobile) {
    body = (
      <div className="insp-mlist">
        {filteredClaims.map((claim, index) => (
          <article key={claim.id} className="insp-mcard" style={{ "--i": index } as CSSProperties}>
            <div className="insp-mcard-top">
              <div className="insp-mcard-main">
                <span className="insp-house" aria-hidden="true">
                  <img src={houseFor(index)} alt="" loading="lazy" />
                </span>
                <span className="insp-mcard-name">
                  <strong>{leadName(claim)}</strong>
                  <small>{claim.claimNumber || "Claim number pending"}</small>
                </span>
              </div>
              <StatusChip status={displayStatus(claim)} />
            </div>
            {leadAddress(claim) ? (
              <p className="insp-addr">
                <Icon name="pin" size={14} />
                <span>{leadAddress(claim)}</span>
              </p>
            ) : null}
            <dl className="insp-kv">
              <div><dt>Claim value</dt><dd>{currency(claimValue(claim))}</dd></div>
              <div><dt>Supplement</dt><dd>{claim.supplementNeeded ? currency(claim.supplementAmount) : "Not needed"}</dd></div>
              <div><dt>Updated</dt><dd>{dateLabel(claim.updatedAt)}</dd></div>
            </dl>
            <button type="button" className="btn outline sm insp-block" onClick={() => openLead(claim)}>
              Open lead
              <Icon name="arrowRight" size={15} />
            </button>
          </article>
        ))}
      </div>
    );
  } else {
    body = (
      <div className="table-wrap">
        <table className="table ct-table claims-table">
          <thead>
            <tr>
              <th>Claim</th>
              <th>Customer</th>
              <th>Status</th>
              <th className="num">RCV / ACV</th>
              <th className="hide-md">Supplement</th>
              <th className="hide-md">Updated</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody key={status}>
            {filteredClaims.map((claim, index) => (
              <tr key={claim.id} className="click" style={{ "--i": index } as CSSProperties} onClick={() => openLead(claim)}>
                <td className="nowrap">
                  <span className="claims-no">
                    <span className="claims-no-ic"><Icon name="shield" size={15} /></span>
                    <strong>{claim.claimNumber || "Not assigned"}</strong>
                  </span>
                </td>
                <td>
                  <span className="insp-prop">
                    <span className="insp-house" aria-hidden="true">
                      <img src={houseFor(index)} alt="" loading="lazy" />
                    </span>
                    <span>
                      <strong>{leadName(claim)}</strong>
                      {leadAddress(claim) ? <small title={leadAddress(claim)}>{leadAddress(claim)}</small> : null}
                    </span>
                  </span>
                </td>
                <td><StatusChip status={displayStatus(claim)} /></td>
                <td className="num"><b>{currency(claimValue(claim))}</b></td>
                <td className="hide-md">
                  {claim.supplementNeeded ? <Chip tone="accent" className="sm">{currency(claim.supplementAmount)}</Chip> : <span className="muted">Not needed</span>}
                </td>
                <td className="hide-md muted nowrap">{dateLabel(claim.updatedAt)}</td>
                <td className="td-menu" onClick={(event) => event.stopPropagation()}>
                  <button type="button" className="icon-btn sm" onClick={() => openLead(claim)} aria-label={`Open ${leadName(claim)} lead`} data-tip="Open lead">
                    <Icon name="arrowRight" size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <TplPage root="lp-page insp-page claims-page" testId="insurance-claims-page">
      <PageHead
        title="Insurance Claims"
        eyebrow="Field"
        sub="Track claim values, supplements, and approval progress across accessible roofing leads."
      >
        <button type="button" className="btn accent" onClick={() => navigate("/leads")}>
          <Icon name="users" size={17} />
          Manage claims in Leads
        </button>
      </PageHead>

      {loading ? (
        <Card d={80} aria-label="Loading insurance claims">
          <TplLoading rows={5} />
        </Card>
      ) : error ? (
        <Card d={80}>
          <TplError title="Unable to load insurance claims" body={error} onRetry={() => void loadClaims()} />
        </Card>
      ) : (
        <>
          <KpiRow
            className="claims-kpis"
            cards={[
              { id: "total", label: "Total claims", icon: "shield", value: stats.total, note: "Across accessible leads", color: "var(--accent)", onClick: () => setStatus("all") },
              { id: "open", label: "Open claims", icon: "inbox", value: stats.open, note: "Not yet settled", color: "var(--blue)" },
              { id: "review", label: "In review", icon: "clock", value: stats.review, note: "Waiting on the adjuster", color: "var(--amber)", onClick: statusOptions.includes("In Review") ? () => setStatus("In Review") : undefined },
              { id: "approved", label: "Approved", icon: "checkCircle", value: stats.approved, note: `${currency(stats.approvedValue)} approved`, color: "var(--green)", ring: stats.total ? stats.approved / stats.total : 0, onClick: statusOptions.includes("Approved") ? () => setStatus("Approved") : undefined },
              { id: "value", label: "Claim value", icon: "dollar", value: stats.value, fmt: (n) => currency(n), note: `${stats.supplements} need a supplement`, color: "var(--teal)" },
            ]}
          />

          <Card className="ct-table-card claims-card" d={300}>
            <div className="toolbar insp-toolbar">
              <SearchInput value={query} onChange={setQuery} placeholder="Search claims or customers..." />
              <span className="grow" />
              <TSelect
                value={status}
                onChange={setStatus}
                label="Filter by claim status"
                options={[{ value: "all", label: "All statuses" }, ...statusOptions.map((option) => ({ value: option, label: option }))]}
              />
              <Segmented
                size="sm"
                iconOnly
                label="Claims view"
                value={view}
                onChange={setView}
                items={[
                  { value: "table", label: "Table", icon: "list" },
                  { value: "board", label: "Board", icon: "board" },
                ]}
              />
            </div>
            <div className={cn("claims-body", view === "board" && "is-board")}>{body}</div>
          </Card>
        </>
      )}
    </TplPage>
  );
}
