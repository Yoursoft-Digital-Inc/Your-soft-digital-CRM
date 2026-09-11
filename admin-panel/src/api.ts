import axios from 'axios';
import { ADMIN_API_URL, clearAdminSession, currentCrm, getAdminToken } from './crm';

const API_BASE = currentCrm.apiUrl;

const api = axios.create({
    baseURL: API_BASE,
    timeout: 15000,
});

// Attach token
api.interceptors.request.use((config) => {
    const token = getAdminToken();
    if (token && config.url !== '/auth/login') {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Handle 401
api.interceptors.response.use(
    (res) => res,
    (err) => {
        if (err.response?.status === 401 && err.config?.url !== '/auth/login' &&
            err.config?.headers?.Authorization === `Bearer ${getAdminToken()}`) {
            clearAdminSession();
            if (window.location.pathname !== '/login') window.location.href = '/login';
        }
        return Promise.reject(err);
    }
);

export default api;

// ── Auth ───────────────────────────────────────────────────────────────
export const adminLogin = (email: string, password: string) =>
    api.post('/auth/login', { email, password }, { baseURL: ADMIN_API_URL });

export const getAdminProfile = () => api.get('/auth/profile', { baseURL: ADMIN_API_URL });

// ── Dashboard ──────────────────────────────────────────────────────────
export const getDashboardMetrics = () => api.get('/dashboard-metrics');

// ── Tenants ────────────────────────────────────────────────────────────
export const getTenants = (params?: Record<string, unknown>) =>
    api.get('/tenants', { params });

export const getTenantDetail = (id: string) => api.get(`/tenants/${id}`);

export const suspendTenant = (id: string) => api.put(`/tenants/${id}/suspend`);

export const activateTenant = (id: string) => api.put(`/tenants/${id}/activate`);

export const upgradeTenant = (id: string, data: { planType: string; billingCycle: string; monthlyRate: number }) =>
    api.put(`/tenants/${id}/upgrade`, data);

export const cancelTenant = (id: string) => api.put(`/tenants/${id}/cancel`);

export const deleteTenant = (id: string) => api.delete(`/tenants/${id}`);

// ── Revenue ────────────────────────────────────────────────────────────
export const getRevenue = () => api.get('/revenue');

// ── Subscriptions ──────────────────────────────────────────────────────
export const getSubscriptions = () => api.get('/subscriptions');

// ── System Health ──────────────────────────────────────────────────────
export const getSystemHealth = () => api.get('/system-health');

// ── Audit Logs ─────────────────────────────────────────────────────────
export const getAuditLogs = (params?: Record<string, unknown>) =>
    api.get('/audit-logs', { params });

// ── Support Tickets ────────────────────────────────────────────────────
export const getSupportTickets = (params?: Record<string, unknown>) =>
    api.get('/support-tickets', { params }).then((response) => response.data?.data || { data: [], meta: {} });

export const getSupportTicketById = (id: string) =>
    api.get(`/support-tickets/${id}`).then((response) => response.data?.data || response.data);

export const updateTicketStatus = (id: string, status: string) =>
    api.patch(`/support-tickets/${id}/status`, { status }).then((response) => response.data?.data || response.data);

export const assignTicket = (id: string, assignee: string | null) =>
    api.patch(`/support-tickets/${id}/assign`, { assignee }).then((response) => response.data?.data || response.data);

export const addTicketMessage = (id: string, data: { message: string; isInternal?: boolean }) =>
    api.post(`/support-tickets/${id}/messages`, data).then((response) => response.data?.data || response.data);

export const getSupportTeam = () =>
    api.get('/support-team').then((response) => response.data?.data || []);

export const deleteTicket = (id: string) =>
    api.delete(`/support-tickets/${id}`);
