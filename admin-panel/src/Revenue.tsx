import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, RefreshCw, Search, TriangleAlert } from 'lucide-react';
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { getRevenue } from './api';
import './operations.css';

interface RevenueData {
    totalRevenue: number; revenueThisMonth: number; revenueThisYear: number; mrr: number; arr: number;
    revenueByPlan: Record<string, number>; revenueByBillingCycle: Record<string, number>;
    topPayingTenants: { name: string; revenue: number }[];
}
const money = (n: number) => `$${n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const compactMoney = (n: number) => `$${Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`;
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replaceAll('_', ' ');
const planColors: Record<string, string> = {
    trial: 'var(--brand-blue)', free: 'var(--brand-blue)',
    starter: 'var(--brand-green)', basic: 'var(--brand-green)',
    professional: 'var(--brand-orange)', standard: 'var(--brand-orange)',
    enterprise: 'var(--brand-yellow)', premium: 'var(--brand-yellow)',
};

export default function RevenuePage() {
    const [data, setData] = useState<RevenueData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const [query, setQuery] = useState('');
    const [updated, setUpdated] = useState<Date | null>(null);
    useEffect(() => {
        let active = true;
        getRevenue().then(r => { if (active) { setData(r.data.data); setUpdated(new Date()); } })
            .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [revision]);
    const refresh = () => { setLoading(true); setError(false); setRevision(n => n + 1); };
    const plans = Object.entries(data?.revenueByPlan || {}).map(([name, value]) => ({ name: label(name), value }));
    const cycles = Object.entries(data?.revenueByBillingCycle || {});
    const cycleTotal = cycles.reduce((sum, [, value]) => sum + value, 0);
    const tenants = (data?.topPayingTenants || []).map((tenant, index) => ({ ...tenant, rank: index + 1 }))
        .filter(tenant => tenant.name.toLowerCase().includes(query.toLowerCase()));

    return <div className="ops-page">
        <div className="page-header"><div><h1 className="page-title">Revenue</h1><p className="page-subtitle">Recurring income and revenue across your accounts.</p></div><button className="btn btn-ghost" disabled={loading} onClick={refresh}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />{loading ? 'Refreshing' : 'Refresh'}</button></div>
        {error && <div className="ops-error" role="alert"><TriangleAlert size={18} /><span>{data ? 'Could not refresh revenue. Showing the last loaded data.' : 'Revenue could not be loaded. Try again.'}</span><button className="btn btn-ghost" onClick={refresh}>Try again</button></div>}
        {loading && !data && <div className="ops-loading" role="status"><RefreshCw size={22} className="animate-spin" /><span>Loading revenue…</span></div>}
        {data && <>
            <section className="ops-metrics" aria-label="Revenue summary">
                {[
                    ['Total revenue', money(data.totalRevenue), 'All recorded payments'],
                    ['Monthly recurring', money(data.mrr), 'Active subscription rates'],
                    ['Annual recurring', money(data.arr), 'Monthly recurring × 12'],
                    ['This month · estimate', money(data.revenueThisMonth), 'Based on subscription updates'],
                ].map(([title, value, detail]) => <div className="ops-metric" key={title}><span>{title}</span><strong>{value}</strong><small>{detail}</small></div>)}
            </section>
            <div className="ops-two-column">
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Revenue by plan</h2><p>Total recorded payments by subscription plan.</p></div><span className="ops-tag">All time</span></div>
                    {plans.some(plan => plan.value > 0) ? <div className="ops-chart" role="img" aria-label={plans.map(plan => `${plan.name}: ${money(plan.value)}`).join(', ')}><ResponsiveContainer width="100%" height={280}><BarChart data={plans} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} dy={8} /><YAxis tickFormatter={compactMoney} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} width={62} /><Tooltip cursor={{ fill: 'var(--blue-soft)' }} formatter={value => [money(Number(value)), 'Revenue']} contentStyle={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-primary)' }} itemStyle={{ color: 'var(--text-primary)' }} /><Bar dataKey="value" fill="var(--brand-blue)" radius={[5, 5, 0, 0]} maxBarSize={56} isAnimationActive={false}>{plans.map(plan => <Cell key={plan.name} stroke="var(--text-secondary)" strokeWidth={1} fill={planColors[plan.name.toLowerCase()] || 'var(--brand-blue)'} />)}</Bar></BarChart></ResponsiveContainer></div> : <div className="ops-empty"><h3>No recorded revenue yet</h3><p>Plan revenue will appear when subscription payments are recorded.</p></div>}
                </section>
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Billing mix</h2><p>Revenue by billing cycle.</p></div></div><div className="ops-breakdown">
                    {cycles.map(([name, value]) => <div className="ops-breakdown-item" key={name}><div><span>{label(name)}</span><strong>{money(value)}</strong></div><div className="ops-progress"><span style={{ width: `${cycleTotal > 0 ? value / cycleTotal * 100 : 0}%`, background: ['annual', 'annually', 'yearly'].includes(name.toLowerCase()) ? 'var(--brand-green)' : 'var(--brand-blue)' }} /></div><small>{cycleTotal > 0 ? (value / cycleTotal * 100).toFixed(1) : '0'}% of recorded revenue</small></div>)}
                    {cycles.length === 0 && <p className="ops-muted">No billing data available.</p>}
                </div><div className="ops-footnote"><span>This year · estimate</span><strong>{money(data.revenueThisYear)}</strong><p>Includes recorded payments for subscriptions updated this year.</p></div></section>
            </div>
            <section className="ops-surface ops-table-surface"><div className="ops-section-heading"><div><h2>Top accounts</h2><p>Your highest-paying accounts, ranked by recorded revenue.</p></div><label className="ops-search"><Search size={16} /><input aria-label="Search top accounts" placeholder="Search accounts…" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
                <div className="ops-table-wrap"><table><thead><tr><th scope="col">Rank</th><th scope="col">Account</th><th scope="col" className="ops-numeric">Revenue</th><th scope="col"><span className="sr-only">Account action</span></th></tr></thead><tbody>{tenants.map(tenant => <tr key={`${tenant.rank}-${tenant.name}`}><td className="ops-muted">{String(tenant.rank).padStart(2, '0')}</td><td><span className="ops-account"><span className="ops-avatar">{tenant.name.slice(0, 2).toUpperCase()}</span><strong>{tenant.name}</strong></span></td><td className="ops-numeric">{money(tenant.revenue)}</td><td className="ops-numeric"><Link className="ops-table-link" to={`/tenants?q=${encodeURIComponent(tenant.name)}`} aria-label={`Find ${tenant.name} in accounts`}><ArrowUpRight size={17} /></Link></td></tr>)}</tbody></table></div>
                {tenants.length === 0 && <div className="ops-empty"><h3>{query ? 'No matching accounts' : 'No account revenue yet'}</h3><p>{query ? 'Try another account name.' : 'Accounts will appear here once revenue is available.'}</p>{query && <button className="btn btn-ghost" onClick={() => setQuery('')}>Clear search</button>}</div>}
            </section>
            {updated && <p className="ops-updated">Last refreshed {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
        </>}
    </div>;
}
