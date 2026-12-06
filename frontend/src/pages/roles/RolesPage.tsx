import { useState, useEffect, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useToast } from "@/hooks/use-toast";
import { canPerformAction } from "@/lib/access-control";
import { AUTH_ACCESS_UPDATED_EVENT, AUTH_STORAGE_KEYS } from "@/features/auth/lib/auth-storage";
import {
    Shield, Plus, Search, CheckCircle2, XCircle, Clock,
    Copy, Trash2, Lock, Users,
    Download, Check, X, Info, Loader2, Crown, UserRound, BriefcaseBusiness, Eye,
} from "lucide-react";
import "./roles-reference.css";
import {
    rolesTabs,
    type RolesTab,
} from "./data";
import {
    fetchRoles, createRole, updateRole, deleteRole,
    fetchAllPermissions, assignPermissionsToRole,
    fetchEmployees, updateEmployee, rolesAccessContext,
    type ApiRole, type ApiPermission, type ApiEmployee,
} from "./roles-api";

// ============================================
// HELPERS
// ============================================

/** Group permissions by module */
function groupByModule(permissions: ApiPermission[]): Record<string, ApiPermission[]> {
    const map: Record<string, ApiPermission[]> = Object.create(null);
    for (const p of permissions) {
        if (!map[p.module]) map[p.module] = [];
        map[p.module].push(p);
    }
    return map;
}

/** Get module icon color based on module name */
const MODULE_COLORS: Record<string, string> = {
    leads: "#6c5ce7", clients: "#16A34A", projects: "#7C3AED", invoices: "#D97706",
    employees: "#DC2626", roles: "#6c5ce7", calendar: "#16A34A", tasks: "#7C3AED",
    emails: "#D97706", analytics: "#6c5ce7", settings: "#94A3B8", expenses: "#DC2626",
};

const ROLE_COLORS: Record<string, string> = {
    Owner: "#6C5CE7", Admin: "#6C5CE7", Manager: "#2F7CF6", Staff: "#16A34A", Viewer: "#94A3B8",
};

/** Build permission map from role's permissions array: { module: [action1, action2] } */
function buildPermMap(role: ApiRole, allPerms: ApiPermission[]): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    const rolePermCodes = new Set((role.permissions || []).map((p) => p.code));
    for (const p of allPerms) {
        if (!result[p.module]) result[p.module] = [];
        if (rolePermCodes.has(p.code)) {
            result[p.module].push(p.action);
        }
    }
    return result;
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function RolesPage() {
    const { toast } = useToast();
    const { isMobile } = useIsMobile();
    const [activeTab, setActiveTab] = useState<RolesTab>("roles");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [employeesError, setEmployeesError] = useState("");
    const activeRequest = useRef<AbortController | null>(null);

    // Data from backend
    const [roles, setRoles] = useState<ApiRole[]>([]);
    const [allPermissions, setAllPermissions] = useState<ApiPermission[]>([]);
    const [employees, setEmployees] = useState<ApiEmployee[]>([]);

    // UI state
    const [showRoleForm, setShowRoleForm] = useState(false);
    const [newRoleName, setNewRoleName] = useState("");
    const [newRoleDesc, setNewRoleDesc] = useState("");
    const [matrixRole, setMatrixRole] = useState("");
    const [savingMatrix, setSavingMatrix] = useState(false);
    const [userSearch, setUserSearch] = useState("");
    const [userRoleFilter, setUserRoleFilter] = useState("all");
    const [roleSearch, setRoleSearch] = useState("");

    // Permission state for matrix editing
    const [editedPerms, setEditedPerms] = useState<Record<string, string[]>>({});

    // ============================================
    // DATA FETCHING
    // ============================================

    const loadData = useCallback(async () => {
        activeRequest.current?.abort();
        const request = new AbortController();
        activeRequest.current = request;
        const context = rolesAccessContext();
        const isCurrent = () => !request.signal.aborted && context === rolesAccessContext();
        setLoading(true);
        setLoadError(false);
        setEmployeesError("");
        setRoles([]);
        setAllPermissions([]);
        setEmployees([]);
        try {
            const [rolesData, permsData, employeeResult] = await Promise.all([
                fetchRoles(request.signal),
                fetchAllPermissions(request.signal),
                fetchEmployees(request.signal).then(
                    (data) => ({ data, error: "" }),
                    (error) => ({ data: [], error: error?.response?.status === 403
                        ? "You do not have permission to view users."
                        : "Users could not be loaded. Refresh to try again." }),
                ),
            ]);
            if (!isCurrent()) return;
            setRoles(rolesData);
            setAllPermissions(permsData);
            setEmployees(employeeResult.data);
            setEmployeesError(employeeResult.error);
            setMatrixRole((current) => rolesData.some((role) => role.id === current) ? current : rolesData[0]?.id || "");
        } catch (err) {
            if (!isCurrent()) return;
            setLoadError(true);
            toast({ title: "Error", description: "Failed to load roles data.", variant: "destructive" });
        } finally {
            if (isCurrent()) setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        let accessContext = rolesAccessContext();
        const refresh = () => {
            const nextContext = rolesAccessContext();
            // Periodic access checks must not discard a draft when access is unchanged.
            if (nextContext === accessContext) return;
            accessContext = nextContext;
            setShowRoleForm(false);
            setEditedPerms({});
            void loadData();
        };
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || Object.values(AUTH_STORAGE_KEYS).some((key) => key === event.key)) refresh();
        };
        void loadData();
        window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, refresh);
        window.addEventListener("storage", onStorage);
        return () => {
            activeRequest.current?.abort();
            window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, refresh);
            window.removeEventListener("storage", onStorage);
        };
    }, [loadData]);

    useEffect(() => {
        const create = () => {
            if (!canPerformAction("roles", "create")) {
                toast({ title: "Permission denied", description: "You do not have permission to create roles.", variant: "destructive" });
                return;
            }
            setActiveTab("roles");
            setShowRoleForm(true);
        };
        window.addEventListener("zodo:roles-create", create);
        return () => window.removeEventListener("zodo:roles-create", create);
    }, [toast]);

    useEffect(() => {
        const exportRoles = () => handleExport();
        window.addEventListener("zodo:roles-export", exportRoles);
        return () => window.removeEventListener("zodo:roles-export", exportRoles);
    });

    // When matrixRole changes, rebuild editedPerms
    useEffect(() => {
        const role = roles.find((r) => r.id === matrixRole);
        if (role && allPermissions.length > 0) {
            setEditedPerms(buildPermMap(role, allPermissions));
        }
    }, [matrixRole, roles, allPermissions]);

    // ============================================
    // HANDLERS
    // ============================================

    const handleCreateRole = async () => {
        if (!canPerformAction("roles", "create")) {
            toast({ title: "Permission denied", description: "You do not have permission to create roles.", variant: "destructive" });
            return;
        }
        if (!newRoleName.trim()) {
            toast({ title: "Error", description: "Role name is required.", variant: "destructive" });
            return;
        }
        try {
            // Create with default view permissions
            const viewPermIds = allPermissions.filter((p) => p.action === "view").map((p) => p.id);
            await createRole({ name: newRoleName.trim(), description: newRoleDesc.trim() || undefined, permissionIds: viewPermIds });
            setNewRoleName("");
            setNewRoleDesc("");
            setShowRoleForm(false);
            toast({ title: "Role Created", description: `"${newRoleName}" has been created.` });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to create role.", variant: "destructive" });
        }
    };

    const handleDeleteRole = async (role: ApiRole) => {
        if (role.isSystemRole) {
            toast({ title: "Cannot Delete", description: "System roles cannot be deleted.", variant: "destructive" });
            return;
        }
        try {
            await deleteRole(role.id);
            toast({ title: "Role Deleted", description: `"${role.name}" has been removed.` });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to delete role.", variant: "destructive" });
        }
    };

    const handleDuplicateRole = async (role: ApiRole) => {
        try {
            const permIds = (role.permissions || []).map((p) => p.id);
            await createRole({ name: `${role.name} (Copy)`, description: role.description || undefined, permissionIds: permIds });
            toast({ title: "Role Duplicated", description: `Copy of "${role.name}" created.` });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to duplicate role.", variant: "destructive" });
        }
    };

    const handleTogglePermission = (moduleId: string, action: string) => {
        setEditedPerms((prev) => {
            const current = prev[moduleId] || [];
            const has = current.includes(action);
            return {
                ...prev,
                [moduleId]: has ? current.filter((a) => a !== action) : [...current, action],
            };
        });
    };

    const handleSaveMatrix = async () => {
        setSavingMatrix(true);
        try {
            // Convert editedPerms {module: [actions]} back to permissionIds
            const permIds: string[] = [];
            for (const [mod, actions] of Object.entries(editedPerms)) {
                for (const action of actions) {
                    const perm = allPermissions.find((p) => p.module === mod && p.action === action);
                    if (perm) permIds.push(perm.id);
                }
            }
            await updateRole(matrixRole, { permissionIds: permIds });
            toast({ title: "Permissions Saved", description: "Permission matrix updated successfully." });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to save permissions.", variant: "destructive" });
        } finally {
            setSavingMatrix(false);
        }
    };

    const handleChangeUserRole = async (employeeId: string, roleId: string) => {
        try {
            await updateEmployee(employeeId, { roleId });
            toast({ title: "Role Updated", description: "Employee role has been changed." });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to update role.", variant: "destructive" });
        }
    };

    const handleToggleUserStatus = async (employeeId: string) => {
        const emp = employees.find((e) => e.id === employeeId);
        if (!emp) return;
        try {
            await updateEmployee(employeeId, { isActive: !emp.isActive });
            const action = emp.isActive ? "suspended" : "activated";
            toast({ title: `Employee ${action.charAt(0).toUpperCase() + action.slice(1)}`, description: `${emp.user?.firstName} ${emp.user?.lastName} has been ${action}.` });
            await loadData();
        } catch (err: any) {
            toast({ title: "Error", description: err?.response?.data?.message || "Failed to update status.", variant: "destructive" });
        }
    };

    const handleExport = () => {
        toast({ title: "Export Started", description: "Exporting roles and permissions as CSV…" });
    };

    // ============================================
    // DERIVED DATA
    // ============================================

    const moduleGroups = groupByModule(allPermissions);
    const moduleNames = Object.keys(moduleGroups).sort();
    const currentMatrixRole = roles.find((r) => r.id === matrixRole);
    const filteredRoles = roles.filter((role) => {
        if (!roleSearch.trim()) return true;
        const query = roleSearch.toLowerCase();
        return role.name.toLowerCase().includes(query)
            || (role.description || "").toLowerCase().includes(query)
            || (role.permissions || []).some((permission) => permission.code.toLowerCase().includes(query));
    });
    const assignedUsers = roles.reduce((total, role) => total + (role.employeesCount || 0), 0);
    const customRoles = roles.filter((role) => !role.isSystemRole).length;
    const sortedPermissionGroups = Object.entries(moduleGroups)
        .map(([module, permissions], index) => ({
            module,
            count: permissions.length,
            color: ["#6c5ce7", "#4a90e2", "#f28c28", "#f5c542", "#58b87a"][index % 5],
        }))
        .sort((a, b) => b.count - a.count);
    const permissionGroups = sortedPermissionGroups.slice(0, 5);
    const otherCount = sortedPermissionGroups.slice(5).reduce((total, group) => total + group.count, 0);
    if (otherCount) permissionGroups.push({ module: "Other", count: otherCount, color: "hsl(var(--muted-foreground))" });
    let permissionCursor = 0;
    const permissionGradient = permissionGroups.length
        ? `conic-gradient(${permissionGroups.map((group) => {
            const start = (permissionCursor / allPermissions.length) * 100;
            permissionCursor += group.count;
            const end = (permissionCursor / allPermissions.length) * 100;
            return `${group.color} ${start}% ${end}%`;
        }).join(", ")})`
        : "#e7e5f4";

    const filteredEmployees = employees.filter((e) => {
        if (userRoleFilter !== "all" && e.role?.name !== userRoleFilter) return false;
        if (userSearch) {
            const q = userSearch.toLowerCase();
            const name = `${e.user?.firstName || ""} ${e.user?.lastName || ""}`.toLowerCase();
            const email = (e.user?.email || "").toLowerCase();
            if (!name.includes(q) && !email.includes(q)) return false;
        }
        return true;
    });

    // ============================================
    // RENDER
    // ============================================

    if (loading) {
        return (
            <div className="flex min-h-screen bg-background items-center justify-center">
                <div className="flex items-center gap-3 text-muted-foreground">
                    <Loader2 size={24} className="animate-spin" />
                    <span className="text-sm font-medium">Loading roles…</span>
                </div>
            </div>
        );
    }

    if (loadError) {
        return <div className="p-6" role="alert">
            <p>Roles and permission totals could not be loaded.</p>
            <button type="button" className="crm-toolbar-button mt-3" onClick={() => void loadData()}>
                <Loader2 size={14} /> Retry
            </button>
        </div>;
    }

    return (
        <div className="roles-reference-page flex min-h-screen bg-background" data-workspace-create-event="zodo:roles-create">
            <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
                {/* Header */}
                <header className="roles-reference-mobile-header crm-module-header bg-card border-b border-[rgba(15,23,42,0.06)] px-6 py-4 flex-shrink-0">
                    <div className="crm-toolbar-row">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                                <Shield size={20} className="text-primary" />
                            </div>
                            <div className="crm-toolbar-meta">
                                <h1 className="crm-toolbar-title">Roles & Permissions</h1>
                                <p className="crm-toolbar-copy">Manage access control and team permissions</p>
                            </div>
                        </div>
                        <div className="crm-toolbar-actions">
                            <button onClick={handleExport} className="crm-toolbar-button crm-toolbar-button-secondary">
                                <Download size={14} /> Export
                            </button>
                            <button onClick={() => window.dispatchEvent(new Event("zodo:roles-create"))} className="crm-toolbar-button crm-toolbar-button-primary md:hidden">
                                <Plus size={14} /> New Role
                            </button>
                        </div>
                    </div>

                </header>

                {/* Content */}
                <main className="roles-reference-content flex-1 p-6 overflow-auto">
                    <div className="roles-reference-tabs">
                        {rolesTabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={cn("roles-reference-tab", activeTab === tab.id && "active")}
                            >
                                <tab.icon size={16} />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="roles-reference-layout page-enter">
                      <div className="roles-reference-main space-y-6">
                        <div className="roles-reference-stats">
                            {[
                                { label: "Total Roles", value: roles.length, detail: "Roles created", icon: Shield, tone: "purple" },
                                { label: "Total Permissions", value: allPermissions.length, detail: "System permissions", icon: Lock, tone: "green" },
                                { label: "Users Assigned", value: assignedUsers, detail: "Staff with roles", icon: Users, tone: "blue" },
                                { label: "Custom Roles", value: customRoles, detail: "Custom created", icon: CheckCircle2, tone: "gold" },
                            ].map((stat) => {
                                const StatIcon = stat.icon;
                                return (
                                    <article key={stat.label} className={`roles-reference-stat ${stat.tone}`}>
                                        <div>
                                            <span>{stat.label}</span>
                                            <strong>{stat.value}</strong>
                                            <small>{stat.detail}</small>
                                        </div>
                                        <span className="roles-reference-stat-art"><StatIcon size={24} /></span>
                                    </article>
                                );
                            })}
                        </div>

                        {/* ====================== ROLES ====================== */}
                        {activeTab === "roles" && (
                            <>
                                {/* Create Role Form */}
                                {showRoleForm && (
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <h3 className="font-semibold text-foreground mb-4">Create New Role</h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-medium text-ink-2 mb-1 block">Role Name *</label>
                                                <input className="w-full h-9 px-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20" placeholder="e.g. Account Executive" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="text-xs font-medium text-ink-2 mb-1 block">Description</label>
                                                <input className="w-full h-9 px-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20" placeholder="Brief role description" value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} />
                                            </div>
                                        </div>
                                        <div className="flex gap-2 mt-4">
                                            <button onClick={handleCreateRole} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">
                                                <Plus size={14} /> Create Role
                                            </button>
                                            <button onClick={() => setShowRoleForm(false)} className="px-4 py-2 border border-[rgba(15,23,42,0.12)] text-ink-2 rounded-lg text-sm font-medium hover:bg-soft">
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <div className="roles-reference-toolbar">
                                    <div>
                                        <Search size={15} />
                                        <input
                                            type="search"
                                            value={roleSearch}
                                            onChange={(event) => setRoleSearch(event.target.value)}
                                            placeholder="Search roles..."
                                            aria-label="Search roles"
                                        />
                                    </div>
                                    <button type="button">All Status</button>
                                    <button type="button" onClick={() => window.dispatchEvent(new Event("zodo:roles-create"))} aria-label="Add role"><Plus size={16} /></button>
                                    <button type="button" onClick={() => void loadData()} aria-label="Refresh roles"><Loader2 size={16} className={loading ? "animate-spin" : ""} /></button>
                                    <span>Sort by: Recently Created</span>
                                </div>

                                {/* Role Cards */}
                                <div className="roles-reference-cards grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {filteredRoles.map((role) => {
                                        const permCount = (role.permissions || []).length;
                                        const maxPerms = allPermissions.length;
                                        const color = ROLE_COLORS[role.name] || "#6c5ce7";
                                        const RoleIcon = role.name === "Owner" || role.name === "Admin" ? Crown : role.name === "Manager" ? BriefcaseBusiness : role.name === "Viewer" ? Eye : UserRound;
                                        const usersCount = role.employeesCount || 0;
                                        return (
                                            <div key={role.id} className="roles-reference-role-card bg-card rounded-lg card-shadow p-5 hover:shadow-md transition-shadow">
                                                <div className="roles-module-card-head mb-3">
                                                    <span className="roles-module-card-icon" style={{ color, backgroundColor: `${color}1c` }}><RoleIcon size={23} strokeWidth={2.3} /></span>
                                                    <div className="roles-module-card-identity">
                                                        <div className="flex items-center gap-2"><h4 className="font-semibold text-sm text-foreground">{role.name}</h4>{role.isSystemRole && <span className="roles-module-system">System</span>}</div>
                                                        <p className="roles-module-card-description">{role.description || "No description"}</p>
                                                    </div>
                                                </div>

                                                {/* Permission count bar */}
                                                <div className="roles-module-card-access mb-3">
                                                    <div className="flex justify-between text-[10px] mb-1">
                                                        <span className="text-muted-foreground">Access Level</span>
                                                        <span className="text-foreground font-medium">{maxPerms > 0 ? Math.round(permCount / maxPerms * 100) : 0}%</span>
                                                    </div>
                                                    <div className="w-full h-1.5 bg-soft rounded-full overflow-hidden">
                                                        <div className="h-full rounded-full" style={{ width: `${maxPerms > 0 ? (permCount / maxPerms) * 100 : 0}%`, backgroundColor: color }} />
                                                    </div>
                                                </div>

                                                <div className="roles-module-card-meta mb-3">
                                                    <span><Users size={12} /> {usersCount} user{usersCount !== 1 ? "s" : ""} assigned</span>
                                                    <span><Lock size={12} /> {permCount} permissions</span>
                                                    <span>Created {new Date(role.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                                                </div>

                                                <div className="flex items-center gap-1.5 pt-3 border-t border-[rgba(15,23,42,0.06)]">
                                                    <button onClick={() => { setMatrixRole(role.id); setActiveTab("permissions"); }} className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-primary bg-primary/10 rounded-lg hover:bg-primary/20">
                                                        <Lock size={11} /> Permissions
                                                    </button>
                                                    <button onClick={() => handleDuplicateRole(role)} className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-ink-2 border border-[rgba(15,23,42,0.12)] rounded-lg hover:bg-soft">
                                                        <Copy size={11} /> Duplicate
                                                    </button>
                                                    {!role.isSystemRole && (
                                                        <button onClick={() => handleDeleteRole(role)} className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-destructive-ink border border-destructive/20 rounded-lg hover:bg-destructive/5 ml-auto">
                                                            <Trash2 size={11} /> Delete
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {/* ====================== PERMISSION MATRIX ====================== */}
                        {activeTab === "permissions" && (
                            <>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="font-semibold text-foreground">Permission Matrix</h3>
                                        <p className="text-xs text-muted-foreground mt-0.5">Configure granular CRUD permissions for each module</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <select className="h-9 px-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-sm text-ink-2 focus:outline-none" value={matrixRole} onChange={(e) => setMatrixRole(e.target.value)}>
                                            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                        </select>
                                        <button onClick={handleSaveMatrix} disabled={savingMatrix} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                                            {savingMatrix ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save Changes
                                        </button>
                                    </div>
                                </div>

                                {currentMatrixRole && (
                                    <div className="bg-card rounded-lg card-shadow overflow-hidden">
                                        {isMobile ? (
                                            <div className="space-y-3 p-4">
                                                {moduleNames.map((mod) => {
                                                    const perms = editedPerms[mod] || [];
                                                    const actions = ["view", "create", "update", "delete"];
                                                    return (
                                                        <div key={mod} className="rounded-2xl border border-[rgba(15,23,42,0.06)] p-4">
                                                            <div className="mb-3 flex items-center gap-2">
                                                                <div className="h-2 w-2 rounded-full" style={{ backgroundColor: MODULE_COLORS[mod] || "#94A3B8" }} />
                                                                <span className="font-medium capitalize text-foreground">{mod.replace(/-/g, " ")}</span>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                {actions.map((action) => (
                                                                    <button
                                                                        key={action}
                                                                        onClick={() => handleTogglePermission(mod, action)}
                                                                        className={cn(
                                                                            "flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium capitalize",
                                                                            perms.includes(action)
                                                                                ? "border-primary/20 bg-primary text-white"
                                                                                : "border-[rgba(15,23,42,0.08)] bg-soft text-ink-2"
                                                                        )}
                                                                    >
                                                                        <span>{action === "update" ? "edit" : action}</span>
                                                                        {perms.includes(action) ? <Check size={13} /> : <X size={13} />}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                        </div>
                                        ) : (
                                            <div className="responsive-table overflow-x-auto">
                                                <table className="w-full text-xs">
                                                    <thead>
                                                        <tr className="bg-soft border-b border-[rgba(15,23,42,0.08)]">
                                                            <th className="text-left py-3 px-4 text-ink-2 font-semibold w-48">Module</th>
                                                            <th className="text-center py-3 px-4 text-ink-2 font-semibold">View</th>
                                                            <th className="text-center py-3 px-4 text-ink-2 font-semibold">Create</th>
                                                            <th className="text-center py-3 px-4 text-ink-2 font-semibold">Edit / Update</th>
                                                            <th className="text-center py-3 px-4 text-ink-2 font-semibold">Delete</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {moduleNames.map((mod) => {
                                                            const perms = editedPerms[mod] || [];
                                                            const actions = ["view", "create", "update", "delete"];
                                                            return (
                                                                <tr key={mod} className="border-b border-[rgba(15,23,42,0.04)] hover:bg-soft">
                                                                    <td className="py-3 px-4">
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: MODULE_COLORS[mod] || "#94A3B8" }} />
                                                                            <span className="font-medium text-foreground capitalize">{mod.replace(/-/g, " ")}</span>
                                                                        </div>
                                                                    </td>
                                                                    {actions.map((action) => (
                                                                        <td key={action} className="py-3 px-4 text-center">
                                                                            <button
                                                                                onClick={() => handleTogglePermission(mod, action)}
                                                                                className={cn(
                                                                                    "w-7 h-7 rounded-lg flex items-center justify-center transition-all",
                                                                                    perms.includes(action)
                                                                                        ? "bg-primary text-white"
                                                                                        : "bg-soft text-faint hover:bg-soft-2"
                                                                                )}
                                                                            >
                                                                                {perms.includes(action) ? <Check size={14} /> : <X size={14} />}
                                                                            </button>
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                        <div className="px-4 py-3 bg-soft border-t border-[rgba(15,23,42,0.06)] flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                                            <span className="text-muted-foreground">
                                                <strong className="text-foreground">{Object.values(editedPerms).reduce((s, a) => s + a.length, 0)}</strong> permissions active across <strong className="text-foreground">{moduleNames.length}</strong> modules
                                            </span>
                                            {currentMatrixRole.isSystemRole && (
                                                <span className="flex items-center gap-1 text-warning-ink">
                                                    <Info size={12} /> System role — changes apply globally
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Permission Legend */}
                                <div className="bg-card rounded-lg card-shadow p-5">
                                    <h4 className="font-semibold text-sm text-foreground mb-3">Permission Levels</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                        {[
                                            { perm: "View", desc: "Read-only access to view records & data in the module", color: "hsl(var(--primary))" },
                                            { perm: "Create", desc: "Ability to create new records, entries, or configurations", color: "hsl(var(--success-ink))" },
                                            { perm: "Edit / Update", desc: "Ability to modify existing records and update fields", color: "hsl(var(--warning-ink))" },
                                            { perm: "Delete", desc: "Ability to permanently remove records (most restrictive)", color: "hsl(var(--destructive-ink))" },
                                        ].map((item) => (
                                            <div key={item.perm} className="p-3 rounded-lg border border-[rgba(15,23,42,0.06)]">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                                                    <span className="text-xs font-semibold text-foreground">{item.perm}</span>
                                                </div>
                                                <p className="text-[10px] text-muted-foreground">{item.desc}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ====================== USER ASSIGNMENTS ====================== */}
                        {activeTab === "users" && employeesError && (
                            <div role="alert">
                                <p>{employeesError}</p>
                                <button type="button" className="crm-toolbar-button mt-3" onClick={() => void loadData()}><Loader2 size={14} /> Refresh users</button>
                            </div>
                        )}
                        {activeTab === "users" && !employeesError && (
                            <>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="font-semibold text-foreground">User Assignments</h3>
                                        <p className="text-xs text-muted-foreground mt-0.5">Manage role assignments and user access</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-ink-2">{filteredEmployees.length} of {employees.length} users</span>
                                        <div className="relative">
                                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                            <input className="h-9 pl-9 pr-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 w-52" placeholder="Search users…" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
                                        </div>
                                        <select className="h-9 px-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-xs text-ink-2 focus:outline-none" value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                                            <option value="all">All Roles</option>
                                            {roles.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="bg-card rounded-lg card-shadow overflow-hidden">
                                    {isMobile ? (
                                        <div className="space-y-3 p-4">
                                            {filteredEmployees.map((emp) => {
                                                const initials = `${(emp.user?.firstName || "?")[0]}${(emp.user?.lastName || "?")[0]}`.toUpperCase();
                                                const status = emp.isActive ? "active" : "suspended";
                                                return (
                                                    <div key={emp.id} className="rounded-2xl border border-[rgba(15,23,42,0.06)] p-4">
                                                        <div className="flex items-start justify-between gap-3">
                                                            <div className="flex items-center gap-3">
                                                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">{initials}</div>
                                                                <div>
                                                                    <p className="font-medium text-foreground">{emp.user?.firstName} {emp.user?.lastName}</p>
                                                                    <p className="text-xs text-muted-foreground">{emp.user?.email}</p>
                                                                </div>
                                                            </div>
                                                            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold",
                                                                status === "active" ? "bg-success/10 text-success-ink" : "bg-destructive/10 text-destructive-ink"
                                                            )}>
                                                                {status === "active" ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                                                                {status.charAt(0).toUpperCase() + status.slice(1)}
                                                            </span>
                                                        </div>
                                                        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                                                            <div className="rounded-xl bg-soft p-3">
                                                                <p className="text-muted-foreground">Department</p>
                                                                <p className="mt-1 font-medium text-foreground">{emp.department || emp.position || "—"}</p>
                                                            </div>
                                                            <div className="rounded-xl bg-soft p-3">
                                                                <p className="text-muted-foreground">Last Login</p>
                                                                <p className="mt-1 font-medium text-foreground">{emp.user?.lastLoginAt ? new Date(emp.user.lastLoginAt).toLocaleDateString() : "Never"}</p>
                                                            </div>
                                                        </div>
                                                        <div className="mt-3 space-y-2">
                                                            <select
                                                                className="h-10 w-full rounded-xl border border-[rgba(15,23,42,0.12)] bg-soft px-3 text-sm text-ink-2 focus:outline-none"
                                                                value={emp.role?.id || ""}
                                                                onChange={(e) => handleChangeUserRole(emp.id, e.target.value)}
                                                            >
                                                                {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                                            </select>
                                                            <button onClick={() => handleToggleUserStatus(emp.id)} className={cn("w-full rounded-xl px-3 py-2 text-sm font-medium",
                                                                emp.isActive ? "text-destructive-ink border border-destructive/20 hover:bg-destructive/5" : "text-success-ink border border-[#16A34A]/20 hover:bg-success/5"
                                                            )}>
                                                                {emp.isActive ? "Suspend" : "Activate"}
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                    <div className="responsive-table overflow-x-auto">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="bg-soft border-b border-[rgba(15,23,42,0.08)]">
                                                    <th className="text-left py-3 px-4 text-muted-foreground font-medium">User</th>
                                                    <th className="text-left py-3 px-4 text-muted-foreground font-medium">Department</th>
                                                    <th className="text-center py-3 px-4 text-muted-foreground font-medium">Role</th>
                                                    <th className="text-center py-3 px-4 text-muted-foreground font-medium">Status</th>
                                                    <th className="text-left py-3 px-4 text-muted-foreground font-medium">Last Login</th>
                                                    <th className="text-center py-3 px-4 text-muted-foreground font-medium">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredEmployees.map((emp) => {
                                                    const initials = `${(emp.user?.firstName || "?")[0]}${(emp.user?.lastName || "?")[0]}`.toUpperCase();
                                                    const status = emp.isActive ? "active" : "suspended";
                                                    return (
                                                        <tr key={emp.id} className="border-b border-[rgba(15,23,42,0.04)] hover:bg-soft">
                                                            <td className="py-3 px-4">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">{initials}</div>
                                                                    <div>
                                                                        <p className="font-medium text-foreground">{emp.user?.firstName} {emp.user?.lastName}</p>
                                                                        <p className="text-[10px] text-muted-foreground">{emp.user?.email}</p>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-4 text-ink-2">{emp.department || emp.position || "—"}</td>
                                                            <td className="py-3 px-4 text-center">
                                                                <select
                                                                    className="h-7 px-2 rounded border border-[rgba(15,23,42,0.12)] bg-soft text-[10px] text-ink-2 focus:outline-none"
                                                                    value={emp.role?.id || ""}
                                                                    onChange={(e) => handleChangeUserRole(emp.id, e.target.value)}
                                                                >
                                                                    {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                                                </select>
                                                            </td>
                                                            <td className="py-3 px-4 text-center">
                                                                <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold",
                                                                    status === "active" ? "bg-success/10 text-success-ink" : "bg-destructive/10 text-destructive-ink"
                                                                )}>
                                                                    {status === "active" ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                                                                    {status.charAt(0).toUpperCase() + status.slice(1)}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 px-4 text-muted-foreground">
                                                                {emp.user?.lastLoginAt ? new Date(emp.user.lastLoginAt).toLocaleDateString() : "Never"}
                                                            </td>
                                                            <td className="py-3 px-4 text-center">
                                                                <button onClick={() => handleToggleUserStatus(emp.id)} className={cn("px-2.5 py-1 rounded-lg text-[10px] font-medium",
                                                                    emp.isActive ? "text-destructive-ink border border-destructive/20 hover:bg-destructive/5" : "text-success-ink border border-[#16A34A]/20 hover:bg-success/5"
                                                                )}>
                                                                    {emp.isActive ? "Suspend" : "Activate"}
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                    )}
                                    {filteredEmployees.length === 0 && (
                                        <p className="text-center text-sm text-muted-foreground py-8">No users match your search criteria.</p>
                                    )}
                                </div>
                            </>
                        )}

                        {/* ====================== AUDIT LOG ====================== */}
                        {activeTab === "audit" && (
                            <>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="font-semibold text-foreground">Permission Audit Log</h3>
                                        <p className="text-xs text-muted-foreground mt-0.5">Track all role and permission changes</p>
                                    </div>
                                    <button onClick={handleExport} className="flex items-center gap-2 h-9 px-4 border border-[rgba(15,23,42,0.12)] bg-card text-ink-2 rounded-lg text-sm font-medium hover:bg-soft">
                                        <Download size={14} /> Export Log
                                    </button>
                                </div>

                                <div className="bg-card rounded-lg card-shadow p-8 text-center">
                                    <Info size={32} className="mx-auto text-muted-foreground mb-3" />
                                    <h4 className="text-sm font-semibold text-foreground mb-1">Audit Log</h4>
                                    <p className="text-xs text-muted-foreground">Permission change history is tracked via the Activity Log system. Check the activity logs for role and permission change history.</p>
                                </div>
                            </>
                        )}

                      </div>

                      <aside className="roles-reference-rail">
                        <section className="roles-reference-rail-card">
                            <h3>Permissions Overview</h3>
                            <div className="roles-reference-donut" style={{ background: permissionGradient }}>
                                <span><strong>{allPermissions.length}</strong><small>Total</small></span>
                            </div>
                            <div className="roles-reference-legend">
                                {permissionGroups.map((group) => (
                                    <div key={group.module}>
                                        <i style={{ backgroundColor: group.color }} />
                                        <span>{group.module.replace(/-/g, " ")}</span>
                                        <strong>{group.count} ({allPermissions.length ? ((group.count / allPermissions.length) * 100).toFixed(1) : "0.0"}%)</strong>
                                    </div>
                                ))}
                            </div>
                            <button type="button" onClick={() => setActiveTab("permissions")}>View Permission Matrix</button>
                        </section>

                        <section className="roles-reference-rail-card roles-reference-quick-actions">
                            <h3>Quick Actions</h3>
                            <button type="button" onClick={() => window.dispatchEvent(new Event("zodo:roles-create"))}><Plus size={15} /> New Role</button>
                            <button type="button" onClick={() => setActiveTab("permissions")}><Lock size={15} /> Edit Permissions</button>
                            <button type="button" onClick={() => setActiveTab("users")}><Users size={15} /> Assign Users</button>
                            <button type="button" onClick={handleExport}><Download size={15} /> Export Roles</button>
                        </section>

                        <section className="roles-reference-status-card">
                            <span><CheckCircle2 size={20} /></span>
                            <div><h3>Data Status</h3><p>{employeesError ? "User list unavailable. Role totals loaded." : "Roles, permissions and users loaded."}</p></div>
                        </section>
                      </aside>
                    </div>
                </main>
            </div>
        </div>
    );
}
