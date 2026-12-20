import api from "@/lib/axios";
import { AUTH_STORAGE_KEYS } from "@/features/auth/lib/auth-storage";

// ============================================
// ROLES API
// ============================================

export interface ApiRole {
    id: string;
    name: string;
    description: string | null;
    isSystemRole: boolean;
    isDefault: boolean;
    employeesCount: number;
    createdAt: string;
    updatedAt: string;
    permissions: Array<{ id: string; code: string; name: string }>;
}

export interface ApiPermission {
    id: string;
    code: string;
    name: string;
    description: string | null;
    module: string;
    action: string;
}

export interface ApiEmployee {
    id: string;
    employeeNumber: string | null;
    department: string | null;
    position: string | null;
    isActive: boolean;
    createdAt: string;
    user?: { id: string; email: string; firstName: string; lastName: string; lastLoginAt: string | null };
    role?: { id: string; name: string } | null;
}

// --- Roles ---

export function rolesAccessContext(): string {
    return JSON.stringify(Object.values(AUTH_STORAGE_KEYS).map((key) => localStorage.getItem(key)));
}

async function fetchAllPages<T extends { id: string }>(path: string, signal?: AbortSignal): Promise<T[]> {
    const context = rolesAccessContext();
    const rows: T[] = [];
    const ids = new Set<string>();
    let total: number | undefined;
    let pageSize: number | undefined;
    const assertCurrent = () => {
        if (signal?.aborted || context !== rolesAccessContext()) throw new Error("Workspace access changed. Reload the data.");
    };
    for (let page = 1; ; page++) {
        assertCurrent();
        const res = await api.get(path, { params: { page, limit: 100 }, signal });
        assertCurrent();
        const { data, meta } = res.data || {};
        if (!Array.isArray(data) || !meta || meta.page !== page
            || !Number.isSafeInteger(meta.total) || meta.total < 0
            || !Number.isSafeInteger(meta.limit) || meta.limit < 1
            || (total !== undefined && meta.total !== total)
            || (pageSize !== undefined && meta.limit !== pageSize)) {
            throw new Error("Incomplete pagination response. Reload the data.");
        }
        total = meta.total;
        pageSize = meta.limit;
        if (data.length > meta.limit || data.length !== Math.min(meta.limit, meta.total - rows.length)) {
            throw new Error("Incomplete pagination response. Reload the data.");
        }
        for (const row of data) {
            if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id)) {
                throw new Error("Inconsistent pagination response. Reload the data.");
            }
            ids.add(row.id);
            rows.push(row);
        }
        if (rows.length === total) return rows;
    }
}

export async function fetchRoles(signal?: AbortSignal): Promise<ApiRole[]> {
    const roles = await fetchAllPages<ApiRole>("/roles", signal);
    if (roles.some((role) => !Number.isSafeInteger(role.employeesCount) || role.employeesCount < 0
        || typeof role.isSystemRole !== "boolean" || !Array.isArray(role.permissions))) {
        throw new Error("Invalid role counts response.");
    }
    return roles;
}

export async function createRole(data: { name: string; description?: string; permissionIds?: string[] }): Promise<ApiRole> {
    const res = await api.post("/roles", data);
    return res.data?.data;
}

export async function updateRole(id: string, data: { name?: string; description?: string; permissionIds?: string[] }): Promise<ApiRole> {
    const res = await api.put(`/roles/${id}`, data);
    return res.data?.data;
}

export async function deleteRole(id: string): Promise<void> {
    await api.delete(`/roles/${id}`);
}

// --- Permissions ---

export async function fetchAllPermissions(signal?: AbortSignal): Promise<ApiPermission[]> {
    const res = await api.get("/permissions", { signal });
    if (!Array.isArray(res.data?.data)) throw new Error("Invalid permissions response.");
    return res.data.data;
}

export async function fetchPermissionModules(): Promise<string[]> {
    const res = await api.get("/permissions/modules");
    return res.data?.data || [];
}

export async function assignPermissionsToRole(roleId: string, permissionIds: string[]): Promise<void> {
    await api.post(`/permissions/roles/${roleId}/assign`, { permissionIds });
}

// --- Employees (for Users tab) ---

export async function fetchEmployees(signal?: AbortSignal): Promise<ApiEmployee[]> {
    return fetchAllPages<ApiEmployee>("/employees", signal);
}

export async function updateEmployee(id: string, data: { roleId?: string; isActive?: boolean }): Promise<ApiEmployee> {
    const res = await api.put(`/employees/${id}`, data);
    return res.data?.data;
}
