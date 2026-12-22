import { useState, useEffect, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useToast } from "@/hooks/use-toast";
import { canPerformAction } from "@/lib/access-control";
import { AUTH_ACCESS_UPDATED_EVENT, AUTH_STORAGE_KEYS } from "@/features/auth/lib/auth-storage";
import type { CSSProperties } from "react";
import { Avatar, Card, Chip, Progress, SearchInput, Segmented, Select as TplSelect, Toggle } from "@/components/planora/tpl/ui";
import { hueFrom } from "@/components/planora/utils";
import { Icon, TplAlert, TplEmpty, TplLoading, TplPage } from "@/pages/workspace-tpl/parts";
import { TeamCardHead, TeamHead } from "../employees/team-kit";
import "../employees/team-planora.css";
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
            <TplPage rootClass="tm-page tm-roles" className="roles-reference-page">
                <Card d={0}>
                    <TplLoading label="Loading roles…" />
                </Card>
            </TplPage>
        );
    }

    if (loadError) {
        return (
            <TplPage rootClass="tm-page tm-roles" className="roles-reference-page">
                <TplAlert
                    action={(
                        <button type="button" className="btn outline sm" onClick={() => void loadData()}>
                            Retry
                        </button>
                    )}
                >
                    Roles and permission totals could not be loaded.
                </TplAlert>
            </TplPage>
        );
    }

    const roleTabIcons: Record<RolesTab, string> = { roles: "shield", permissions: "lock", users: "users", audit: "clock" };
    const kpis = [
        { label: "Total Roles", value: roles.length, detail: "Roles created", icon: "shield", tone: "var(--accent)" },
        { label: "Total Permissions", value: allPermissions.length, detail: "System permissions", icon: "lock", tone: "var(--green)" },
        { label: "Users Assigned", value: assignedUsers, detail: "Staff with roles", icon: "users", tone: "var(--blue)" },
        { label: "Custom Roles", value: customRoles, detail: "Custom created", icon: "checkCircle", tone: "var(--amber)" },
    ];
    const activePermissionCount = Object.values(editedPerms).reduce((sum, actions) => sum + actions.length, 0);
    const matrixActions = ["view", "create", "update", "delete"] as const;
    // Show only the actions the server will allow for this user.
    const canCreateRoles = canPerformAction("roles", "create");
    const canDeleteRoles = canPerformAction("roles", "delete");
    const canEditPermissions = canPerformAction("roles", "update") && canPerformAction("roles", "assign-permissions");
    // Module-specific actions (convert, import, export, send invoice, mark paid, ...) beyond the four columns.
    const extraPermsFor = (mod: string) =>
        allPermissions.filter((p) => p.module === mod && !(matrixActions as readonly string[]).includes(p.action));
    const actionCountFor = (mod: string) => allPermissions.filter((p) => p.module === mod).length;
    const renderExtraToggles = (mod: string, perms: string[]) => {
        const extras = extraPermsFor(mod);
        if (extras.length === 0) return <span className="wtp-muted">—</span>;
        return (
            <span className="tm-perm-toggles" style={{ flexWrap: "wrap", justifyContent: "flex-start" }}>
                {extras.map((perm) => (
                    <span key={perm.id} className="tm-perm-toggle" title={perm.description || perm.name}>
                        <span>{perm.name}</span>
                        <Toggle size="sm" on={perms.includes(perm.action)} label={perm.name} onChange={() => handleTogglePermission(mod, perm.action)} />
                    </span>
                ))}
            </span>
        );
    };
    const actionLabel = (action: string) => (action === "update" ? "Edit / Update" : action.charAt(0).toUpperCase() + action.slice(1));

    return (
        <TplPage rootClass="tm-page tm-roles" className="roles-reference-page">
            <div className="tm-pull" data-workspace-create-event="zodo:roles-create">
                <TeamHead title="Roles & Permissions" eyebrow="Team" sub="Define what office staff, crew leads and installers can see and change.">
                    <button type="button" onClick={handleExport} className="btn outline">
                        <Icon name="download" size={16} /> Export
                    </button>
                </TeamHead>

                <div className="ct-kpis wtp-kpis tm-role-kpis">
                    {kpis.map((stat, index) => (
                        <article
                            key={stat.label}
                            className="card ct-kpi tm-role-kpi"
                            style={{ "--kc": stat.tone, "--d": `calc(${120 + index * 70}ms * var(--stagger, 1))` } as CSSProperties}
                        >
                            <div>
                                <span className="tm-kpi-label">{stat.label}</span>
                                <strong>{stat.value}</strong>
                                <small>{stat.detail}</small>
                            </div>
                            <i className="ct-kpi-ic" aria-hidden="true"><Icon name={stat.icon} size={19} stroke={2} /></i>
                        </article>
                    ))}
                </div>

                <div className="toolbar tm-toolbar tm-tabs-bar">
                    <Segmented
                        label="Roles sections"
                        value={activeTab}
                        onChange={(value: string) => setActiveTab(value as RolesTab)}
                        items={rolesTabs.map((tab) => ({ value: tab.id, label: tab.label, icon: roleTabIcons[tab.id] }))}
                    />
                </div>

                <div className="tm-split">
                    <div className="tm-stack">
                        {/* ====================== ROLES ====================== */}
                        {activeTab === "roles" && (
                            <>
                                {showRoleForm && (
                                    <Card className="tm-side-card tm-role-form" d={0}>
                                        <TeamCardHead title="Create New Role" sub="New roles start with view access to every module." />
                                        <div className="wtp-form">
                                            <label className="tm-field">
                                                <span>Role Name *</span>
                                                <input className="input" placeholder="e.g. Account Executive" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} />
                                            </label>
                                            <label className="tm-field">
                                                <span>Description</span>
                                                <input className="input" placeholder="Brief role description" value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} />
                                            </label>
                                        </div>
                                        <div className="wtp-row tm-form-actions">
                                            <button type="button" onClick={handleCreateRole} className="btn accent">
                                                <Icon name="plus" size={15} /> Create Role
                                            </button>
                                            <button type="button" onClick={() => setShowRoleForm(false)} className="btn outline">
                                                Cancel
                                            </button>
                                        </div>
                                    </Card>
                                )}

                                <Card className="tm-toolbar-card" d={160}>
                                    <div className="toolbar tm-toolbar">
                                        <label className="search-input">
                                            <Icon name="search" size={17} />
                                            <input
                                                type="search"
                                                value={roleSearch}
                                                onChange={(event) => setRoleSearch(event.target.value)}
                                                placeholder="Search roles..."
                                                aria-label="Search roles"
                                            />
                                        </label>
                                        <span className="grow" />
                                        <span className="wtp-muted">{filteredRoles.length} of {roles.length} roles</span>
                                        {canCreateRoles && (
                                            <button type="button" className="icon-btn" onClick={() => window.dispatchEvent(new Event("zodo:roles-create"))} aria-label="Add role" data-tip="Add role">
                                                <Icon name="plus" size={17} />
                                            </button>
                                        )}
                                        <button type="button" className="icon-btn" onClick={() => void loadData()} aria-label="Refresh roles" data-tip="Refresh">
                                            <Icon name="refresh" size={17} className={loading ? "wtp-spin" : undefined} />
                                        </button>
                                    </div>
                                </Card>

                                <div className="co-grid tm-role-grid">
                                    {filteredRoles.map((role, index) => {
                                        const permCount = (role.permissions || []).length;
                                        const maxPerms = allPermissions.length;
                                        const share = maxPerms > 0 ? permCount / maxPerms : 0;
                                        const color = ROLE_COLORS[role.name] || "var(--accent)";
                                        const roleIcon = role.name === "Owner" || role.name === "Admin" ? "crown" : role.name === "Manager" ? "briefcase" : role.name === "Viewer" ? "eye" : "user";
                                        const usersCount = role.employeesCount || 0;
                                        return (
                                            <Card key={role.id} className="co-card tm-role-card" d={200 + Math.min(index, 8) * 50} style={{ "--lc": color } as CSSProperties}>
                                                <span className="co-band" aria-hidden="true" />
                                                <div className="co-top tm-role-top rv" style={{ "--i": 0 } as CSSProperties}>
                                                    <span className="logo tm-role-logo" style={{ width: 46, height: 46, "--lc": color } as CSSProperties}><Icon name={roleIcon} size={21} /></span>
                                                    <div className="co-name">
                                                        <h4>{role.name}</h4>
                                                        <small>{role.description || "No description"}</small>
                                                    </div>
                                                    {role.isSystemRole && <Chip tone="accent">System</Chip>}
                                                </div>
                                                <div className="tm-access rv" style={{ "--i": 1 } as CSSProperties}>
                                                    <span>Access Level</span>
                                                    <b>{Math.round(share * 100)}%</b>
                                                    <Progress value={share * 100} color={color} thin />
                                                </div>
                                                <dl className="co-stats co-stats-2 tm-role-stats rv" style={{ "--i": 2 } as CSSProperties}>
                                                    <div><dt>Users</dt><dd>{usersCount} user{usersCount !== 1 ? "s" : ""}</dd></div>
                                                    <div><dt>Permissions</dt><dd>{permCount}</dd></div>
                                                    <div className="tm-role-created"><dt>Created</dt><dd>{new Date(role.createdAt).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" })}</dd></div>
                                                </dl>
                                                <div className="co-foot rv wtp-row" style={{ "--i": 3 } as CSSProperties}>
                                                    <button type="button" onClick={() => { setMatrixRole(role.id); setActiveTab("permissions"); }} className="btn soft sm">
                                                        <Icon name="lock" size={14} /> Permissions
                                                    </button>
                                                    {canCreateRoles && canEditPermissions && (
                                                        <button type="button" onClick={() => handleDuplicateRole(role)} className="btn outline sm">
                                                            <Icon name="copy" size={14} /> Duplicate
                                                        </button>
                                                    )}
                                                    <span className="grow" />
                                                    {!role.isSystemRole && canDeleteRoles && (
                                                        <button type="button" onClick={() => handleDeleteRole(role)} className="btn ghost sm tm-danger-text">
                                                            <Icon name="trash" size={14} /> Delete
                                                        </button>
                                                    )}
                                                </div>
                                            </Card>
                                        );
                                    })}
                                </div>
                                {filteredRoles.length === 0 && (
                                    <Card d={220}>
                                        <TplEmpty icon="shield" title="No roles found" body={roleSearch ? "Try another search." : "Create a role for your office staff or crews."} />
                                    </Card>
                                )}
                            </>
                        )}

                        {/* ====================== PERMISSION MATRIX ====================== */}
                        {activeTab === "permissions" && (
                            <>
                                <Card className="tm-perm-card" d={120}>
                                    <TeamCardHead title="Permission Matrix" sub="Configure granular CRUD permissions for each module">
                                        <select
                                            className="tm-native-select"
                                            aria-label="Selected role"
                                            value={matrixRole}
                                            onChange={(e) => setMatrixRole(e.target.value)}
                                        >
                                            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                        </select>
                                        <button type="button" onClick={handleSaveMatrix} disabled={savingMatrix || !canEditPermissions} title={canEditPermissions ? undefined : "You don't have permission to change role permissions."} className="btn accent sm">
                                            <Icon name={savingMatrix ? "refresh" : "check"} size={15} className={savingMatrix ? "wtp-spin" : undefined} /> Save Changes
                                        </button>
                                    </TeamCardHead>

                                    {currentMatrixRole && (isMobile ? (
                                        <div className="tm-perm-list">
                                            {moduleNames.map((mod) => {
                                                const perms = editedPerms[mod] || [];
                                                return (
                                                    <div key={mod} className="tm-perm-item">
                                                        <div className="tm-perm-mod">
                                                            <i style={{ backgroundColor: MODULE_COLORS[mod] || "var(--muted)" }} />
                                                            <strong>{mod.replace(/-/g, " ")}</strong>
                                                            <small>{perms.length} of {actionCountFor(mod)}</small>
                                                        </div>
                                                        <div className="tm-perm-toggles">
                                                            {matrixActions.map((action) => (
                                                                <span key={action} className="tm-perm-toggle">
                                                                    <span>{action === "update" ? "edit" : action}</span>
                                                                    <Toggle
                                                                        size="sm"
                                                                        on={perms.includes(action)}
                                                                        label={`${actionLabel(action)} ${mod.replace(/-/g, " ")}`}
                                                                        onChange={() => handleTogglePermission(mod, action)}
                                                                    />
                                                                </span>
                                                            ))}
                                                        </div>
                                                        {extraPermsFor(mod).length > 0 && renderExtraToggles(mod, perms)}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="table-wrap">
                                            <table className="table tm-perm-table">
                                                <thead>
                                                    <tr>
                                                        <th>Module</th>
                                                        {matrixActions.map((action) => <th key={action} className="tm-center">{actionLabel(action)}</th>)}
                                                        <th>More actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {moduleNames.map((mod) => {
                                                        const perms = editedPerms[mod] || [];
                                                        return (
                                                            <tr key={mod}>
                                                                <td>
                                                                    <span className="tm-perm-mod">
                                                                        <i style={{ backgroundColor: MODULE_COLORS[mod] || "var(--muted)" }} />
                                                                        <strong>{mod.replace(/-/g, " ")}</strong>
                                                                        <small>{perms.length} of {actionCountFor(mod)}</small>
                                                                    </span>
                                                                </td>
                                                                {matrixActions.map((action) => (
                                                                    <td key={action} className="tm-center">
                                                                        <Toggle
                                                                            size="sm"
                                                                            on={perms.includes(action)}
                                                                            label={`${actionLabel(action)} ${mod.replace(/-/g, " ")}`}
                                                                            onChange={() => handleTogglePermission(mod, action)}
                                                                        />
                                                                    </td>
                                                                ))}
                                                                <td>{renderExtraToggles(mod, perms)}</td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    ))}
                                    {currentMatrixRole && (
                                        <div className="tm-perm-foot">
                                            <span>
                                                <strong>{activePermissionCount}</strong> permissions active across <strong>{moduleNames.length}</strong> modules
                                            </span>
                                            {currentMatrixRole.isSystemRole && (
                                                <span className="chip amber"><Icon name="info" size={13} /> System role — changes apply globally</span>
                                            )}
                                        </div>
                                    )}
                                </Card>

                                <Card className="tm-side-card" d={200}>
                                    <TeamCardHead title="Permission Levels" />
                                    <div className="tm-level-grid">
                                        {[
                                            { perm: "View", desc: "Read-only access to view records & data in the module", color: "var(--accent)" },
                                            { perm: "Create", desc: "Ability to create new records, entries, or configurations", color: "var(--green)" },
                                            { perm: "Edit / Update", desc: "Ability to modify existing records and update fields", color: "var(--amber)" },
                                            { perm: "Delete", desc: "Ability to permanently remove records (most restrictive)", color: "var(--red)" },
                                        ].map((item) => (
                                            <div key={item.perm} className="wtp-box tm-level">
                                                <b><i style={{ backgroundColor: item.color }} />{item.perm}</b>
                                                <p>{item.desc}</p>
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            </>
                        )}

                        {/* ====================== USER ASSIGNMENTS ====================== */}
                        {activeTab === "users" && employeesError && (
                            <TplAlert
                                tone="amber"
                                action={(
                                    <button type="button" className="btn outline sm" onClick={() => void loadData()}>
                                        <Icon name="refresh" size={14} /> Refresh users
                                    </button>
                                )}
                            >
                                {employeesError}
                            </TplAlert>
                        )}
                        {activeTab === "users" && !employeesError && (
                            <Card className="tm-list-card tm-assign-card" d={120}>
                                <TeamCardHead title="User Assignments" sub="Manage role assignments and user access">
                                    <span className="wtp-muted">{filteredEmployees.length} of {employees.length} users</span>
                                </TeamCardHead>
                                <div className="toolbar tm-toolbar tm-pad">
                                    <SearchInput value={userSearch} onChange={setUserSearch} placeholder="Search users…" />
                                    <span className="grow" />
                                    <TplSelect
                                        value={userRoleFilter}
                                        onChange={setUserRoleFilter}
                                        icon="shield"
                                        label="Role filter"
                                        align="end"
                                        options={[{ value: "all", label: "All Roles" }, ...roles.map((r) => ({ value: r.name, label: r.name }))]}
                                    />
                                </div>
                                {isMobile ? (
                                    <div className="tm-perm-list">
                                        {filteredEmployees.map((emp) => {
                                            const fullName = `${emp.user?.firstName || ""} ${emp.user?.lastName || ""}`.trim() || emp.user?.email || "?";
                                            return (
                                                <div key={emp.id} className="tm-perm-item">
                                                    <span className="person">
                                                        <Avatar name={fullName} hue={hueFrom(fullName)} size={36} />
                                                        <span>
                                                            <strong>{emp.user?.firstName} {emp.user?.lastName}</strong>
                                                            <small>{emp.user?.email}</small>
                                                        </span>
                                                        <Chip tone={emp.isActive ? "green" : "red"} dot>{emp.isActive ? "Active" : "Suspended"}</Chip>
                                                    </span>
                                                    <div className="tm-assign-meta">
                                                        <span><small>Department</small><b>{emp.department || emp.position || "—"}</b></span>
                                                        <span><small>Last Login</small><b>{emp.user?.lastLoginAt ? new Date(emp.user.lastLoginAt).toLocaleDateString() : "Never"}</b></span>
                                                    </div>
                                                    <select
                                                        className="tm-native-select"
                                                        aria-label={`Role for ${fullName}`}
                                                        value={emp.role?.id || ""}
                                                        onChange={(e) => handleChangeUserRole(emp.id, e.target.value)}
                                                    >
                                                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                                    </select>
                                                    <button type="button" onClick={() => handleToggleUserStatus(emp.id)} className={cn("btn sm", emp.isActive ? "outline tm-danger-text" : "soft")}>
                                                        {emp.isActive ? "Suspend" : "Activate"}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="table-wrap">
                                        <table className="table">
                                            <thead>
                                                <tr>
                                                    <th>User</th>
                                                    <th>Department</th>
                                                    <th>Role</th>
                                                    <th>Status</th>
                                                    <th>Last Login</th>
                                                    <th className="tm-center">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredEmployees.map((emp) => {
                                                    const fullName = `${emp.user?.firstName || ""} ${emp.user?.lastName || ""}`.trim() || emp.user?.email || "?";
                                                    return (
                                                        <tr key={emp.id}>
                                                            <td>
                                                                <span className="person">
                                                                    <Avatar name={fullName} hue={hueFrom(fullName)} size={34} />
                                                                    <span>
                                                                        <strong>{emp.user?.firstName} {emp.user?.lastName}</strong>
                                                                        <small>{emp.user?.email}</small>
                                                                    </span>
                                                                </span>
                                                            </td>
                                                            <td className="wtp-muted">{emp.department || emp.position || "—"}</td>
                                                            <td>
                                                                <select
                                                                    className="tm-native-select sm"
                                                                    aria-label={`Role for ${fullName}`}
                                                                    value={emp.role?.id || ""}
                                                                    onChange={(e) => handleChangeUserRole(emp.id, e.target.value)}
                                                                >
                                                                    {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                                                </select>
                                                            </td>
                                                            <td>
                                                                <Chip tone={emp.isActive ? "green" : "red"} dot>{emp.isActive ? "Active" : "Suspended"}</Chip>
                                                            </td>
                                                            <td className="wtp-muted">
                                                                {emp.user?.lastLoginAt ? new Date(emp.user.lastLoginAt).toLocaleDateString() : "Never"}
                                                            </td>
                                                            <td className="tm-center">
                                                                <button type="button" onClick={() => handleToggleUserStatus(emp.id)} className={cn("btn sm", emp.isActive ? "outline tm-danger-text" : "soft")}>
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
                                    <TplEmpty icon="users" title="No users match your search criteria." />
                                )}
                            </Card>
                        )}

                        {/* ====================== AUDIT LOG ====================== */}
                        {activeTab === "audit" && (
                            <Card className="tm-side-card" d={120}>
                                <TeamCardHead title="Permission Audit Log" sub="Track all role and permission changes">
                                    <button type="button" onClick={handleExport} className="btn outline sm">
                                        <Icon name="download" size={15} /> Export Log
                                    </button>
                                </TeamCardHead>
                                <TplEmpty
                                    icon="info"
                                    title="Audit Log"
                                    body="Permission change history is tracked via the Activity Log system. Check the activity logs for role and permission change history."
                                />
                            </Card>
                        )}
                    </div>

                    <aside className="tm-stack tm-aside" aria-label="Roles summary">
                        <Card className="tm-side-card" d={260}>
                            <TeamCardHead title="Permissions Overview" />
                            <div className="roles-reference-donut tm-donut" style={{ background: permissionGradient }}>
                                <span><strong>{allPermissions.length}</strong><small>Total</small></span>
                            </div>
                            <div className="roles-reference-legend tm-legend-list">
                                {permissionGroups.map((group) => (
                                    <div key={group.module}>
                                        <i style={{ backgroundColor: group.color }} />
                                        <span>{group.module.replace(/-/g, " ")}</span>
                                        <strong>{group.count} ({allPermissions.length ? ((group.count / allPermissions.length) * 100).toFixed(1) : "0.0"}%)</strong>
                                    </div>
                                ))}
                            </div>
                            <button type="button" className="btn soft sm tm-block-btn" onClick={() => setActiveTab("permissions")}>View Permission Matrix</button>
                        </Card>

                        <Card className="tm-side-card" d={320}>
                            <TeamCardHead title="Quick Actions" />
                            <div className="tm-quick">
                                <button type="button" className="tm-quick-btn" onClick={() => window.dispatchEvent(new Event("zodo:roles-create"))}><Icon name="plus" size={16} /> <span>New Role</span></button>
                                <button type="button" className="tm-quick-btn" onClick={() => setActiveTab("permissions")}><Icon name="lock" size={16} /> <span>Edit Permissions</span></button>
                                <button type="button" className="tm-quick-btn" onClick={() => setActiveTab("users")}><Icon name="users" size={16} /> <span>Assign Users</span></button>
                                <button type="button" className="tm-quick-btn" onClick={handleExport}><Icon name="download" size={16} /> <span>Export Roles</span></button>
                            </div>
                        </Card>

                        <Card className="tm-side-card tm-status" d={380}>
                            <span className="tm-signal-ic"><Icon name="checkCircle" size={18} /></span>
                            <div>
                                <strong>Data Status</strong>
                                <p>{employeesError ? "User list unavailable. Role totals loaded." : "Roles, permissions and users loaded."}</p>
                            </div>
                        </Card>
                    </aside>
                </div>
            </div>
        </TplPage>
    );
}
