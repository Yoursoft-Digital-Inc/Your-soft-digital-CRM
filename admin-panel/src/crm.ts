export const ADMIN_API_URL = (import.meta.env.VITE_API_URL || 'https://api.zodo.ca/api/v1/admin').replace(/\/+$/, '');
export const CRMS = {
  roofing: {
    label: 'Roofing CRM',
    apiUrl: ADMIN_API_URL,
    assetBaseUrl: ADMIN_API_URL.replace(/\/api\/v1\/admin$/, ''),
    appUrl: 'https://roofing.zodo.ca',
  },
  sales: {
    label: 'Sales CRM',
    apiUrl: `${ADMIN_API_URL}/crm/sales`,
    assetBaseUrl: 'https://salesapi.zodo.ca',
    appUrl: 'https://sales.zodo.ca',
  },
} as const;

export type CrmId = keyof typeof CRMS;
const selectionKey = 'zodo-admin-crm';
export function isCrmId(value: string): value is CrmId { return value === 'roofing' || value === 'sales'; }

// A document has one immutable data source. Switching reloads it so requests,
// open dialogs, streams, and record IDs cannot cross into another CRM.
const savedCrm = sessionStorage.getItem(selectionKey) || 'roofing';
export const currentCrmId: CrmId = isCrmId(savedCrm) ? savedCrm : 'roofing';
export const currentCrm = CRMS[currentCrmId];

export function getAdminToken() { return localStorage.getItem('admin_token'); }
export function getAdminUser() { return localStorage.getItem('admin_user'); }
export function saveAdminSession(token: string, user: unknown) {
  localStorage.setItem('admin_token', token);
  localStorage.setItem('admin_user', JSON.stringify(user));
}
export function clearAdminSession() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_user');
}
export function signOutAllCrms() {
  clearAdminSession();
  localStorage.removeItem('sales_admin_token');
  localStorage.removeItem('sales_admin_user');
  sessionStorage.removeItem(selectionKey);
}
export function switchCrm(id: CrmId) {
  if (id === currentCrmId) return;
  sessionStorage.setItem(selectionKey, id);
  const section = window.location.pathname.split('/')[1];
  const destination = ['tenants', 'revenue', 'subscriptions', 'support-tickets', 'system'].includes(section) ? `/${section}` : '/';
  window.location.assign(destination);
}
