import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';
import { getSystemHealth } from './api';
import './operations.css';

interface Health {
    server: { uptime: string; platform: string; hostname: string; nodeVersion: string; cpuCores: number; loadAverage: Record<string, number> };
    memory: { total: string; used: string; free: string; usagePercent: number };
    database: { latencyMs: number; sizeMB: number; status: string };
    apiPerformance: { responseTimeMs: number; status: string };
    records: { totalTenants: number; totalUsers: number; totalLeads: number; totalClients: number; totalInvoices: number; auditLogs: number };
    errors: { last24Hours: number };
}

export default function SystemHealthPage() {
    const [data, setData] = useState<Health | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const [updated, setUpdated] = useState<Date | null>(null);
    useEffect(() => {
        let active = true;
        getSystemHealth().then(r => { if (active) { setData(r.data.data); setUpdated(new Date()); } })
            .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [revision]);
    const refresh = () => { setLoading(true); setError(false); setRevision(n => n + 1); };
    const isHealthy = (status: string) => ['healthy', 'excellent', 'good'].includes(status.toLowerCase());
    const healthy = data && isHealthy(data.database.status) && isHealthy(data.apiPerformance.status) && data.memory.usagePercent <= 80;

    return <div className="ops-page">
        <div className="page-header"><div><h1 className="page-title">System health</h1><p className="page-subtitle">Service availability, infrastructure and platform capacity.</p></div><button className="btn btn-ghost" disabled={loading} onClick={refresh}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />{loading ? 'Checking' : 'Run health check'}</button></div>
        {error && <div className="ops-error" role="alert"><TriangleAlert size={18} /><span>{data ? 'The health check failed. Showing the last successful snapshot.' : 'System health could not be loaded. Try again.'}</span><button className="btn btn-ghost" onClick={refresh}>Try again</button></div>}
        {loading && !data && <div className="ops-loading" role="status"><RefreshCw size={22} className="animate-spin" /><span>Checking system health…</span></div>}
        {data && <>
            <div className={`ops-status-banner${healthy ? '' : ' attention'}`}>{healthy ? <CheckCircle2 size={23} /> : <TriangleAlert size={23} />}<div><strong>{healthy ? 'Monitored services are healthy' : 'System metrics need attention'}</strong><p>{healthy ? 'Database checks and memory usage are within their reported thresholds.' : 'Review the service checks and memory usage below.'}</p></div>{updated && <span className="ops-muted">Checked {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}</div>
            <section className="ops-metrics" aria-label="Infrastructure summary">{[
                ['Server uptime', data.server.uptime, 'Since the last host restart'],
                ['Database latency', `${data.database.latencyMs} ms`, 'Latest database query'],
                ['Database size', data.database.sizeMB < 0 ? 'Unavailable' : `${data.database.sizeMB.toLocaleString()} MB`, 'Current database storage'],
                ['Memory usage', `${data.memory.usagePercent}%`, `${data.memory.used} of ${data.memory.total}`],
            ].map(([title, value, detail]) => <div className="ops-metric" key={title}><span>{title}</span><strong>{value}</strong><small>{detail}</small></div>)}</section>
            <div className="ops-two-column ops-equal-columns">
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Service checks</h2><p>Results from the latest health snapshot.</p></div></div><dl className="ops-detail-list"><div><dt>Database connection</dt><dd><span className={`ops-status${isHealthy(data.database.status) ? '' : ' attention'}`}>{data.database.status}</span></dd></div><div><dt>API health estimate</dt><dd><span className={`ops-status${isHealthy(data.apiPerformance.status) ? '' : ' attention'}`}>{data.apiPerformance.status}</span></dd></div><div><dt>API latency estimate</dt><dd>{data.apiPerformance.responseTimeMs} ms</dd></div></dl><div className="ops-footnote"><p>API health and latency are estimated from the database check; this is not an end-to-end request measurement.</p></div></section>
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Memory</h2><p>Current memory use on the application host.</p></div><span className="ops-tag" style={{ background: data.memory.usagePercent > 80 ? 'var(--yellow-soft)' : 'var(--green-soft)', color: data.memory.usagePercent > 80 ? 'var(--yellow-ink)' : 'var(--green-ink)' }}>{data.memory.usagePercent > 80 ? 'High usage' : 'Within threshold'}</span></div><div className="ops-memory-value"><strong style={{ color: data.memory.usagePercent > 80 ? 'var(--orange-ink)' : 'var(--green-ink)' }}>{data.memory.usagePercent}<span className="ops-muted">%</span></strong><span>{data.memory.free} available</span></div><div className="ops-progress" role="meter" aria-label="Memory usage" aria-valuenow={data.memory.usagePercent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, Math.max(0, data.memory.usagePercent))}%`, background: data.memory.usagePercent > 80 ? 'var(--brand-orange)' : 'var(--brand-green)' }} /></div><dl className="ops-detail-list"><div><dt>Used</dt><dd>{data.memory.used}</dd></div><div><dt>Total capacity</dt><dd>{data.memory.total}</dd></div></dl></section>
            </div>
            <section className="ops-surface"><div className="ops-section-heading"><div><h2>Platform records</h2><p>Current record counts across the database.</p></div></div><div className="ops-records">{[
                ['Accounts', data.records.totalTenants], ['Users', data.records.totalUsers], ['Leads', data.records.totalLeads], ['Clients', data.records.totalClients], ['Invoices', data.records.totalInvoices], ['Audit logs', data.records.auditLogs],
            ].map(([name, value]) => <div key={name}><strong>{value.toLocaleString()}</strong><span>{name}</span></div>)}</div><div className="ops-footnote"><span>Audit events · last 24 hours</span><strong>{data.errors.last24Hours.toLocaleString()}</strong><p>This counts recorded audit activity, not an error rate.</p></div></section>
            <div className="ops-two-column ops-equal-columns">
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>Server details</h2><p>Application runtime and host information.</p></div></div><dl className="ops-detail-list">{[
                    ['Platform', data.server.platform], ['Hostname', data.server.hostname], ['Node.js version', data.server.nodeVersion], ['CPU cores', data.server.cpuCores],
                ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></section>
                <section className="ops-surface"><div className="ops-section-heading"><div><h2>CPU load</h2><p>Average system load across recent time windows.</p></div></div><dl className="ops-detail-list">{[['1 minute', '1min'], ['5 minutes', '5min'], ['15 minutes', '15min']].map(([name, key]) => <div key={key}><dt>{name}</dt><dd>{data.server.loadAverage[key] ?? 'Unavailable'}</dd></div>)}</dl><div className="ops-footnote"><p>Load values represent queued and running work. Compare them with the host’s {data.server.cpuCores} CPU cores.</p></div></section>
            </div>
        </>}
    </div>;
}
