import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Ban, Building2, Check, CheckCircle2, ChevronRight, Globe2, Loader2, Mail, MapPin, Phone, RefreshCw, Search, ShieldCheck, Wallet } from 'lucide-react';
import { activateTenant, deleteTenant, getTenantDetail, suspendTenant } from './api';
import { AccountStatus } from './Tenants';
import './accounts.css';

interface TenantDetailData {
    id: string;
    name: string;
    slug: string;
    domain: string | null;
    logo: string | null;
    status: string;
    subscriptionTier: string;
    onboardingCompleted: boolean;
    createdAt: string;
    updatedAt: string;
    company: { companyName: string; email: string; phone: string; address: string; taxId: string; domain: string; logoUrl: string | null };
    subscription: { planType: string; billingCycle: string; status: string; startDate: string; nextBillingDate: string | null; monthlyRate: number; totalPaid: number; failedPayments: number } | null;
    counts: { users: number; leads: number; clients: number; projects: number; invoices: number; roofEstimates: number; quotes: number; files: number };
    wallet: {
        balance: number;
        currency: string;
        totalRecharged: number;
        totalAiSpend: number;
        transactionCount: number;
        recentTransactions: Array<{ id: string; type: string; amount: number; description: string; balanceAfter: number; createdAt: string }>;
    } | null;
    usage: { aiRoofEstimatorRuns: number; roofEstimateRecords: number; fileStorageUsedBytes: number; fileStorageQuotaBytes: number; emailStorageUsedBytes: number; emailStorageQuotaBytes: number };
    users: Array<{
        id: string; email: string; fullName: string; phone: string | null; status: string; emailVerified: boolean; lastLoginAt: string | null; createdAt: string;
        employee: { department: string | null; position: string | null; role: { name: string } | null } | null;
    }>;
}

type AccountAction = 'suspend' | 'activate' | 'delete';
const actionLabels: Record<AccountAction, string> = { suspend: 'Suspend account', activate: 'Activate account', delete: 'Mark account cancelled' };
const actionDescriptions: Record<AccountAction, string> = {
    suspend: 'This changes the account status to Suspended. You can reactivate the account later.',
    activate: 'This changes the account status to Active. Its current plan and account records are retained.',
    delete: 'This changes the account status to Cancelled. Account records are retained. This action does not cancel its subscription.',
};
const tabs = ['overview', 'team', 'billing'] as const;

function formatBytes(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / (1024 ** index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatCurrency(value: number, currency = 'CAD') {
    return new Intl.NumberFormat('en-CA', { style: 'currency', currency }).format(value || 0);
}

function formatDate(value: string | null | undefined, withTime = false) {
    if (!value) return 'Not available';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? 'Not available' : date.toLocaleString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } as const : {}) });
}

function getAssetUrl(path: string | null | undefined) {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    const base = import.meta.env.VITE_API_URL || 'https://api.zodo.ca/api/v1/admin';
    return `${base.replace(/\/api\/v1\/admin\/?$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

function StorageMeter({ label, used, quota }: { label: string; used: number; quota: number }) {
    const percentage = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
    return <div className="account-storage"><div><strong>{label}</strong><span>{formatBytes(used)} <span className="account-muted">/ {formatBytes(quota)}</span></span></div><progress max={100} value={percentage} aria-label={`${label}: ${formatBytes(used)} used of ${formatBytes(quota)}`} /><span className="account-muted">{quota > 0 ? `${Math.round((used / quota) * 100)}% of available storage used` : 'No storage quota configured'}</span></div>;
}

export default function TenantDetailPage() {
    const { id } = useParams();
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const view = tabs.find((tab) => tab === params.get('view')) || 'overview';
    const [tenantRecord, setTenant] = useState<TenantDetailData | null>(null);
    const tenant = tenantRecord?.id === id ? tenantRecord : null;
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [revision, setRevision] = useState(0);
    const [userSearch, setUserSearch] = useState('');
    const [failedLogo, setFailedLogo] = useState<string | null>(null);
    const [action, setAction] = useState<AccountAction | null>(null);
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState('');
    const [notice, setNotice] = useState('');
    const dialog = useRef<HTMLDialogElement>(null);
    const backTo = typeof location.state?.backTo === 'string' && location.state.backTo.startsWith('/tenants') ? location.state.backTo : '/tenants';

    useEffect(() => {
        let current = true;
        setLoading(true);
        setError('');
        if (!id) { setError('This account could not be found.'); setLoading(false); return; }
        getTenantDetail(id)
            .then((response) => { if (current) setTenant(response.data.data); })
            .catch((failure: { response?: { status?: number } }) => { if (current) setError(failure.response?.status === 404 ? 'This account could not be found.' : 'Account details couldn’t be loaded. Please try again.'); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, [id, revision]);

    useEffect(() => {
        if (action) { setActionError(''); dialog.current?.showModal(); }
        else dialog.current?.close();
    }, [action]);

    const changeTab = (tab: typeof tabs[number]) => setParams(tab === 'overview' ? {} : { view: tab }, { replace: true, state: location.state });
    const performAction = async () => {
        if (!action || !tenant || saving) return;
        setSaving(true);
        setActionError('');
        try {
            if (action === 'suspend') await suspendTenant(tenant.id);
            if (action === 'activate') await activateTenant(tenant.id);
            if (action === 'delete') await deleteTenant(tenant.id);
            const nextStatus = action === 'suspend' ? 'SUSPENDED' : action === 'activate' ? 'ACTIVE' : 'CANCELLED';
            setTenant((previous) => previous ? { ...previous, status: nextStatus } : previous);
            setNotice(`Account status updated to ${nextStatus.toLowerCase()}.`);
            setAction(null);
            setRevision((previous) => previous + 1);
        } catch { setActionError('The account could not be updated. Please try again.'); }
        finally { setSaving(false); }
    };

    if (loading && !tenant) return <div className="accounts-page"><Link to={backTo} className="account-back"><ArrowLeft size={15} /> All accounts</Link><div className="card account-state" role="status"><Loader2 size={25} className="animate-spin" /><h3>Loading account</h3><p>Gathering workspace details and activity.</p></div></div>;
    if (!tenant) return <div className="accounts-page"><Link to={backTo} className="account-back"><ArrowLeft size={15} /> All accounts</Link><div className="card account-state" role="alert"><span className="account-state-icon"><AlertCircle size={23} /></span><h3>{error || 'This account could not be found.'}</h3><p>Return to the account directory or try loading it again.</p><button className="btn btn-primary" onClick={() => setRevision((previous) => previous + 1)}><RefreshCw size={15} /> Try again</button></div></div>;

    const logo = getAssetUrl(tenant.company?.logoUrl || tenant.logo);
    const isActive = tenant.status === 'ACTIVE' || tenant.status === 'TRIAL';
    const currency = tenant.wallet?.currency || 'CAD';
    const filteredUsers = tenant.users.filter((user) => `${user.fullName} ${user.email} ${user.employee?.role?.name || ''}`.toLowerCase().includes(userSearch.toLowerCase()));

    return <div className="accounts-page account-detail">
        <Link to={backTo} className="account-back"><ArrowLeft size={15} /> All accounts</Link>
        <div className="page-header account-detail-header">
            <div className="account-detail-identity"><span className="account-logo">{logo && failedLogo !== logo ? <img src={logo} alt="" onError={() => setFailedLogo(logo)} /> : <Building2 size={25} />}</span><div><div className="account-title-row"><h1 className="page-title">{tenant.name}</h1><AccountStatus status={tenant.status} /></div><p className="page-subtitle">{tenant.slug} <span aria-hidden="true">·</span> Customer since {formatDate(tenant.createdAt)}</p></div></div>
            <div className="account-header-actions"><button className="btn btn-ghost" aria-label="Refresh account" onClick={() => setRevision((previous) => previous + 1)} disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button><button className={`btn ${isActive ? 'btn-ghost' : 'btn-primary'}`} disabled={loading || saving} onClick={() => setAction(isActive ? 'suspend' : 'activate')}>{isActive ? <Ban size={15} /> : <CheckCircle2 size={15} />}{isActive ? 'Suspend account' : 'Activate account'}</button></div>
        </div>
        {notice && <div className="account-notice" role="status"><CheckCircle2 size={17} />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}>Dismiss</button></div>}
        {error && <div className="account-notice account-error" role="alert"><AlertCircle size={17} />{error}<button onClick={() => setRevision((previous) => previous + 1)}>Retry</button></div>}

        <div className="account-detail-tabs" role="tablist" aria-label="Account sections">{tabs.map((tab, index) => <button key={tab} id={`account-tab-${tab}`} role="tab" aria-selected={view === tab} aria-controls={`account-panel-${tab}`} tabIndex={view === tab ? 0 : -1} onClick={() => changeTab(tab)} onKeyDown={(event) => { const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null; if (next !== null) { event.preventDefault(); changeTab(tabs[next]); document.getElementById(`account-tab-${tabs[next]}`)?.focus(); } }}>{tab === 'billing' ? 'Billing & wallet' : tab === 'team' ? <>Team <span>{tenant.counts.users}</span></> : 'Overview'}</button>)}</div>

        <section id={`account-panel-${view}`} role="tabpanel" aria-labelledby={`account-tab-${view}`} tabIndex={0} className="account-tab-content">
            {view === 'overview' && <>
                <div className="account-summary-strip"><div><span>Current plan</span><strong className="account-plan">{(tenant.subscription?.planType || tenant.subscriptionTier || 'Free').toLowerCase()}</strong><small className="account-plan">{tenant.subscription?.billingCycle?.toLowerCase() || 'No subscription'}</small></div><div><span>Team members</span><strong>{tenant.counts.users.toLocaleString()}</strong><small>{tenant.users.filter((user) => user.emailVerified).length} email verified</small></div><div><span>Total paid</span><strong>{formatCurrency(tenant.subscription?.totalPaid || 0)}</strong><small>Subscription payments</small></div><div><span>Wallet balance</span><strong>{formatCurrency(tenant.wallet?.balance || 0, currency)}</strong><small>{currency} available</small></div></div>
                <div className="account-detail-grid">
                    <div className="account-main-column">
                        <section className="card account-section"><div className="account-section-heading"><div><h2>Company details</h2><p>Contact and workspace information.</p></div><Building2 size={18} /></div><h3 className="account-company-name">{tenant.company?.companyName || tenant.name}</h3><dl className="account-contact-list"><div><dt><Mail size={15} />Email</dt><dd>{tenant.company?.email ? <a href={`mailto:${tenant.company.email}`}>{tenant.company.email}</a> : 'Not added'}</dd></div><div><dt><Phone size={15} />Phone</dt><dd>{tenant.company?.phone ? <a href={`tel:${tenant.company.phone}`}>{tenant.company.phone}</a> : 'Not added'}</dd></div><div><dt><Globe2 size={15} />Domain</dt><dd>{tenant.domain || tenant.company?.domain || 'Not configured'}</dd></div><div><dt><MapPin size={15} />Address</dt><dd>{tenant.company?.address || 'Not added'}</dd></div><div><dt><ShieldCheck size={15} />Tax ID</dt><dd>{tenant.company?.taxId || 'Not added'}</dd></div></dl></section>
                        <section className="card account-section"><div className="account-section-heading"><div><h2>Workspace activity</h2><p>Records created in this account.</p></div></div><dl className="account-activity-grid">{(['leads', 'clients', 'projects', 'invoices', 'quotes', 'files'] as const).map((key) => <div key={key}><dt>{key}</dt><dd>{tenant.counts[key].toLocaleString()}</dd></div>)}</dl><div className="account-inline-summary"><span>AI roof estimator runs</span><strong>{tenant.usage.aiRoofEstimatorRuns.toLocaleString()}</strong><small>{tenant.usage.roofEstimateRecords} roof estimate records</small></div></section>
                    </div>
                    <aside className="account-context-column"><section className="card account-section"><div className="account-section-heading"><h2>Storage</h2></div><StorageMeter label="Files" used={tenant.usage.fileStorageUsedBytes} quota={tenant.usage.fileStorageQuotaBytes} /><StorageMeter label="Email" used={tenant.usage.emailStorageUsedBytes} quota={tenant.usage.emailStorageQuotaBytes} /></section><section className="card account-section"><div className="account-section-heading"><h2>Account setup</h2></div><div className="account-onboarding"><span className={tenant.onboardingCompleted ? 'is-complete' : ''}>{tenant.onboardingCompleted ? <Check size={16} /> : <span className="account-step-dot" />}</span><div><strong>{tenant.onboardingCompleted ? 'Onboarding complete' : 'Onboarding in progress'}</strong><p>{tenant.onboardingCompleted ? 'Initial workspace setup is complete.' : 'The account has not finished its setup.'}</p></div></div><div className="account-key-value"><span>Last updated</span><strong>{formatDate(tenant.updatedAt)}</strong></div><button className="account-section-link" onClick={() => changeTab('billing')}>Review subscription <ArrowRight size={15} /></button></section></aside>
                </div>
                {tenant.status !== 'CANCELLED' && <section className="account-lifecycle"><div><h2>Account status</h2><p>Mark this account as cancelled while retaining its records.</p></div><button className="btn btn-ghost account-danger-text" onClick={() => setAction('delete')} disabled={saving || loading}>Mark as cancelled</button></section>}
            </>}

            {view === 'team' && <section className="card account-directory"><div className="account-directory-heading"><div><h2>Team members</h2><span className="account-count">{tenant.users.length} {tenant.users.length === 1 ? 'person has' : 'people have'} access to this workspace</span></div><div className="account-search"><Search size={17} /><input type="search" aria-label="Search team members" placeholder="Search name, email, or role…" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} /></div></div>{filteredUsers.length ? <div className="account-table-scroll"><table className="account-table account-users-table"><thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Last sign-in</th></tr></thead><tbody>{filteredUsers.map((user) => <tr key={user.id}><td><div className="account-identity"><span className="account-avatar">{(user.fullName || user.email).slice(0, 2).toUpperCase()}</span><div><strong>{user.fullName || user.email}</strong><small>{user.email}</small><span className="account-verification">{user.emailVerified ? <><ShieldCheck size={12} /> Email verified</> : 'Email not verified'}</span></div></div><details className="account-user-details"><summary><ChevronRight size={12} /> Profile details</summary><dl><div><dt>Phone</dt><dd>{user.phone || 'Not added'}</dd></div><div><dt>Department</dt><dd>{user.employee?.department || 'Not assigned'}</dd></div><div><dt>Position</dt><dd>{user.employee?.position || 'Not assigned'}</dd></div><div><dt>Joined</dt><dd>{formatDate(user.createdAt)}</dd></div></dl></details></td><td>{user.employee?.role?.name || 'No role assigned'}</td><td><AccountStatus status={user.status} /></td><td className="account-date">{user.lastLoginAt ? formatDate(user.lastLoginAt, true) : 'Never signed in'}</td></tr>)}</tbody></table></div> : <div className="account-state"><Search size={23} /><h3>{userSearch ? 'No matching team members' : 'No team members yet'}</h3><p>{userSearch ? 'Try another name, email, or role.' : 'Members will appear here when they join this workspace.'}</p>{userSearch && <button className="btn btn-ghost" onClick={() => setUserSearch('')}>Clear search</button>}</div>}</section>}

            {view === 'billing' && <div className="account-billing-layout"><section className="card account-section"><div className="account-section-heading"><div><h2>Subscription</h2><p>Current plan and payment schedule.</p></div>{tenant.subscription && <AccountStatus status={tenant.subscription.status} />}</div>{tenant.subscription ? <><div className="account-billing-plan"><h3 className="account-plan">{tenant.subscription.planType.toLowerCase()}</h3><span>{formatCurrency(tenant.subscription.monthlyRate)} <small>/ month</small></span></div><dl className="account-billing-facts"><div><dt>Billing cycle</dt><dd className="account-plan">{tenant.subscription.billingCycle.toLowerCase()}</dd></div><div><dt>Started</dt><dd>{formatDate(tenant.subscription.startDate)}</dd></div><div><dt>Next payment</dt><dd>{tenant.subscription.nextBillingDate ? formatDate(tenant.subscription.nextBillingDate) : 'Not scheduled'}</dd></div><div><dt>Total paid</dt><dd>{formatCurrency(tenant.subscription.totalPaid)}</dd></div><div><dt>Failed payments</dt><dd>{tenant.subscription.failedPayments}</dd></div></dl></> : <div className="account-inline-empty"><h3>No subscription</h3><p>This account does not have a subscription record.</p></div>}</section><section className="card account-section"><div className="account-section-heading"><div><h2>Account wallet</h2><p>Prepaid balance for usage.</p></div><Wallet size={18} /></div><div className="account-wallet-balance"><span>Available balance</span><strong>{formatCurrency(tenant.wallet?.balance || 0, currency)}</strong><small>{currency}</small></div><dl className="account-billing-facts"><div><dt>Total recharged</dt><dd>{formatCurrency(tenant.wallet?.totalRecharged || 0, currency)}</dd></div><div><dt>AI spend</dt><dd>{formatCurrency(tenant.wallet?.totalAiSpend || 0, currency)}</dd></div><div><dt>Transactions</dt><dd>{tenant.wallet?.transactionCount || 0}</dd></div></dl></section><section className="card account-directory account-transactions"><div className="account-directory-heading"><div><h2>Recent transactions</h2><span className="account-count">Wallet recharges and usage charges.</span></div></div>{tenant.wallet?.recentTransactions.length ? <div className="account-table-scroll"><table className="account-table"><thead><tr><th scope="col">Transaction</th><th scope="col">Date</th><th scope="col" className="account-align-right">Amount</th><th scope="col" className="account-align-right">Balance after</th></tr></thead><tbody>{tenant.wallet.recentTransactions.map((transaction) => <tr key={transaction.id}><td><span className="account-cell-main">{transaction.description || 'Wallet transaction'}</span><small className="account-cell-secondary account-plan">{transaction.type}</small></td><td className="account-date">{formatDate(transaction.createdAt, true)}</td><td className={`account-align-right ${transaction.type === 'credit' ? 'account-credit' : ''}`}>{transaction.type === 'credit' ? '+' : '−'}{formatCurrency(Math.abs(transaction.amount), currency)}</td><td className="account-align-right">{formatCurrency(transaction.balanceAfter, currency)}</td></tr>)}</tbody></table></div> : <div className="account-state"><Wallet size={23} /><h3>No transactions yet</h3><p>Recharges and usage charges will appear here.</p></div>}</section></div>}
        </section>
        <p className="account-record-id">Account ID <code>{tenant.id}</code></p>
        <dialog ref={dialog} className="account-confirm-dialog" aria-labelledby="account-confirm-title" aria-describedby="account-confirm-description" onCancel={(event) => { event.preventDefault(); if (!saving) setAction(null); }}>
            <div className="account-confirm-content"><span className="account-state-icon">{action === 'activate' ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}</span><h2 id="account-confirm-title">{action ? actionLabels[action] : 'Update account'}?</h2><p className="account-confirm-name">{tenant.name}</p><p id="account-confirm-description">{action ? actionDescriptions[action] : ''}</p>{actionError && <p className="account-action-error" role="alert">{actionError}</p>}<div className="account-confirm-actions"><button className="btn btn-ghost" autoFocus disabled={saving} onClick={() => setAction(null)}>Keep current status</button><button className={`btn ${action === 'activate' ? 'btn-primary' : 'account-destructive-button'}`} disabled={saving} onClick={performAction}>{saving && <Loader2 size={15} className="animate-spin" />}{saving ? 'Updating…' : action ? actionLabels[action] : 'Confirm'}</button></div></div>
        </dialog>
    </div>;
}
