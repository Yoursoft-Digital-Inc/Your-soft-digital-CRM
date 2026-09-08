import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboardMetrics, getTenants } from './api';
import { Building2, Users, Wallet, ArrowUpRight, RefreshCw, Download, CalendarDays, CircleAlert, Clock3, ChevronRight, ShieldCheck, CreditCard, Info } from 'lucide-react';

interface Metrics {
  tenants: { total: number; active: number; trial: number; suspended: number; cancelled: number };
  subscriptions: { activeMonthly: number; activeYearly: number; expired: number; total: number };
  users: { total: number; activeInLast30Days: number };
  newSignupsLast30Days: number;
  revenue: { mrr: number; arr: number; totalRevenue: number };
}
interface RecentAccount { id: string; name: string; slug: string; status: string; subscriptionTier: string; userCount: number; createdAt: string; company?: { email?: string }; subscription?: { planType?: string } | null }
const money = (amount: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(amount);
const date = (value: string) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const titleCase = (value: string) => value.toLowerCase().replace(/(^|[_\s])\S/g, letter => letter.replace('_', ' ').toUpperCase());

export default function Dashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [accounts, setAccounts] = useState<RecentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accountsError, setAccountsError] = useState('');
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsUpdatedAt, setAccountsUpdatedAt] = useState<Date | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [view, setView] = useState<'accounts' | 'subscriptions'>('accounts');

  useEffect(() => {
    let active = true;
    getDashboardMetrics().then(response => {
      if (!active) return;
      setMetrics(response.data.data); setError('');
    }).catch(() => { if (active) setError('We couldn’t load the platform overview. Please try again.'); })
      .finally(() => { if (active) setLoading(false); });
    getTenants({ limit: 5, page: 1 }).then(response => {
      if (!active) return;
      setAccounts(response.data.data.data); setAccountsError(''); setAccountsUpdatedAt(new Date());
    }).catch(() => { if (active) setAccountsError('Recent accounts are unavailable.'); })
      .finally(() => { if (active) setAccountsLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  const reload = () => { setLoading(true); setAccountsLoading(true); setRefresh(value => value + 1); };

  const exportMetrics = () => {
    if (!metrics) return;
    const rows = [
      ['Metric', 'Value'], ['Total accounts', metrics.tenants.total], ['Active accounts', metrics.tenants.active],
      ['Trial accounts', metrics.tenants.trial], ['Suspended accounts', metrics.tenants.suspended], ['Cancelled accounts', metrics.tenants.cancelled],
      ['Total users', metrics.users.total], ['Active users (30 days)', metrics.users.activeInLast30Days],
      ['New accounts (30 days)', metrics.newSignupsLast30Days], ['Monthly recurring revenue', metrics.revenue.mrr],
      ['Annual recurring revenue', metrics.revenue.arr], ['Recorded revenue', metrics.revenue.totalRevenue],
    ];
    const url = URL.createObjectURL(new Blob([rows.map(row => row.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = `zodo-overview-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const statuses = metrics ? view === 'accounts' ? [
    { label: 'Active', value: metrics.tenants.active, color: 'var(--brand-green)', to: '/tenants?status=ACTIVE' },
    { label: 'On trial', value: metrics.tenants.trial, color: 'var(--brand-yellow)', to: '/tenants?status=TRIAL' },
    { label: 'Suspended', value: metrics.tenants.suspended, color: 'var(--brand-orange)', to: '/tenants?status=SUSPENDED' },
    { label: 'Cancelled', value: metrics.tenants.cancelled, color: 'var(--border)', to: '/tenants?status=CANCELLED' },
  ] : [
    { label: 'Monthly', value: metrics.subscriptions.activeMonthly, color: 'var(--brand-blue)', to: '/subscriptions' },
    { label: 'Yearly', value: metrics.subscriptions.activeYearly, color: 'var(--brand-green)', to: '/subscriptions' },
    { label: 'Expired', value: metrics.subscriptions.expired, color: 'var(--brand-orange)', to: '/subscriptions' },
    { label: 'Other', value: Math.max(0, metrics.subscriptions.total - metrics.subscriptions.activeMonthly - metrics.subscriptions.activeYearly - metrics.subscriptions.expired), color: 'var(--brand-yellow)', to: '/subscriptions' },
  ] : [];
  const total = statuses.reduce((sum, item) => sum + item.value, 0);

  return <div className="dashboard">
    <div className="page-header">
      <div><h1 className="page-title">Workspace overview</h1><p className="page-subtitle">A clear view of your accounts, revenue, and what needs attention.</p></div>
      <div className="dashboard-actions"><span className="snapshot-date"><CalendarDays size={14} />{date(new Date().toISOString())}</span><button className="btn btn-ghost" onClick={exportMetrics} disabled={!metrics}><Download size={14} /> Export</button><button className="btn btn-primary" onClick={reload} disabled={loading || accountsLoading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh</button></div>
    </div>
    {error && <div className="error-notice" role="alert"><CircleAlert size={18} /><span>{error}</span><button className="btn btn-ghost" onClick={reload} disabled={loading}>Try again</button></div>}
    {!metrics ? loading ? <div role="status" aria-label="Loading overview"><div className="skeleton skeleton-stat" /><div className="dashboard-middle"><div className="skeleton skeleton-panel" /><div className="skeleton skeleton-panel" /></div></div> : <div className="empty-state"><Building2 size={32} /><h2>Overview unavailable</h2><p>Your workspace navigation is ready. Retry the request or open an account.</p><Link to="/tenants" className="btn btn-primary">Open accounts</Link></div> : <>
      <div className="dashboard-kpis" aria-label="Platform metrics">
        {[
          { label: 'Total accounts', value: metrics.tenants.total.toLocaleString(), icon: Building2, tone: 'blue', tag: `${metrics.tenants.active} active`, note: 'across the platform' },
          { label: 'Monthly recurring revenue', value: money(metrics.revenue.mrr), icon: Wallet, tone: 'green', tag: `${money(metrics.revenue.arr)} ARR`, note: 'annualized' },
          { label: 'Trial accounts', value: metrics.tenants.trial.toLocaleString(), icon: Clock3, tone: 'yellow', tag: `${metrics.newSignupsLast30Days} new`, note: 'accounts in 30 days' },
          { label: 'Total users', value: metrics.users.total.toLocaleString(), icon: Users, tone: 'orange', tag: `${metrics.users.activeInLast30Days} active`, note: 'in the last 30 days' },
        ].map(item => <div className="dashboard-kpi" data-tone={item.tone} key={item.label}><div className="dashboard-kpi-title"><span>{item.label}</span><item.icon size={16} strokeWidth={1.5} /></div><div className="dashboard-kpi-number">{item.value}</div><div className="dashboard-kpi-meta"><span className="metric-tag">{item.tag}</span><span>{item.note}</span></div></div>)}
      </div>
      <div className="dashboard-middle">
        <section className="card">
          <div className="section-heading"><div><h2>Account health</h2><p>Understand where your customer relationships stand.</p></div><div className="segmented-control" aria-label="Health breakdown"><button aria-pressed={view === 'accounts'} onClick={() => setView('accounts')}>Accounts</button><button aria-pressed={view === 'subscriptions'} onClick={() => setView('subscriptions')}>Subscriptions</button></div></div>
          <div className="health-summary"><strong>{total.toLocaleString()}</strong><span>{view === 'accounts' ? 'total accounts' : 'total subscriptions'}</span></div>
          <div className="lifecycle-bar" role="img" aria-label={statuses.map(item => `${item.label}: ${item.value}`).join(', ')}>{statuses.map(item => <span key={item.label} style={{ width: `${total ? item.value / total * 100 : 0}%`, background: item.color }} />)}</div>
          <div className="status-breakdown">{statuses.map(item => <Link to={item.to} key={item.label} aria-label={`${item.label}: ${item.value} ${view}, ${total ? Math.round(item.value / total * 100) : 0} percent. View details`}><span className="status-label"><span className="status-dot" style={{ background: item.color }} />{item.label}</span><strong>{item.value}<small>{total ? Math.round(item.value / total * 100) : 0}%</small></strong></Link>)}</div>
          <div className="panel-footnote"><Info size={13} /><span>{view === 'accounts' ? 'Select a status to review the matching accounts.' : 'Monthly and yearly counts include active subscriptions only.'}</span></div>
        </section>
        <section className="card"><div className="section-heading"><div><h2>Needs attention</h2><p>Your next steps, in one place.</p></div><span className="badge badge-account-care">Account care</span></div>
          <div className="attention-list">
            <Link to="/tenants?status=TRIAL" className="attention-item"><span className="attention-icon" data-tone="yellow"><Clock3 size={17} /></span><div><strong>{metrics.tenants.trial} {metrics.tenants.trial === 1 ? 'account' : 'accounts'} on trial</strong><p>Review their plan and onboarding progress</p></div><ChevronRight size={15} /></Link>
            <Link to="/tenants?status=SUSPENDED" className="attention-item"><span className="attention-icon" data-tone="orange"><CircleAlert size={17} /></span><div><strong>{metrics.tenants.suspended} suspended {metrics.tenants.suspended === 1 ? 'account' : 'accounts'}</strong><p>Check access and account status</p></div><ChevronRight size={15} /></Link>
            <Link to="/subscriptions" className="attention-item"><span className="attention-icon" data-tone="blue"><CreditCard size={17} /></span><div><strong>{metrics.subscriptions.expired} expired {metrics.subscriptions.expired === 1 ? 'subscription' : 'subscriptions'}</strong><p>Review renewals and billing details</p></div><ChevronRight size={15} /></Link>
          </div>
        </section>
      </div>
      <section className="card recent-accounts">
        <div className="section-heading"><div><h2>Recent accounts</h2><p>The latest companies to join your platform.</p></div><Link to="/tenants" className="text-link">View all accounts <ArrowUpRight size={14} /></Link></div>
        {accountsLoading && !accounts.length ? <div className="empty-state" role="status"><RefreshCw size={22} className="animate-spin" /><p>Loading recent accounts…</p></div> : accountsError ? <div className="error-notice" role="alert"><CircleAlert size={16} />{accountsError}<button className="btn btn-ghost" onClick={reload} disabled={loading || accountsLoading}>Retry</button></div> : accounts.length ? <div className="table-scroll"><table><thead><tr><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Plan</th><th scope="col">Users</th><th scope="col">Joined</th><th scope="col"><span className="sr-only">View account</span></th></tr></thead><tbody>{accounts.map(account => <tr key={account.id}><td><Link className="account-name-cell" to={`/tenants/${account.id}`}><span className="account-initials">{account.name.split(' ').map(part => part[0]).slice(0,2).join('').toUpperCase()}</span><span><strong>{account.name}</strong><small>{account.company?.email || account.slug}</small></span></Link></td><td><span className={`badge badge-${account.status.toLowerCase()}`}><span className="status-dot" style={{ background: 'currentColor', width: 4, height: 4, borderRadius: '50%' }} />{titleCase(account.status)}</span></td><td>{titleCase(account.subscription?.planType || account.subscriptionTier || 'No plan')}</td><td>{account.userCount}</td><td style={{ color: 'var(--text-secondary)' }}>{date(account.createdAt)}</td><td><Link to={`/tenants/${account.id}`} className="icon-button" aria-label={`View ${account.name}`}><ArrowUpRight size={15} /></Link></td></tr>)}</tbody></table></div> : <div className="empty-state"><Building2 size={26} /><p>Accounts will appear here once companies join the platform.</p></div>}
        <div className="table-footer"><span>{accounts.length} most recent accounts</span><span>{accountsLoading ? 'Refreshing accounts…' : accountsUpdatedAt ? `Updated at ${accountsUpdatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Awaiting update'}</span></div>
      </section>
      <div className="panel-footnote" style={{ border: 0, marginTop: 4 }}><ShieldCheck size={13} />Metrics reflect the latest successful request. Monetary values use the platform’s dollar amounts.</div>
    </>}
  </div>;
}
