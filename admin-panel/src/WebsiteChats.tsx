import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Send, RefreshCw } from 'lucide-react';
import api from './api';
import { ADMIN_API_URL } from './crm';
import './website-chats.css';

type Message = { id: string; message: string; senderName: string; isStaff: boolean; createdAt: string };
type Conversation = { id: string; name: string; email?: string; site: string; pagePath?: string; status: 'OPEN' | 'CLOSED'; messages: Message[] };
const options = { baseURL: ADMIN_API_URL };
const base = '/website-chat';

export default function WebsiteChats() {
  const [items, setItems] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState('');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [status, setStatus] = useState('OPEN');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [available, setAvailable] = useState(false);
  const pending = useRef<{ draft: string; id: string } | null>(null);
  const thread = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true, fetching = false;
    const refresh = async () => {
      if (document.hidden || fetching) return;
      fetching = true;
      try {
        const response = await api.get(base, { ...options, params: { status, page } });
        if (active) { setItems(response.data.data.data); setTotal(response.data.data.total); setError(''); }
      } catch { if (active) setError('The inbox could not be refreshed. Try again.'); }
      finally { fetching = false; if (active) setLoading(false); }
    };
    void refresh(); const timer = setInterval(refresh, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [status, page, revision]);

  useEffect(() => {
    let active = true, fetching = false;
    const refresh = async () => {
      if (!selected || document.hidden || fetching) return;
      fetching = true;
      try {
        const response = await api.get(`${base}/${selected}`, options);
        if (active) setConversation(response.data.data);
      } catch { if (active) setError('This conversation could not be loaded. Try again.'); }
      finally { fetching = false; }
    };
    void refresh(); const timer = setInterval(refresh, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [selected, revision]);

  useEffect(() => {
    let active = true;
    const heartbeat = () => api.post(`${base}/presence`, { online: !document.hidden }, options)
      .then(() => { if (active) setAvailable(!document.hidden); }).catch(() => { if (active) setAvailable(false); });
    void heartbeat(); const timer = setInterval(heartbeat, 15000);
    document.addEventListener('visibilitychange', heartbeat);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', heartbeat); void api.post(`${base}/presence`, { online: false }, options).catch(() => {}); };
  }, []);

  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [conversation?.messages.length]);
  const open = (id: string) => { if (busy) return; setSelected(id); setConversation(null); setDraft(''); pending.current = null; setError(''); };
  const send = async (event: React.FormEvent) => {
    event.preventDefault(); if (busy || !draft.trim() || !conversation) return;
    setBusy(true); setError('');
    if (pending.current?.draft !== draft) pending.current = { draft, id: crypto.randomUUID() };
    try {
      const response = await api.post(`${base}/${selected}/messages`, { message: draft.trim(), clientMessageId: pending.current.id }, options);
      setConversation(response.data.data); setDraft(''); pending.current = null; setRevision(value => value + 1);
    } catch { setError('Reply not confirmed. Your draft is retained; retry to send it safely.'); }
    finally { setBusy(false); }
  };
  const changeStatus = async () => {
    if (!conversation || busy) return;
    setBusy(true); setError('');
    try {
      const response = await api.patch(`${base}/${selected}/status`, { status: conversation.status === 'OPEN' ? 'CLOSED' : 'OPEN' }, options);
      setConversation(response.data.data); setRevision(value => value + 1);
    } catch { setError('Conversation status could not be changed.'); }
    finally { setBusy(false); }
  };

  return <section className="website-inbox">
    <div className="page-header"><div><h1>Website chats</h1><p>ZODO and product websites · {available ? 'Inbox online' : 'Connecting'}</p></div><button className="icon-button" aria-label="Refresh chats" onClick={() => setRevision(value => value + 1)}><RefreshCw size={18} /></button></div>
    {error && <div className="website-chat-error" role="alert">{error}</div>}
    <div className={`website-chat-layout${selected ? ' has-selection' : ''}`}>
      <aside className="website-chat-list" aria-label="Website conversations">
        <label>Status<select aria-label="Conversation status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="OPEN">Open</option><option value="CLOSED">Closed</option></select></label>
        {loading ? <p role="status">Loading conversations...</p> : items.length === 0 ? <p>No {status.toLowerCase()} conversations.</p> : items.map(item => <button disabled={busy} className={`website-chat-item${selected === item.id ? ' selected' : ''}`} key={item.id} onClick={() => open(item.id)} aria-pressed={selected === item.id}><strong>{item.name}</strong><small>{item.site === 'zodo' ? 'zodo.ca' : `${item.site}.zodo.ca`}</small><span>{item.messages[0]?.message}</span></button>)}
        <div className="website-chat-pagination"><button className="icon-button" aria-label="Previous conversations" disabled={page === 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18} /></button><span>Page {page} · {total} chats</span><button className="icon-button" aria-label="Next conversations" disabled={page * 30 >= total} onClick={() => setPage(value => value + 1)}><ChevronRight size={18} /></button></div>
      </aside>
      <div className="website-chat-thread">
        {selected && <button className="btn website-chat-back" disabled={busy} onClick={() => open('')}><ArrowLeft size={16} /> All chats</button>}
        {!selected ? <p>Select a conversation.</p> : !conversation ? <p role="status">Loading conversation...</p> : <>
          <header className="website-chat-heading"><div><h2>{conversation.name}</h2><p>{conversation.email || 'No email provided'}</p><small>{conversation.site === 'zodo' ? 'zodo.ca' : `${conversation.site}.zodo.ca`}{conversation.pagePath}</small></div><button className="btn" disabled={busy} onClick={changeStatus}>{conversation.status === 'OPEN' ? 'Close chat' : 'Reopen chat'}</button></header>
          <div ref={thread} className="website-chat-messages" role="log" aria-label="Chat messages" aria-live="polite">{conversation.messages.map(message => <article key={message.id} className={message.isStaff ? 'staff' : ''}><strong>{message.senderName}{message.isStaff ? ' · Support' : ''}</strong><p>{message.message}</p><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></article>)}</div>
          {conversation.status === 'OPEN' ? <form onSubmit={send}><label htmlFor="chat-reply">Reply</label><textarea id="chat-reply" value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} required rows={3} disabled={busy} /><button className="btn btn-primary" disabled={busy || !draft.trim()}><Send size={16} />{busy ? 'Sending...' : 'Send reply'}</button></form> : <p>This conversation is closed.</p>}
        </>}
      </div>
    </div>
  </section>;
}
