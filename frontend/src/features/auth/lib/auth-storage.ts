interface AuthUser {
  firstName?: string;
  lastName?: string;
  email?: string;
  avatar?: string | null;
  [key: string]: unknown;
}

interface AuthEmployee {
  id?: string;
  avatar?: string | null;
  role?: {
    name?: string;
    [key: string]: unknown;
  } | null;
  roleName?: string;
  [key: string]: unknown;
}

interface AuthSessionInput {
  accessToken: string;
  refreshToken?: string;
  user?: AuthUser;
  employee?: unknown;
  tenant?: unknown;
  permissions?: unknown;
}

interface StoredAccessContext {
  user?: unknown;
  employee?: unknown;
  tenant?: unknown;
  permissions?: unknown;
}

export const AUTH_STORAGE_KEYS = {
  accessToken: "accessToken",
  refreshToken: "refreshToken",
  legacyToken: "token",
  user: "user",
  employee: "employee",
  tenant: "tenant",
  permissions: "permissions",
} as const;

export const AUTH_ACCESS_UPDATED_EVENT = "zodo:auth-access-updated";
/** Fired after the server refuses an action (403), so the shell re-reads the role's permissions. */
export const ACCESS_DENIED_EVENT = "zodo:access-denied";

function dispatchAccessUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_ACCESS_UPDATED_EVENT));
  }
}

/** Writes one stored value and says whether it changed. */
function writeStoredValue(key: string, value: unknown): boolean {
  if (value === undefined) {
    return false;
  }

  const previous = localStorage.getItem(key);
  if (value === null) {
    localStorage.removeItem(key);
    return previous !== null;
  }

  const next = typeof value === "string" ? value : JSON.stringify(value);
  localStorage.setItem(key, next);
  return previous !== next;
}

export function getAccessToken(): string | null {
  return (
    localStorage.getItem(AUTH_STORAGE_KEYS.accessToken) ||
    localStorage.getItem(AUTH_STORAGE_KEYS.legacyToken)
  );
}

export function setAuthSession(session: AuthSessionInput): void {
  localStorage.setItem(AUTH_STORAGE_KEYS.accessToken, session.accessToken);
  localStorage.setItem(AUTH_STORAGE_KEYS.legacyToken, session.accessToken);

  if ("refreshToken" in session && session.refreshToken) {
    localStorage.setItem(AUTH_STORAGE_KEYS.refreshToken, session.refreshToken);
  }
  writeStoredValue(AUTH_STORAGE_KEYS.user, session.user);
  writeStoredValue(AUTH_STORAGE_KEYS.employee, session.employee);
  writeStoredValue(AUTH_STORAGE_KEYS.tenant, session.tenant);
  writeStoredValue(AUTH_STORAGE_KEYS.permissions, session.permissions);
  dispatchAccessUpdated();
}

/** Store a rotated token pair from /auth/refresh without touching the cached user/permissions. */
export function updateStoredTokens(accessToken: string, refreshToken?: string): void {
  localStorage.setItem(AUTH_STORAGE_KEYS.accessToken, accessToken);
  localStorage.setItem(AUTH_STORAGE_KEYS.legacyToken, accessToken);
  if (refreshToken) {
    localStorage.setItem(AUTH_STORAGE_KEYS.refreshToken, refreshToken);
  }
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(AUTH_STORAGE_KEYS.refreshToken);
}

/** Stores a refreshed access context. Listeners (branding, badges, notifications)
 * refetch on the update event, so it only fires when something really changed. */
export function updateStoredAccessContext(context: StoredAccessContext): void {
  const changed = [
    writeStoredValue(AUTH_STORAGE_KEYS.user, context.user),
    writeStoredValue(AUTH_STORAGE_KEYS.employee, mergeSameEmployee(context.employee)),
    writeStoredValue(AUTH_STORAGE_KEYS.tenant, context.tenant),
    writeStoredValue(AUTH_STORAGE_KEYS.permissions, context.permissions),
  ].some(Boolean);
  if (changed) dispatchAccessUpdated();
}

/**
 * /permissions/current returns only the employee's id and role. Keep the other
 * fields stored at login (number, department, position) for the same employee.
 */
function mergeSameEmployee(next: unknown): unknown {
  if (!next || typeof next !== "object") return next;
  const current = getStoredEmployee() as Record<string, unknown> | null;
  const nextId = (next as { id?: unknown }).id;
  if (current && typeof current === "object" && nextId && current.id === nextId) {
    return { ...current, ...(next as Record<string, unknown>) };
  }
  return next;
}

export function clearAuthSession(): void {
  Object.values(AUTH_STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
  [
    "enabledFeatures",
    "availableFeatures",
    "onboardingCompleted",
    "onboardingData",
    "workspaceBranding",
  ].forEach((key) => localStorage.removeItem(key));
  dispatchAccessUpdated();
}

export function getStoredEmployee(): AuthEmployee | null {
  const rawEmployee = localStorage.getItem(AUTH_STORAGE_KEYS.employee);
  if (!rawEmployee) {
    return null;
  }

  try {
    return JSON.parse(rawEmployee) as AuthEmployee;
  } catch {
    return null;
  }
}

export function getStoredEmployeeRoleName(employee?: AuthEmployee | null): string {
  const roleValue = employee?.role?.name;
  if (typeof roleValue === "string" && roleValue.trim()) {
    return roleValue.trim();
  }

  if (typeof employee?.roleName === "string" && employee.roleName.trim()) {
    return employee.roleName.trim();
  }

  return "";
}

export function isStoredEmployeeAdmin(employee?: AuthEmployee | null): boolean {
  if (!employee) {
    return false;
  }

  const roleName = getStoredEmployeeRoleName(employee);
  return /^(owner|admin|super admin|super_admin)$/i.test(roleName);
}
