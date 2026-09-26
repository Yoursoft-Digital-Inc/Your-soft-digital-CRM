import { BrowserRouter, Routes, Route, Navigate, NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { LayoutDashboard, Building2, ChartNoAxesCombined, CreditCard, Server, LogOut, ChevronLeft, ChevronRight, Menu, Headphones, Search, ArrowUpRight, Command, X, ShieldCheck, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import LoginPage from './Login';
import CrmSelector from './CrmSelector';
import { currentCrm, getAdminToken, getAdminUser, signOutAllCrms } from './crm';
import './index.css';

const Dashboard = lazy(() => import('./Dashboard'));
const TenantsPage = lazy(() => import('./Tenants'));
const TenantDetailPage = lazy(() => import('./TenantDetail'));
const RevenuePage = lazy(() => import('./Revenue'));
const SubscriptionsPage = lazy(() => import('./Subscriptions'));
const SystemHealthPage = lazy(() => import('./SystemHealth'));
const SupportTicketsPage = lazy(() => import('./SupportTickets'));
const WebsiteChatsPage = lazy(() => import('./WebsiteChats'));

class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="empty-state" role="alert"><h1>This view couldn’t be loaded</h1><p>Reload the page to try again, or use the navigation to open another workspace view.</p><button className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button></div> : this.props.children;
  }
}

const NAV = [
  { to: '/', label: 'Overview', description: 'Platform activity and account health', icon: LayoutDashboard, tone: 'blue', group: 'Workspace' },
  { to: '/tenants', label: 'Accounts', description: 'Companies, people and account access', icon: Building2, tone: 'green', group: 'Workspace' },
  { to: '/support-tickets', label: 'Support inbox', description: 'Customer requests and conversations', icon: Headphones, tone: 'orange', group: 'Workspace' },
  { to: '/website-chats', label: 'Website chats', description: 'Live conversations from public websites', icon: Headphones, tone: 'blue', group: 'Workspace' },
  { to: '/revenue', label: 'Revenue', description: 'Revenue, recurring income and plans', icon: ChartNoAxesCombined, tone: 'blue', group: 'Business' },
  { to: '/subscriptions', label: 'Subscriptions', description: 'Billing cycles, renewals and plans', icon: CreditCard, tone: 'yellow', group: 'Business' },
  { to: '/system', label: 'System health', description: 'Infrastructure and service status', icon: Server, tone: 'green', group: 'Platform' },
];

function readAdmin(): { firstName?: string; lastName?: string; email?: string } {
  try {
    const value: unknown = JSON.parse(getAdminUser() || '{}');
    if (!value || typeof value !== 'object') return {};
    const user = value as Record<string, unknown>;
    return { firstName: typeof user.firstName === 'string' ? user.firstName : undefined, lastName: typeof user.lastName === 'string' ? user.lastName : undefined, email: typeof user.email === 'string' ? user.email : undefined };
  } catch { return {}; }
}

function ProtectedRoute() {
  return getAdminToken() ? <Layout /> : <Navigate to="/login" replace />;
}

function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('zodo-admin-sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const admin = readAdmin();
  const fullName = [admin.firstName, admin.lastName].filter(Boolean).join(' ') || 'Administrator';
  const initials = fullName.split(' ').map(part => part[0]).slice(0, 2).join('');
  const currentPage = NAV.find(item => item.to !== '/' && location.pathname.startsWith(item.to)) || NAV[0];
  const results = NAV.filter(item => `${item.label} ${item.description}`.toLowerCase().includes(query.toLowerCase()));
  const openSearch = () => { setQuery(''); dialog.current?.showModal(); };
  const closeMobile = () => { setMobileOpen(false); requestAnimationFrame(() => menuButton.current?.focus()); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setQuery(''); setMobileOpen(false); dialog.current?.showModal();
      }
      if (event.key === 'Escape' && sidebar.current?.getAttribute('aria-modal') === 'true') {
        setMobileOpen(false); requestAnimationFrame(() => menuButton.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { document.title = `${currentPage.label} · ${currentCrm.label} · Zodo Admin`; }, [currentPage.label]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const onResize = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener('change', onResize);
    return () => desktop.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => sidebar.current?.querySelector<HTMLElement>('a, button')?.focus());
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = Array.from(sidebar.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), select:not(:disabled)') || []).filter(element => element.getClientRects().length > 0);
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trapFocus);
    return () => { document.body.style.overflow = previous; cancelAnimationFrame(frame); document.removeEventListener('keydown', trapFocus); };
  }, [mobileOpen]);

  const logout = () => {
    signOutAllCrms();
    navigate('/login', { replace: true });
  };
  const toggleSidebar = () => {
    const next = !collapsed; setCollapsed(next);
    localStorage.setItem('zodo-admin-sidebar', next ? 'collapsed' : 'expanded');
  };
  const changePage = (to: string) => { dialog.current?.close(); setMobileOpen(false); navigate(to); };

  return <div className={`admin-shell${collapsed ? ' sidebar-collapsed' : ''}${mobileOpen ? ' mobile-nav-open' : ''}`}>
    <a href="#main-content" className="skip-link">Skip to content</a>
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={closeMobile} />}
    <aside ref={sidebar} className="sidebar" aria-label="Main navigation" role={mobileOpen ? 'dialog' : undefined} aria-modal={mobileOpen || undefined}>
      <button className="icon-button mobile-nav-close" aria-label="Close menu" onClick={closeMobile}><X size={18} /></button>
      <Link to="/" className="brand" aria-label="Zodo Admin home" onClick={() => { if (mobileOpen) closeMobile(); }}><img className="brand-symbol" src="/zodo-mark.svg" width="36" height="36" alt="" /><span className="brand-word">zodo<span className="brand-tag">ADMIN</span></span></Link>
      <CrmSelector />
      <nav className="primary-nav">
        {['Workspace', 'Business', 'Platform'].map(group => <div className="nav-group" key={group}>
          <span className="nav-group-label">{group}</span>
          {NAV.filter(item => item.group === group).map(item => <NavLink key={item.to} data-tone={item.tone} to={item.to} end={item.to === '/'} title={collapsed ? item.label : undefined} onClick={() => { if (mobileOpen) closeMobile(); }} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><item.icon size={19} strokeWidth={1.7} /><span>{item.label}</span>{item.to === '/support-tickets' && <span className="nav-shortcut"><ArrowUpRight size={13} /></span>}</NavLink>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <a href={currentCrm.appUrl} target="_blank" rel="noreferrer" className="nav-item" title={`Open ${currentCrm.label}`}><ArrowUpRight size={19} /><span>Open CRM</span></a>
        <button className="nav-item collapse-button" onClick={toggleSidebar} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span>Collapse sidebar</span></button>
        <div className="sidebar-profile"><span className="profile-avatar">{initials}</span><div><strong>{fullName}</strong><span>Administrator</span></div><button className="icon-button" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button></div>
      </div>
    </aside>
    <div className="workspace" inert={mobileOpen}>
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button mobile-menu" ref={menuButton} aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={21} /></button><span className="breadcrumb-parent">Workspace</span><ChevronRight size={13} /><span>{currentPage.label}</span>{location.pathname.startsWith('/tenants/') && <><ChevronRight size={13} /><span>Account details</span></>}</div>
        <div className="topbar-actions"><button className="search-trigger" aria-label="Search workspace" onClick={openSearch}><Search size={16} /><span>Search workspace…</span><kbd><Command size={11} /> K</kbd></button><span className="topbar-divider" /><Link className="icon-button support-shortcut" to="/support-tickets" title="Support inbox" aria-label="Support inbox"><Headphones size={18} /></Link><span className="profile-avatar small" title={fullName}>{initials}</span></div>
      </header>
      <main id="main-content" tabIndex={-1} className="main-content"><RouteErrorBoundary key={location.pathname}><Suspense fallback={<div className="page-loading" role="status"><div className="loading-line" /><span>Loading workspace…</span></div>}><Outlet /></Suspense></RouteErrorBoundary></main>
      <footer className="workspace-footer"><span>© {new Date().getFullYear()} Zodo</span><span><ShieldCheck size={13} /> Admin workspace</span></footer>
    </div>
    <dialog ref={dialog} className="command-dialog" aria-labelledby="workspace-search-title" onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}>
      <div className="command-header"><Search size={20} /><label className="sr-only" id="workspace-search-title" htmlFor="workspace-search">Search workspace</label><input id="workspace-search" autoFocus placeholder="Where would you like to go?" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); changePage(results.length ? results[0].to : `/tenants?q=${encodeURIComponent(query)}`); } }} /><button className="icon-button" aria-label="Close search" onClick={() => dialog.current?.close()}><X size={18} /></button></div>
      <div className="command-results"><p className="eyebrow">Navigate to</p>{results.map(item => <button key={item.to} onClick={() => changePage(item.to)} className="command-result"><item.icon size={20} /><span><strong>{item.label}</strong><small>{item.description}</small></span><ChevronRight size={16} /></button>)}{query.trim() && <button className="command-result" onClick={() => changePage(`/tenants?q=${encodeURIComponent(query.trim())}`)}><Search size={20} /><span><strong>Search accounts for “{query}”</strong><small>Find a company in your account directory</small></span><ChevronRight size={16} /></button>}</div>
      <div className="command-footer"><span><kbd>↵</kbd> to open the first result</span><span><kbd>esc</kbd> to close</span></div>
    </dialog>
  </div>;
}

export default function App() {
  return <BrowserRouter><Routes><Route path="/login" element={<LoginPage />} /><Route element={<ProtectedRoute />}><Route index element={<Dashboard />} /><Route path="tenants" element={<TenantsPage />} /><Route path="tenants/:id" element={<TenantDetailPage />} /><Route path="revenue" element={<RevenuePage />} /><Route path="subscriptions" element={<SubscriptionsPage />} /><Route path="support-tickets" element={<SupportTicketsPage />} /><Route path="website-chats" element={<WebsiteChatsPage />} /><Route path="system" element={<SystemHealthPage />} /><Route path="*" element={<div className="empty-state"><h1>Page not found</h1><p>This page may have moved. Return to your workspace to continue.</p><Link to="/" className="btn btn-primary"><ChevronLeft size={16} /> Back to overview</Link></div>} /></Route></Routes></BrowserRouter>;
}
