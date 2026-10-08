import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight, Check, ChevronRight, Headphones, LayoutGrid, List, LockKeyhole, MessageSquare, Paperclip, RefreshCw, Search, Send, Trash2, X } from 'lucide-react';
import { addTicketMessage, assignTicket, deleteTicket, getSupportTeam, getSupportTickets, updateTicketStatus } from './api';
import { createSupportTicketsRealtimeStream } from './supportTicketsRealtime';
import './SupportTickets.css';

type Status = 'OPEN' | 'IN_PROGRESS' | 'WAITING' | 'RESOLVED' | 'CLOSED';
type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
interface TeamMember { id: string; name: string; email: string }
interface Ticket {
  id: string; ticketNumber: string; subject: string; description: string;
  status: Status; priority: Priority; requesterName: string; requesterEmail: string;
  assignedTo: string | null; assignedToName: string | null; messagesCount: number;
  attachments: { name: string; url: string; size?: string }[];
  activity: { id: string; type: string; actor: string; content: string; createdAt: string }[];
  createdAt: string; updatedAt: string; tenant?: { name: string } | null;
}
const STATUSES: Status[] = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'];
type StatusCounts = Record<Status, number>;
function ticketTotal(result: { meta?: { total?: unknown } }): number {
  const value = result.meta?.total;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Ticket total unavailable');
  return value;
}
const LABELS: Record<Status, string> = { OPEN: 'Open', IN_PROGRESS: 'In progress', WAITING: 'Waiting', RESOLVED: 'Resolved', CLOSED: 'Closed' };
function initials(name: string) { return name.trim().split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || '?'; }
function ago(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  if (!Number.isFinite(minutes)) return 'Unknown';
  return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
}
function upsert(items: Ticket[], ticket: Ticket) { const existing = items.find((item) => item.id === ticket.id); if (existing && Date.parse(existing.updatedAt) > Date.parse(ticket.updatedAt)) return items; return [ticket, ...items.filter((item) => item.id !== ticket.id)].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)); }
function StatusBadge({ status }: { status: Status }) { return <span className={`support-status support-status--${status.toLowerCase()}`}><i />{LABELS[status]}</span>; }
function PriorityLabel({ priority }: { priority: Priority }) { return <span className={`support-priority support-priority--${priority.toLowerCase()}`}><span aria-hidden="true">{priority === 'URGENT' ? '!!' : priority === 'HIGH' ? '↑' : priority === 'LOW' ? '↓' : '−'}</span>{priority[0] + priority.slice(1).toLowerCase()}</span>; }

export default function SupportTicketsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState<{ total: number; statuses: StatusCounts } | null>(null);
  const total = summary?.total ?? 0;
  const pageCount = useRef(1);
  const inFlight = useRef(false);
  const reloadPending = useRef(false);
  const mounted = useRef(false);
  const statusFilterRef = useRef<'ALL' | Status>('ALL');
  const teamLoaded = useRef(false);
  const updatesRevision = useRef(0);
  const selectedIdRef = useRef<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedTicket = tickets.find((ticket) => ticket.id === selectedId);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Status>('ALL');
  const queueTotal = statusFilter === 'ALL' ? total : summary?.statuses[statusFilter] ?? 0;
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [view, setView] = useState<'list' | 'board'>('list');
  const [dragOver, setDragOver] = useState<Status | null>(null);
  const [streamState, setStreamState] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [drafts, setDrafts] = useState<Record<string, { reply: string; note: string }>>({});
  const [composer, setComposer] = useState<'reply' | 'note'>('reply');
  const [busy, setBusy] = useState(false);
  const [needsReconciliation, setNeedsReconciliation] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const draft = selectedId ? drafts[selectedId] || { reply: '', note: '' } : { reply: '', note: '' };

  const applyTicket = useCallback((ticket: Ticket) => {
    const matches = statusFilterRef.current === 'ALL' || ticket.status === statusFilterRef.current;
    setTickets((previous) => matches ? upsert(previous, ticket) : previous.filter((item) => item.id !== ticket.id));
    if (!matches && selectedIdRef.current === ticket.id) {
      selectedIdRef.current = null;
      setSelectedId(null);
    }
  }, []);

  const load = useCallback(async function loadQueue() {
    if (inFlight.current) { reloadPending.current = true; return; }
    inFlight.current = true;
    const revision = updatesRevision.current;
    const requestedStatus = statusFilterRef.current;
    setRefreshing(true);
    try {
      let snapshot: { results: { data: Ticket[] }[]; total: number; statuses: StatusCounts } | undefined;
      // Counts and rows are separate reads. Retry once if a concurrent change makes them disagree.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const [results, statusResults, overall] = await Promise.all([
          Promise.all(Array.from({ length: pageCount.current }, (_, index) => getSupportTickets({ limit: 100, page: index + 1, ...(requestedStatus === 'ALL' ? {} : { status: requestedStatus }) }))),
          Promise.all(STATUSES.map((status) => getSupportTickets({ limit: 1, page: 1, status }))),
          requestedStatus === 'ALL' ? Promise.resolve(null) : getSupportTickets({ limit: 1, page: 1 }),
        ]);
        if (!mounted.current || revision !== updatesRevision.current || requestedStatus !== statusFilterRef.current) return;
        const statuses = Object.fromEntries(STATUSES.map((status, index) => [status, ticketTotal(statusResults[index])])) as StatusCounts;
        const overallTotal = ticketTotal(overall ?? results[0]);
        const selectedTotal = requestedStatus === 'ALL' ? overallTotal : statuses[requestedStatus];
        if (STATUSES.reduce((sum, status) => sum + statuses[status], 0) === overallTotal && ticketTotal(results[0]) === selectedTotal) {
          snapshot = { results, total: overallTotal, statuses };
          break;
        }
      }
      if (!snapshot) throw new Error('Ticket counts changed during refresh');
      const byId = new Map<string, Ticket>();
      snapshot.results.forEach((result) => (result.data || []).forEach((ticket) => byId.set(ticket.id, ticket)));
      setTickets((previous) => [...byId.values()].map((incoming) => {
        const existing = previous.find((ticket) => ticket.id === incoming.id);
        return existing && Date.parse(existing.updatedAt) > Date.parse(incoming.updatedAt) ? existing : incoming;
      }));
      setSummary({ total: snapshot.total, statuses: snapshot.statuses });
      if (selectedIdRef.current && !byId.has(selectedIdRef.current)) {
        selectedIdRef.current = null;
        setSelectedId(null);
        setNotice('This ticket is no longer in the loaded queue. Its draft is kept for this visit.');
      }
      setNeedsReconciliation(false);
      setActionError('');
      setError('');
      if (!teamLoaded.current) {
        try { setTeam(await getSupportTeam()); teamLoaded.current = true; }
        catch { setError('Tickets loaded, but the support team is unavailable. Refresh to try again.'); }
      }
    } catch { if (mounted.current) setError('Unable to refresh the support queue and its counts. Check your connection and try again.'); }
    finally {
      inFlight.current = false;
      if (mounted.current && reloadPending.current) {
        reloadPending.current = false;
        void loadQueue();
      } else if (mounted.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void load();
    const stop = createSupportTicketsRealtimeStream({
      onConnected: () => {
        setStreamState('live');
        void load();
      },
      onDisconnected: () => setStreamState('reconnecting'),
      onEvent: (event, payload) => {
        const data = payload as { ticket?: Ticket; id?: string };
        if ((event === 'ticket_created' || event === 'ticket_updated') && data.ticket) {
          updatesRevision.current += 1;
          applyTicket(data.ticket);
          if (event === 'ticket_created') setNotice(`${data.ticket.ticketNumber} received from ${data.ticket.tenant?.name || 'a workspace'}.`);
          void load();
        }
        if (event === 'ticket_deleted' && data.id) {
          updatesRevision.current += 1;
          if (selectedIdRef.current === data.id) { selectedIdRef.current = null; setNotice('This ticket was removed from the queue.'); }
          setTickets((previous) => previous.filter((ticket) => ticket.id !== data.id));
          setSelectedId((previous) => previous === data.id ? null : previous);
          void load();
        }
      },
    });
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { mounted.current = false; stop(); window.clearInterval(timer); };
  }, [applyTicket, load]);
  const selectStatus = (status: 'ALL' | Status) => {
    if (status === statusFilterRef.current) return;
    statusFilterRef.current = status;
    updatesRevision.current += 1;
    pageCount.current = 1;
    selectedIdRef.current = null;
    setSelectedId(null);
    setStatusFilter(status);
    setTickets([]);
    setLoading(true);
    void load();
  };
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 6000); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedId) { if (!dialog.open) dialog.showModal(); } else dialog.close();
  }, [selectedId]);
  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((ticket) => (!query || [ticket.subject, ticket.ticketNumber, ticket.requesterName, ticket.requesterEmail, ticket.tenant?.name].some((value) => value?.toLowerCase().includes(query))) && (statusFilter === 'ALL' || ticket.status === statusFilter) && (priorityFilter === 'ALL' || ticket.priority === priorityFilter) && (assigneeFilter === 'ALL' || (assigneeFilter === 'unassigned' ? !ticket.assignedTo : ticket.assignedTo === assigneeFilter)));
  }, [tickets, search, statusFilter, priorityFilter, assigneeFilter]);
  const hasFilters = search !== '' || statusFilter !== 'ALL' || priorityFilter !== 'ALL' || assigneeFilter !== 'ALL';
  const clearFilters = () => { setSearch(''); selectStatus('ALL'); setPriorityFilter('ALL'); setAssigneeFilter('ALL'); };
  const openTicket = (ticket: Ticket) => { setActionError(''); setConfirmDelete(false); setComposer('reply'); selectedIdRef.current = ticket.id; setSelectedId(ticket.id); };
  const closeTicket = () => { if (!busy) { selectedIdRef.current = null; setSelectedId(null); } };
  const update = async (operation: () => Promise<Ticket>, success: string) => {
    if (busy || needsReconciliation) return false;
    updatesRevision.current += 1;
    setBusy(true); setActionError('');
    let confirmed = false;
    try { const ticket = await operation(); applyTicket(ticket); setNotice(success); confirmed = true; return true; }
    catch { setActionError('We could not confirm this update. Refresh the conversation and check its latest activity before retrying.'); setNeedsReconciliation(true); return false; }
    finally { updatesRevision.current += 1; setBusy(false); if (confirmed) void load(); }
  };
  const changeStatus = (ticketId: string, status: Status) => update(() => updateTicketStatus(ticketId, status), `Ticket moved to ${LABELS[status].toLowerCase()}.`);
  const submitMessage = async () => {
    if (!selectedId || !draft[composer].trim()) return;
    const id = selectedId; const mode = composer;
    const success = await update(() => addTicketMessage(id, { message: draft[mode].trim(), isInternal: mode === 'note' }), mode === 'note' ? 'Internal note saved.' : 'Reply sent.');
    if (success) setDrafts((previous) => ({ ...previous, [id]: { ...(previous[id] || { reply: '', note: '' }), [mode]: '' } }));
  };
  const removeTicket = async () => {
    if (!selectedTicket || busy || needsReconciliation) return;
    updatesRevision.current += 1;
    setBusy(true); setActionError('');
    let confirmed = false;
    try { await deleteTicket(selectedTicket.id); setTickets((previous) => previous.filter((ticket) => ticket.id !== selectedTicket.id)); confirmed = true; selectedIdRef.current = null; setSelectedId(null); setNotice('Ticket removed from the support queue.'); }
    catch { setActionError('We could not confirm whether this ticket was removed. Refresh the queue before retrying.'); setNeedsReconciliation(true); }
    finally { updatesRevision.current += 1; setBusy(false); if (confirmed) void load(); }
  };

  return <div className="support-page">
    <div className="page-header support-heading"><div><div className="support-eyebrow">CUSTOMER OPERATIONS</div><h1 className="page-title">Support inbox</h1><p className="support-subtitle">Every customer conversation, across your workspaces.</p></div><div className="support-header-actions"><span className={`support-connection ${streamState === 'live' ? 'is-live' : ''}`}><i />{streamState === 'live' ? 'Live updates' : streamState === 'connecting' ? 'Connecting' : 'Reconnecting'}</span><button className="btn btn-ghost" disabled={refreshing} onClick={() => void load()}><RefreshCw size={15} className={refreshing ? 'support-spin' : ''} />Refresh</button></div></div>
    {notice && <div className="support-notice" role="status"><Check size={16} /><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={15} /></button></div>}
    {(error || (!selectedId && actionError)) && <div className="support-error" role="alert"><AlertCircle size={18} /><span>{error || actionError}</span><button className="btn btn-ghost" disabled={refreshing} onClick={() => void load()}>Retry</button></div>}
    <section className="support-workspace" aria-label="Support ticket queue">
      <div className="support-queue-header"><div><h2>All conversations <span>{!summary ? '—' : total}</span></h2><p>Prioritize requests and keep track of every response.</p></div><div className="support-view-switch" aria-label="Queue view"><button aria-label="List view" aria-pressed={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')}><List size={17} /></button><button aria-label="Board view" aria-pressed={view === 'board'} className={view === 'board' ? 'is-active' : ''} onClick={() => setView('board')}><LayoutGrid size={16} /></button></div></div>
      <div className="support-tabs" aria-label="Filter tickets by status">{(['ALL', ...STATUSES] as const).map((status) => <button key={status} aria-pressed={statusFilter === status} className={statusFilter === status ? 'is-active' : ''} onClick={() => selectStatus(status)}>{status === 'ALL' ? 'All tickets' : LABELS[status]}<span>{!summary ? '—' : status === 'ALL' ? total : summary.statuses[status]}</span></button>)}</div>
      <div className="support-filters"><label className="support-search"><Search size={17} /><input aria-label="Search loaded tickets" placeholder="Search tickets, people, or workspaces…" value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</label><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="ALL">All priorities</option>{['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((value) => <option key={value} value={value}>{value[0] + value.slice(1).toLowerCase()}</option>)}</select><select aria-label="Filter by assignee" value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)}><option value="ALL">All assignees</option><option value="unassigned">Unassigned</option>{team.map((member) => <option key={member.id} value={member.email}>{member.name}</option>)}</select>{hasFilters && <button className="support-reset" onClick={clearFilters}>Clear filters</button>}</div>
      {loading ? <div className="support-loading" role="status" aria-label="Loading support tickets">{Array.from({ length: 5 }, (_, index) => <div className="support-skeleton" key={index}><span /><div><i /><i /></div><i /></div>)}</div> : filteredTickets.length === 0 ? <div className="support-empty"><div className="support-empty-icon">{error && tickets.length === 0 ? <AlertCircle size={25} /> : hasFilters ? <Search size={25} /> : <Headphones size={25} />}</div><h3>{error && tickets.length === 0 ? 'The inbox is unavailable' : hasFilters ? 'No matching conversations' : 'You’re all caught up'}</h3><p>{error && tickets.length === 0 ? 'Refresh the queue to try loading your tickets again.' : hasFilters ? 'Try a different search or clear your filters.' : 'New customer requests will appear here as they arrive.'}</p>{hasFilters && <button className="btn btn-ghost" onClick={clearFilters}>Clear filters</button>}</div> : view === 'list' ? <div className="support-table-scroll"><table className="support-table"><thead><tr><th>Conversation</th><th>Workspace</th><th>Status</th><th>Priority</th><th>Assignee</th><th>Updated</th><th><span className="support-sr-only">Open ticket</span></th></tr></thead><tbody>{filteredTickets.map((ticket) => <tr key={ticket.id}><td><button className="support-ticket-link" onClick={() => openTicket(ticket)}><span className="support-avatar">{initials(ticket.requesterName)}</span><span><strong>{ticket.subject}</strong><small><span>{ticket.ticketNumber}</span><span>·</span>{ticket.requesterName}<span>·</span><MessageSquare size={12} />{ticket.messagesCount}</small></span></button></td><td><span className="support-workspace-name">{ticket.tenant?.name || '—'}</span></td><td><StatusBadge status={ticket.status} /></td><td><PriorityLabel priority={ticket.priority} /></td><td><span className={ticket.assignedToName ? 'support-assignee' : 'support-muted'}>{ticket.assignedToName || 'Unassigned'}</span></td><td><time dateTime={ticket.updatedAt} title={new Date(ticket.updatedAt).toLocaleString()}>{ago(ticket.updatedAt)}</time></td><td><button className="support-icon-button" aria-label={`Open ${ticket.ticketNumber}`} onClick={() => openTicket(ticket)}><ChevronRight size={17} /></button></td></tr>)}</tbody></table></div> : <div className="support-board">{STATUSES.filter((status) => statusFilter === 'ALL' || status === statusFilter).map((status) => {
        const items = filteredTickets.filter((ticket) => ticket.status === status);
        return <section key={status} className={`support-column ${dragOver === status ? 'is-drag-over' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragOver(status); }} onDragLeave={() => setDragOver(null)} onDrop={(event) => { event.preventDefault(); setDragOver(null); const id = event.dataTransfer.getData('ticketId'); if (tickets.some((ticket) => ticket.id === id && ticket.status !== status)) void changeStatus(id, status); }}><header><StatusBadge status={status} /><span>{items.length} loaded</span></header><div className="support-column-content">{items.length === 0 ? <p className="support-column-empty">No {LABELS[status].toLowerCase()} tickets</p> : items.map((ticket) => <button key={ticket.id} className="support-board-ticket" draggable={!busy && !needsReconciliation} onDragStart={(event) => event.dataTransfer.setData('ticketId', ticket.id)} onClick={() => openTicket(ticket)}><div><span>{ticket.ticketNumber}</span><PriorityLabel priority={ticket.priority} /></div><strong>{ticket.subject}</strong><p>{ticket.tenant?.name || ticket.requesterEmail}</p><footer><span className="support-avatar">{initials(ticket.requesterName)}</span><span>{ticket.requesterName}</span><time>{ago(ticket.updatedAt)}</time></footer></button>)}</div></section>;
      })}</div>}
      {!loading && summary && <footer className="support-queue-footer"><span>{filteredTickets.length} of {tickets.length} loaded tickets · {queueTotal} {statusFilter === 'ALL' ? 'total' : `${LABELS[statusFilter].toLowerCase()} total`}</span>{queueTotal > tickets.length ? <button className="btn btn-ghost" disabled={refreshing} onClick={() => { pageCount.current += 1; void load(); }}>{refreshing ? 'Loading…' : 'Load more tickets'}</button> : <span>{view === 'board' ? 'Drag a ticket to change its status' : 'Select a conversation to view details'}</span>}</footer>}
    </section>
    <dialog ref={dialogRef} className="support-detail" aria-labelledby="support-detail-title" aria-describedby="support-detail-description" onCancel={(event) => { event.preventDefault(); closeTicket(); }} onClick={(event) => { if (event.target === event.currentTarget) closeTicket(); }}>
      {selectedTicket && <div className="support-detail-content"><header className="support-detail-header"><div><span>{selectedTicket.ticketNumber}</span><h2 id="support-detail-title">{selectedTicket.subject}</h2><p id="support-detail-description">Conversation with {selectedTicket.requesterName}</p></div><button className="support-icon-button" disabled={busy} autoFocus aria-label="Close ticket details" onClick={closeTicket}><X size={20} /></button></header>
        <div className="support-detail-body"><div className="support-detail-badges"><StatusBadge status={selectedTicket.status} /><PriorityLabel priority={selectedTicket.priority} /><span>{selectedTicket.tenant?.name || 'Workspace unavailable'}</span></div>
          {actionError && <div className="support-error" role="alert"><AlertCircle size={17} /><span>{actionError}</span><button className="btn btn-ghost" disabled={refreshing || busy} onClick={() => void load()}>{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>}
          <div className="support-requester"><span className="support-avatar">{initials(selectedTicket.requesterName)}</span><div><strong>{selectedTicket.requesterName}</strong><a href={`mailto:${selectedTicket.requesterEmail}`}>{selectedTicket.requesterEmail}</a></div><time title={new Date(selectedTicket.createdAt).toLocaleString()}>Opened {ago(selectedTicket.createdAt)}</time></div>
          <div className="support-detail-fields"><label>Status<select disabled={busy || needsReconciliation} value={selectedTicket.status} onChange={(event) => void changeStatus(selectedTicket.id, event.target.value as Status)}>{STATUSES.map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select></label><label>Assigned to<select disabled={busy || needsReconciliation} value={selectedTicket.assignedTo || ''} onChange={(event) => { const assignee = event.target.value || null; void update(() => assignTicket(selectedTicket.id, assignee), 'Assignment updated.'); }}><option value="">Unassigned</option>{team.map((member) => <option key={member.id} value={member.email}>{member.name}</option>)}</select></label></div>
          <section className="support-detail-section"><h3>Original request</h3><p className="support-description">{selectedTicket.description}</p>{!!selectedTicket.attachments?.length && <div className="support-attachments">{selectedTicket.attachments.map((attachment) => <a key={attachment.url} href={attachment.url} target="_blank" rel="noreferrer"><Paperclip size={15} /><span>{attachment.name}</span><small>{attachment.size || 'Open'}</small><ArrowUpRight size={14} /></a>)}</div>}</section>
          <section className="support-detail-section"><h3>Conversation <span>{selectedTicket.activity?.length || 0}</span></h3><div className="support-activity">{selectedTicket.activity?.length ? selectedTicket.activity.map((entry) => <article key={entry.id} className={entry.type === 'internal_note' ? 'is-internal' : ''}><header><strong>{entry.actor}</strong>{entry.type === 'internal_note' && <span><LockKeyhole size={12} />Internal note</span>}<time dateTime={entry.createdAt} title={new Date(entry.createdAt).toLocaleString()}>{ago(entry.createdAt)}</time></header><p>{entry.content}</p></article>) : <p className="support-muted">No replies yet. Start the conversation below.</p>}</div></section>
          <section className={`support-composer ${composer === 'note' ? 'is-internal' : ''}`} aria-label="Message composer"><div className="support-composer-tabs"><button disabled={busy} aria-pressed={composer === 'reply'} className={composer === 'reply' ? 'is-active' : ''} onClick={() => setComposer('reply')}><MessageSquare size={14} />Reply to customer</button><button disabled={busy} aria-pressed={composer === 'note'} className={composer === 'note' ? 'is-active' : ''} onClick={() => setComposer('note')}><LockKeyhole size={14} />Internal note</button></div><label className="support-sr-only" htmlFor="support-message">{composer === 'note' ? 'Internal note' : 'Public reply'}</label><textarea id="support-message" rows={5} maxLength={10000} disabled={busy} value={draft[composer]} placeholder={composer === 'note' ? 'Leave a note for your support team…' : `Write a reply to ${selectedTicket.requesterName}…`} onChange={(event) => { const value = event.target.value; setDrafts((previous) => ({ ...previous, [selectedTicket.id]: { ...(previous[selectedTicket.id] || { reply: '', note: '' }), [composer]: value } })); }} /><footer><span>{composer === 'note' ? 'Only visible to the admin team' : 'Visible to the customer'}<small>Drafts stay here until you leave this page.</small></span><button className="btn btn-primary" disabled={busy || needsReconciliation || !draft[composer].trim()} onClick={() => void submitMessage()}><Send size={14} />{busy ? 'Saving…' : composer === 'note' ? 'Save note' : 'Send reply'}</button></footer></section>
          <div className="support-delete-area">{confirmDelete ? <div className="support-delete-confirm" role="alert"><strong>Delete {selectedTicket.ticketNumber}?</strong><p>This removes the ticket from the support queue. Its conversation will no longer appear here.</p><div><button className="btn btn-ghost" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep ticket</button><button className="btn btn-danger" disabled={busy || needsReconciliation} onClick={() => void removeTicket()}>{busy ? 'Deleting…' : 'Delete ticket'}</button></div></div> : <button className="support-delete-button" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={14} />Delete ticket</button>}</div>
        </div></div>}
    </dialog>
  </div>;
}
