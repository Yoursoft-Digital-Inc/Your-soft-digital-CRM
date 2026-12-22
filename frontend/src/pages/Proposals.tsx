// /proposals — proposals built from estimates: list, view and send to the
// customer (the customer opens /proposal-view/:id?token=… to sign).
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Chip, Empty, Modal, PageHead, Segmented } from "@/components/planora/tpl/ui";
import { useToast } from "@/hooks/use-toast";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import {
  downloadProposalPdf,
  getProposals,
  sendProposal,
  type ProposalDeliveryMethod,
  type ProposalEntity,
} from "@/features/proposals/services/proposals-service";
import { StateCard } from "./analytics/parts";
import "./analytics/analytics-page.css";
import "./proposals-planora.css";

const STATUS_TONES: Record<string, string> = {
  DRAFT: "muted",
  GENERATED: "blue",
  SENT: "amber",
  VIEWED: "amber",
  ACCEPTED: "green",
  DECLINED: "red",
  EXPIRED: "muted",
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DECLINED", label: "Declined" },
];

const DELIVERY_OPTIONS: Array<{ value: ProposalDeliveryMethod; label: string }> = [
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "email_sms", label: "Email + SMS" },
];

const money = (value: number) => `$${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// "Dec 21, 2026": unambiguous for Canadian users (never 12/21/2026).
const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "—";
const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
const canSend = (status: string) => ["DRAFT", "GENERATED", "SENT", "VIEWED"].includes(status);

async function loadAllProposals(): Promise<ProposalEntity[]> {
  const all: ProposalEntity[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const { data, meta } = await getProposals({ page, limit: 100 });
    all.push(...data);
    if (!meta.totalPages || page >= meta.totalPages || data.length === 0) break;
  }
  return all;
}

export default function ProposalsPage() {
  const { toast } = useToast();
  const canUpdate = useCanPerformAction("quotes", "update");
  const [proposals, setProposals] = useState<ProposalEntity[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState("all");
  const [viewing, setViewing] = useState<ProposalEntity | null>(null);
  const [sending, setSending] = useState<ProposalEntity | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<ProposalDeliveryMethod>("email");
  const [sendBusy, setSendBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setProposals(await loadAllProposals());
    } catch (err) {
      console.error("Failed to load proposals:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => (proposals || []).filter((p) => {
    if (filter === "all") return true;
    if (filter === "open") return canSend(p.status);
    return p.status === filter;
  }), [proposals, filter]);

  const handleSend = async () => {
    if (!sending) return;
    setSendBusy(true);
    try {
      await sendProposal(sending.id, deliveryMethod);
      toast({ title: "Proposal sent", description: `${sending.proposalNumber} was sent to ${sending.leadName}.` });
      setSending(null);
      void load();
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || "The proposal could not be sent.";
      toast({ title: "Send failed", description: message, variant: "destructive" });
    } finally {
      setSendBusy(false);
    }
  };

  const handleDownload = async (proposal: ProposalEntity) => {
    try {
      await downloadProposalPdf(proposal.id, `${proposal.proposalNumber}.pdf`);
    } catch {
      toast({ title: "Download failed", description: "The proposal PDF could not be downloaded.", variant: "destructive" });
    }
  };

  return (
    <div className="pl-tpl" data-testid="proposals-page">
      <div className="analytics">
        <PageHead title="Proposals" eyebrow="Sales" sub="Proposals built from estimates, sent to customers to review and sign.">
          <Segmented items={FILTERS} value={filter} onChange={setFilter} label="Status" />
          <button type="button" className="icon-btn" onClick={() => void load()} disabled={loading} aria-label="Refresh" data-tip="Refresh">
            <Icon name="refresh" size={18} className={loading ? "spin" : ""} />
          </button>
        </PageHead>

        {loading && !proposals ? (
          <StateCard icon="file" title="Loading proposals…" />
        ) : loadError && !proposals ? (
          <StateCard
            alert
            icon="info"
            title="Proposals could not be loaded."
            body="Check your connection and try again."
            action={<button type="button" className="btn accent sm" onClick={() => void load()}>Retry</button>}
          />
        ) : (
          <Card className="an-table-card" d={80}>
            <CardHead title="All proposals" sub={`${visible.length} of ${(proposals || []).length} proposals`} />
            {visible.length ? (
              <>
              {/* Phones: one card per proposal (the 7-column table does not fit). */}
              <ul className="pp-cards">
                {visible.map((proposal) => (
                  <li key={proposal.id} className="pp-card">
                    <div className="pp-card-top">
                      <button type="button" className="pp-name touch-exempt" onClick={() => setViewing(proposal)}>
                        <strong>{proposal.proposalNumber}</strong>
                      </button>
                      <Chip tone={STATUS_TONES[proposal.status] || "muted"} dot>{statusLabel(proposal.status)}</Chip>
                    </div>
                    <Link to={`/leads/${proposal.leadId}`} className="pp-name pp-customer touch-exempt">{proposal.leadName}</Link>
                    {proposal.propertyAddress ? <small className="muted">{proposal.propertyAddress}</small> : null}
                    <dl className="pp-card-stats">
                      <div><dt>Total</dt><dd>{money(proposal.quoteTotal)}</dd></div>
                      <div><dt>Estimate</dt><dd>{proposal.quoteNumber || "—"}</dd></div>
                      <div><dt>Sent</dt><dd>{day(proposal.sentAt)}</dd></div>
                    </dl>
                    <div className="pp-card-actions">
                      <button type="button" className="btn ghost sm" onClick={() => setViewing(proposal)}>View</button>
                      {canUpdate && canSend(proposal.status) ? (
                        <button type="button" className="btn outline sm" onClick={() => setSending(proposal)}>
                          {proposal.status === "SENT" || proposal.status === "VIEWED" ? "Resend" : "Send"}
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="table-wrap pp-table">
                <table className="table an-table">
                  <thead>
                    <tr>
                      <th>Proposal</th>
                      <th>Customer</th>
                      <th>Estimate</th>
                      <th className="num">Total</th>
                      <th>Status</th>
                      <th>Sent</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((proposal, i) => (
                      <tr key={proposal.id} style={{ "--i": i } as CSSProperties}>
                        <td>
                          <button type="button" className="pp-name nowrap touch-exempt" onClick={() => setViewing(proposal)}>
                            <strong>{proposal.proposalNumber}</strong>
                          </button>
                        </td>
                        <td>
                          <Link to={`/leads/${proposal.leadId}`} className="pp-name pp-customer touch-exempt">{proposal.leadName}</Link>
                          {proposal.propertyAddress ? <small className="muted" style={{ display: "block" }}>{proposal.propertyAddress}</small> : null}
                        </td>
                        <td>{proposal.quoteNumber || "—"}</td>
                        <td className="num nowrap">{money(proposal.quoteTotal)}</td>
                        <td><Chip tone={STATUS_TONES[proposal.status] || "muted"} dot>{statusLabel(proposal.status)}</Chip></td>
                        <td className="nowrap">{day(proposal.sentAt)}</td>
                        <td>
                          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                            <button type="button" className="btn ghost sm" onClick={() => setViewing(proposal)}>View</button>
                            {canUpdate && canSend(proposal.status) ? (
                              <button type="button" className="btn outline sm" onClick={() => setSending(proposal)}>
                                {proposal.status === "SENT" || proposal.status === "VIEWED" ? "Resend" : "Send"}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              <Empty icon="file" title="No proposals" body="Proposals are created from an estimate once the roof report is ready." />
            )}
          </Card>
        )}
      </div>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.proposalNumber : "Proposal"}
        sub={viewing ? `${viewing.leadName} · ${statusLabel(viewing.status)}` : undefined}
        icon="file"
        width={620}
        footer={viewing ? (
          <>
            <button type="button" className="btn ghost" onClick={() => void handleDownload(viewing)}>
              <Icon name="download" size={16} /> PDF
            </button>
            {canUpdate && canSend(viewing.status) ? (
              <button type="button" className="btn accent" onClick={() => { setSending(viewing); setViewing(null); }}>Send to customer</button>
            ) : null}
          </>
        ) : null}
      >
        {viewing ? (
          <div className="form" style={{ display: "grid", gap: 12 }}>
            <div><small className="muted">Estimate</small><div>{viewing.quoteNumber || "—"} · {money(viewing.quoteTotal)}</div></div>
            {viewing.propertyAddress ? <div><small className="muted">Property</small><div>{viewing.propertyAddress}</div></div> : null}
            {viewing.customMessageToClient ? <div><small className="muted">Message to customer</small><p style={{ whiteSpace: "pre-wrap" }}>{viewing.customMessageToClient}</p></div> : null}
            {viewing.scopeOfWork ? <div><small className="muted">Scope of work</small><p style={{ whiteSpace: "pre-wrap" }}>{viewing.scopeOfWork}</p></div> : null}
            {viewing.termsAndConditions ? <div><small className="muted">Terms</small><p style={{ whiteSpace: "pre-wrap" }}>{viewing.termsAndConditions}</p></div> : null}
            <div style={{ display: "flex", gap: 24 }}>
              <div><small className="muted">Created</small><div>{day(viewing.createdAt)}</div></div>
              <div><small className="muted">Sent</small><div>{day(viewing.sentAt)}</div></div>
              {viewing.signedAt ? <div><small className="muted">Signed</small><div>{day(viewing.signedAt)} by {viewing.signedByName}</div></div> : null}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(sending)}
        onClose={() => (sendBusy ? undefined : setSending(null))}
        title="Send proposal"
        sub={sending ? `${sending.proposalNumber} to ${sending.leadName}` : undefined}
        icon="send"
        footer={(
          <>
            <button type="button" className="btn ghost" onClick={() => setSending(null)} disabled={sendBusy}>Cancel</button>
            <button type="button" className="btn accent" onClick={() => void handleSend()} disabled={sendBusy}>
              {sendBusy ? "Sending…" : "Send"}
            </button>
          </>
        )}
      >
        <p>The customer gets a secure link (valid 30 days) to review and sign the proposal.</p>
        <Segmented items={DELIVERY_OPTIONS} value={deliveryMethod} onChange={setDeliveryMethod} label="Delivery method" />
      </Modal>
    </div>
  );
}
