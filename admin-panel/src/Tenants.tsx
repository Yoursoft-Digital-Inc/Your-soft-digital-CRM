import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, Building2, ChevronLeft, ChevronRight, RefreshCw, Search, Users, X } from 'lucide-react';
import { getTenants } from './api';
import './accounts.css';

interface Tenant {
    id: string;
    name: string;
    slug: string;
    status: string;
    subscriptionTier: string;
    userCount: number;
    company: { email: string; domain: string } | null;
    users: Array<{ id: string; email: string; fullName: string }>;
    subscription: { planType: string; billingCycle: string; totalPaid: number } | null;
    createdAt: string;
}

const statuses = [
    { value: '', label: 'All accounts' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'TRIAL', label: 'Trial' },
    { value: 'SUSPENDED', label: 'Suspended' },
    { value: 'CANCELLED', label: 'Cancelled' },
];

export function AccountStatus({ status }: { status: string }) {
    const normalized = status.toLowerCase();
    const tone = ['active', 'trial', 'suspended', 'cancelled'].includes(normalized) ? normalized : 'expired';
    return <span className={`badge badge-${tone} account-status`}><span aria-hidden="true" />{normalized.replaceAll('_', ' ')}</span>;
}

export default function TenantsPage() {
    const [params, setParams] = useSearchParams();
    const search = params.get('q') || '';
    const status = params.get('status') || '';
    const requestedPage = Number(params.get('page'));
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const [tenants, setTenants] = useState<Tenant[]>([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [error, setError] = useState(false);
    const [revision, setRevision] = useState(0);
    const requestKey = JSON.stringify([page, search, status, revision]);
    const [loadedKey, setLoadedKey] = useState('');
    const loading = loadedKey !== requestKey;

    useEffect(() => {
        let current = true;
        const timer = window.setTimeout(() => {
            getTenants({ page, limit: 20, ...(search.trim() ? { search: search.trim() } : {}), ...(status ? { status } : {}) })
                .then((response) => {
                    if (!current) return;
                    const result = response.data.data;
                    setError(false);
                    setTenants(result.data || []);
                    setTotal(result.total || 0);
                    setTotalPages(Math.max(1, result.totalPages || 1));
                })
                .catch(() => { if (current) setError(true); })
                .finally(() => { if (current) setLoadedKey(requestKey); });
        }, search ? 300 : 0);
        return () => { current = false; window.clearTimeout(timer); };
    }, [page, search, status, revision, requestKey]);

    const updateFilter = (key: string, value: string) => {
        setParams((previous) => {
            const next = new URLSearchParams(previous);
            if (value) next.set(key, value); else next.delete(key);
            next.delete('page');
            return next;
        }, { replace: true });
    };

    const changePage = (value: number) => setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set('page', String(value));
        return next;
    });

    const clearFilters = () => setParams({}, { replace: true });
    const hasFilters = Boolean(search || status);
    const pageStart = total && tenants.length ? (page - 1) * 20 + 1 : 0;
    const backTo = `/tenants${params.size ? `?${params.toString()}` : ''}`;

    return (
        <div className="accounts-page">
            <div className="page-header">
                <div><h1 className="page-title">Accounts</h1><p className="page-subtitle">Every workspace, its people, and its plan.</p></div>
                <button className="btn btn-ghost" onClick={() => setRevision((value) => value + 1)} disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh</button>
            </div>
            <section className="card account-directory" aria-label="Account directory">
                <div className="account-directory-heading">
                    <div><h2>Account directory</h2><span className="account-count" aria-live="polite">{loading ? 'Loading accounts…' : error ? 'Unable to load' : `${total.toLocaleString()} ${total === 1 ? 'account' : 'accounts'}${hasFilters ? ' matching your filters' : ' across your platform'}`}</span></div>
                    <div className="account-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search accounts" placeholder="Search account name or slug…" value={search} onChange={(event) => updateFilter('q', event.target.value)} />{search && <button className="account-clear" aria-label="Clear search" onClick={() => updateFilter('q', '')}><X size={15} /></button>}</div>
                </div>
                <div className="account-filter-bar">
                    <div className="account-filters" role="group" aria-label="Filter by account status">{statuses.map((item) => <button key={item.value} className={status === item.value ? 'is-selected' : ''} aria-pressed={status === item.value} onClick={() => updateFilter('status', item.value)}>{item.label}</button>)}</div>
                    {hasFilters && <button className="account-text-button" onClick={clearFilters}>Clear filters <X size={13} /></button>}
                </div>
                {error && !loading ? <div className="account-state" role="alert"><span className="account-state-icon"><AlertCircle size={23} /></span><h3>Accounts couldn’t be loaded</h3><p>Check your connection and try again.</p><button className="btn btn-primary" onClick={() => setRevision((value) => value + 1)}><RefreshCw size={15} /> Try again</button></div>
                    : !loading && tenants.length === 0 ? <div className="account-state"><span className="account-state-icon"><Building2 size={24} /></span><h3>{hasFilters ? 'No matching accounts' : page > 1 ? 'No accounts on this page' : 'No accounts yet'}</h3><p>{hasFilters ? 'Try another account name or clear your filters.' : page > 1 ? 'The account list has changed. Return to the first page.' : 'New workspaces will appear here after registration.'}</p>{hasFilters ? <button className="btn btn-ghost" onClick={clearFilters}>Clear filters</button> : page > 1 ? <button className="btn btn-ghost" onClick={() => changePage(1)}>Go to first page</button> : null}</div>
                    : <div className="account-table-scroll" aria-busy={loading}><table className="account-table"><thead><tr><th scope="col">Workspace</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Plan</th><th scope="col">Team</th><th scope="col">Joined</th><th scope="col"><span className="account-sr-only">Open account</span></th></tr></thead>
                        <tbody>{loading ? Array.from({ length: 6 }, (_, index) => <tr key={index} aria-hidden="true">{Array.from({ length: 7 }, (__, column) => <td key={column}><div className={`account-skeleton ${column === 0 ? 'wide' : ''}`} /></td>)}</tr>) : tenants.map((tenant) => <tr key={tenant.id}>
                            <td><Link to={`/tenants/${tenant.id}`} state={{ backTo }} className="account-identity"><span className="account-avatar" aria-hidden="true">{tenant.name.slice(0, 2).toUpperCase()}</span><span><strong>{tenant.name}</strong><small>{tenant.slug}</small></span></Link></td>
                            <td><span className="account-cell-main">{tenant.company?.email || tenant.users?.[0]?.email || 'No email added'}</span><small className="account-cell-secondary">{tenant.company?.domain || 'No domain configured'}</small></td>
                            <td><AccountStatus status={tenant.status} /></td>
                            <td><span className="account-cell-main account-plan">{(tenant.subscription?.planType || tenant.subscriptionTier || 'Free').replaceAll('_', ' ').toLowerCase()}</span><small className="account-cell-secondary account-plan">{tenant.subscription?.billingCycle?.toLowerCase() || 'No subscription'}</small></td>
                            <td><span className="account-team-count"><Users size={14} aria-hidden="true" />{tenant.userCount.toLocaleString()}</span></td>
                            <td className="account-date">{new Date(tenant.createdAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                            <td><Link className="account-open" to={`/tenants/${tenant.id}`} state={{ backTo }} aria-label={`View ${tenant.name}`}><ArrowUpRight size={18} /></Link></td>
                        </tr>)}</tbody></table></div>}
                {(!error || loading) && <div className="account-pagination"><span>{loading ? 'Loading…' : `Showing ${pageStart}–${tenants.length ? Math.min((page - 1) * 20 + tenants.length, total) : 0} of ${total.toLocaleString()} ${total === 1 ? 'account' : 'accounts'}`}</span><nav aria-label="Account pagination"><button className="btn btn-ghost" disabled={loading || page <= 1} onClick={() => changePage(page - 1)} aria-label="Previous page"><ChevronLeft size={15} /><span>Previous</span></button><span className="account-page-number">{page} / {totalPages}</span><button className="btn btn-ghost" disabled={loading || page >= totalPages} onClick={() => changePage(page + 1)} aria-label="Next page"><span>Next</span><ChevronRight size={15} /></button></nav></div>}
            </section>
            <p className="account-directory-note">Open an account to review activity, billing, and access.</p>
        </div>
    );
}
