import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';
import { getSubscriptions } from './api';
import './operations.css';

interface SubData {
    total: number; active: number; trial: number; cancelled: number; expired: number;
    upcomingRenewals7Days: number; upcomingRenewals30Days: number; failedPayments: number;
    trialToPaidConversionRate: number; churnRate: number;
    planDistribution: { plan: string; count: number }[];
}
const planColors: Record<string, string> = {
    trial: 'var(--brand-blue)', free: 'var(--brand-blue)',
    starter: 'var(--brand-green)', basic: 'var(--brand-green)',
    professional: 'var(--brand-orange)', standard: 'var(--brand-orange)',
    enterprise: 'var(--brand-yellow)', premium: 'var(--brand-yellow)',
};

export default function SubscriptionsPage() {
    const [data, setData] = useState<SubData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const [updated, setUpdated] = useState<Date | null>(null);
    useEffect(() => {
        let active = true;
        getSubscriptions().then(r => { if (active) { setData(r.data.data); setUpdated(new Date()); } })
            .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [revision]);
    const refresh = () => { setLoading(true); setError(false); setRevision(n => n + 1); };
    const plans = [...(data?.planDistribution || [])].sort((a, b) => b.count - a.count);

    return <div className="ops-page">
        <div className="page-header"><div><h1 className="page-title">Subscriptions</h1><p className="page-subtitle">Account plans, renewals and subscription health.</p></div><button className="btn btn-ghost" disabled={loading} onClick={refresh}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />{loading ? 'Refreshing' : 'Refresh'}</button></div>
        {error && <div className="ops-error" role="alert"><TriangleAlert size={18} /><span>{data ? 'Could not refresh subscriptions. Showing the last loaded data.' : 'Subscriptions could not be loaded. Try again.'}</span><button className="btn btn-ghost" onClick={refresh}>Try again</button></div>}
        {loading && !data && <div className="ops-loading" role="status"><RefreshCw size={22} className="animate-spin" /><span>Loading subscriptions…</span></div>}
        {data && <>
            <section className="ops-metrics" aria-label="Subscription summary">{[
                ['Total subscriptions', data.total.toLocaleString(), 'Across all accounts', 'blue'],
                ['Active', data.active.toLocaleString(), 'Currently paid subscriptions', 'green'],
                ['On trial', data.trial.toLocaleString(), 'Evaluating the platform', 'yellow'],
                ['Renewing this week', data.upcomingRenewals7Days.toLocaleString(), 'Next 7 days', 'orange'],
            ].map(([title, value, detail, tone]) => <div className="ops-metric" data-tone={tone} key={title}><span>{title}</span><strong>{value}</strong><small>{detail}</small></div>)}</section>
            <div className={`ops-status-banner${data.failedPayments > 0 ? ' attention' : ''}`}>
                {data.failedPayments > 0 ? <TriangleAlert size={21} /> : <CheckCircle2 size={21} />}<div><strong>{data.failedPayments > 0 ? `${data.failedPayments.toLocaleString()} ${data.failedPayments === 1 ? 'subscription has' : 'subscriptions have'} failed payments` : 'No failed payments reported'}</strong><p>{data.failedPayments > 0 ? 'Review account billing details to follow up on failed payments.' : 'There are no subscriptions with recorded payment failures.'}</p></div><Link className="btn btn-ghost" to="/tenants">View accounts <ArrowUpRight size={15} /></Link>
            </div>
            <div className="ops-two-column">
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Plan distribution</h2><p>Subscriptions across all statuses, grouped by plan.</p></div><span className="ops-tag">{data.total.toLocaleString()} total</span></div>
                    {plans.some(plan => plan.count > 0) ? <div className="ops-breakdown">{plans.map(plan => <div className="ops-breakdown-item" key={plan.plan}><div><span>{plan.plan.charAt(0).toUpperCase() + plan.plan.slice(1).toLowerCase().replaceAll('_', ' ')}</span><strong>{plan.count.toLocaleString()} <span className="ops-muted">{plan.count === 1 ? 'subscription' : 'subscriptions'}</span></strong></div><div className="ops-progress"><span style={{ width: `${data.total > 0 ? Math.min(100, plan.count / data.total * 100) : 0}%`, background: planColors[plan.plan.toLowerCase()] || 'var(--brand-blue)' }} /></div><small>{data.total > 0 ? (plan.count / data.total * 100).toFixed(1) : '0'}% of subscriptions</small></div>)}</div> : <div className="ops-empty"><h3>No subscriptions yet</h3><p>Plan distribution will appear as accounts start subscribing.</p><Link className="btn btn-ghost" to="/tenants">View accounts <ArrowUpRight size={15} /></Link></div>}
                </section>
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Upcoming renewals</h2><p>Scheduled subscription billing dates.</p></div></div><dl className="ops-detail-list"><div><dt>Next 7 days</dt><dd>{data.upcomingRenewals7Days.toLocaleString()}</dd></div><div><dt>Next 30 days</dt><dd>{data.upcomingRenewals30Days.toLocaleString()}</dd></div></dl><div className="ops-footnote"><p>The 30-day total includes subscriptions renewing in the next 7 days.</p></div></section>
            </div>
            <div className="ops-two-column ops-equal-columns">
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Subscription lifecycle</h2><p>Current subscription states across the platform.</p></div></div><div className="ops-state-grid"><div><strong>{data.active.toLocaleString()}</strong><span>Active</span></div><div><strong>{data.trial.toLocaleString()}</strong><span>Trial</span></div><div><strong>{data.cancelled.toLocaleString()}</strong><span>Cancelled</span></div><div><strong>{data.expired.toLocaleString()}</strong><span>Expired</span></div></div></section>
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Subscription ratios</h2><p>Current account mix, rather than historical conversion trends.</p></div></div><div className="ops-breakdown"><div className="ops-breakdown-item"><div><span>Paid share of active and trial</span><strong>{data.trialToPaidConversionRate}%</strong></div><div className="ops-progress"><span style={{ width: `${Math.min(100, Math.max(0, data.trialToPaidConversionRate))}%`, background: 'var(--brand-green)' }} /></div><small>Active subscriptions ÷ active and trial subscriptions</small></div><div className="ops-breakdown-item"><div><span>Cancelled or expired share</span><strong>{data.churnRate}%</strong></div><div className="ops-progress"><span style={{ width: `${Math.min(100, Math.max(0, data.churnRate))}%`, background: 'var(--brand-orange)' }} /></div><small>Cancelled and expired subscriptions ÷ all subscriptions</small></div></div></section>
            </div>
            {updated && <p className="ops-updated">Last refreshed {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
        </>}
    </div>;
}
