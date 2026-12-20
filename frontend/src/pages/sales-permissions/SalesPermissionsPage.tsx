import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { localDateStamp } from "@/pages/reports/report-dates";
import { getGeneralSettings } from "@/features/settings/services/settings-service";
import { Link, useLocation } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowRight,
  Download,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import api from "@/lib/axios";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { isDemoPath } from "@/features/demo/demo-safety";
import {
  getRevenueOverTime,
  getSalesRepPerformance,
  getSalesReps,
  getSalesSummary,
  type ReportFilters,
  type RevenueDataPoint,
  type SalesRep,
  type SalesRepPerformance,
  type SalesSummary,
} from "@/features/reports/services/reports-service";
import {
  fetchAllPermissions,
  fetchEmployees,
  fetchRoles,
  type ApiEmployee,
  type ApiPermission,
  type ApiRole,
} from "@/pages/roles/roles-api";
import "./sales-permissions.css";

type DatePreset = "all" | "7d" | "30d" | "90d" | "1y" | "custom";
type SortKey = "revenue" | "winRate" | "wonProjects" | "name";

const datePresets: { value: DatePreset; label: string }[] = [
  { value: "all", label: "All Time" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "1y", label: "Last Year" },
  { value: "custom", label: "Custom" },
];

function dateRange(
  preset: DatePreset,
  from: string,
  to: string,
): Pick<ReportFilters, "dateFrom" | "dateTo"> {
  if (preset === "all") return {};
  if (preset === "custom")
    return { dateFrom: from || undefined, dateTo: to || undefined };
  const end = new Date();
  const start = new Date(end);
  if (preset === "1y") start.setFullYear(start.getFullYear() - 1);
  else start.setDate(start.getDate() - Number.parseInt(preset, 10));
  return {
    dateFrom: start.toISOString().slice(0, 10),
    dateTo: end.toISOString().slice(0, 10),
  };
}

function samplePeriodInRange(period: string, from?: string, to?: string) {
  if (!from && !to) return true;
  const periodStart = new Date(`${period} 1`);
  if (!Number.isFinite(periodStart.getTime())) return true;
  const periodEnd = new Date(
    periodStart.getFullYear(),
    periodStart.getMonth() + 1,
    0,
  );
  return (
    (!from || periodEnd >= new Date(`${from}T00:00:00`)) &&
    (!to || periodStart <= new Date(`${to}T23:59:59`))
  );
}

function formatMoney(value: number, currency = "CAD") {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function roleForRep(
  rep: SalesRepPerformance,
  employees: ApiEmployee[],
  roles: ApiRole[],
) {
  const employee = employees.find(
    (item) => item.user?.id === rep.salesRepId || item.id === rep.salesRepId,
  );
  const role = roles.find((item) => item.id === employee?.role?.id);
  return {
    employee,
    role,
    roleName: role?.name || employee?.role?.name || "Unassigned",
  };
}

function downloadRows(rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          const safe =
            typeof value === "string" && /^\s*[=+\-@]/.test(text)
              ? `'${text}`
              : text;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `sales-permissions-${localDateStamp()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SalesPermissionsPage() {
  const location = useLocation();
  const demo = isDemoPath(location.pathname);
  const canExportAnalytics = useCanPerformAction("analytics", "export");
  const rolesPath = demo ? "/demo/roles" : "/roles";
  const analyticsPath = demo ? "/demo/analytics" : "/analytics";
  // Money in the workspace's own currency (was always CAD).
  const [currency, setCurrency] = useState("CAD");
  useEffect(() => {
    let cancelled = false;
    getGeneralSettings()
      .then((settings) => {
        const code = String(settings?.currency || "").toUpperCase();
        if (!cancelled && /^[A-Z]{3}$/.test(code)) setCurrency(code);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  const money = useCallback((value: number) => formatMoney(value, currency), [currency]);
  const [preset, setPreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [repId, setRepId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [accessFilter, setAccessFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("revenue");
  const [granularity, setGranularity] = useState<"week" | "month">("month");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accessError, setAccessError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [reps, setReps] = useState<SalesRepPerformance[]>([]);
  const [repOptions, setRepOptions] = useState<SalesRep[]>([]);
  const [trend, setTrend] = useState<RevenueDataPoint[]>([]);
  const [roles, setRoles] = useState<ApiRole[]>([]);
  const [employees, setEmployees] = useState<ApiEmployee[]>([]);
  const [permissions, setPermissions] = useState<ApiPermission[]>([]);
  const requestId = useRef(0);

  const filters = useMemo<ReportFilters>(
    () => ({
      ...dateRange(preset, customFrom, customTo),
      salesRepId: repId || undefined,
      granularity,
    }),
    [preset, customFrom, customTo, repId, granularity],
  );

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    setAccessError("");
    const [salesResult, accessResult] = await Promise.all(
      [
        Promise.all([
          getSalesSummary(filters),
          getSalesRepPerformance(filters),
          getRevenueOverTime(filters),
          getSalesReps(),
        ]),
        // Each part loads on its own, so one failing request no longer hides
        // the roles and employees that did load.
        Promise.allSettled([
          demo
            ? api
                .get("/roles")
                .then((response) => response.data?.data as ApiRole[])
            : fetchRoles(),
          demo
            ? api
                .get("/employees")
                .then((response) => response.data?.data as ApiEmployee[])
            : fetchEmployees(),
          fetchAllPermissions(),
        ]),
      ].map((promise) =>
        promise.then(
          (value) => ({ value, error: null }),
          (error: unknown) => ({ value: null, error }),
        ),
      ),
    );
    if (currentRequest !== requestId.current) return;
    if (salesResult.value) {
      const [nextSummary, nextReps, nextTrend, nextRepOptions] =
        salesResult.value;
      const visibleSampleTrend = demo
        ? nextTrend.filter((point) =>
            samplePeriodInRange(point.period, filters.dateFrom, filters.dateTo),
          )
        : nextTrend;
      const sampleHasActivity = !demo || visibleSampleTrend.length > 0;
      setSummary(sampleHasActivity ? nextSummary : null);
      setReps(sampleHasActivity ? nextReps : []);
      setTrend(visibleSampleTrend);
      setRepOptions(nextRepOptions);
    } else {
      setError("Sales performance could not be loaded. Refresh to try again.");
      setSummary(null);
      setReps([]);
      setTrend([]);
    }
    const [rolesPart, employeesPart, permissionsPart] = (accessResult.value ?? []) as Partial<[
      PromiseSettledResult<ApiRole[]>,
      PromiseSettledResult<ApiEmployee[]>,
      PromiseSettledResult<ApiPermission[]>,
    ]>;
    const loaded = <T,>(part: PromiseSettledResult<T> | undefined): T | null =>
      part && part.status === "fulfilled" && Array.isArray(part.value) ? part.value : null;
    const nextRoles = loaded(rolesPart);
    const nextEmployees = loaded(employeesPart);
    const nextPermissions = loaded(permissionsPart);
    setRoles(nextRoles ?? []);
    setEmployees(nextEmployees ?? []);
    setPermissions(nextPermissions ?? []);
    const missing = [
      !nextRoles && "roles",
      !nextEmployees && "employees",
      !nextPermissions && "permissions",
    ].filter(Boolean);
    if (missing.length) {
      const reason = [rolesPart, employeesPart, permissionsPart]
        .map((part) => (part && part.status === "rejected" ? (part.reason as Error)?.message : ""))
        .find(Boolean);
      setAccessError(
        `Could not load ${missing.join(", ")}${reason ? ` (${reason})` : ""}. Refresh to try again.`,
      );
    }
    setLoading(false);
  }, [demo, filters]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load, refresh]);

  const accessFor = useCallback(
    (rep: SalesRepPerformance) => {
      const { employee, role, roleName } = roleForRep(rep, employees, roles);
      const codes = new Set(
        role?.permissions.map((permission) => permission.code) || [],
      );
      const salesModules = ["leads", "clients", "projects", "invoices"];
      const allowed = salesModules.filter((module) =>
        codes.has(`${module}.view`),
      ).length;
      const level = accessError || !employee
        ? "Unavailable"
        : !employee.isActive
          ? "Inactive"
          : allowed === 0
            ? "Restricted"
            : allowed < salesModules.length
              ? "Limited"
              : "Full Access";
      return {
        employee,
        role,
        roleName,
        level,
        permissionCount: role?.permissions.length ?? null,
      };
    },
    [employees, roles, accessError],
  );

  const visibleReps = useMemo(
    () =>
      reps
        .filter((rep) => {
          const access = accessFor(rep);
          const text =
            `${rep.name} ${access.roleName} ${access.employee?.user?.email || ""}`.toLowerCase();
          return (
            (!query || text.includes(query.toLowerCase())) &&
            (!roleId || access.role?.id === roleId) &&
            (accessFilter === "all" || access.level === accessFilter)
          );
        })
        .sort((a, b) =>
          sort === "name" ? a.name.localeCompare(b.name) : b[sort] - a[sort],
        ),
    [reps, accessFor, query, roleId, accessFilter, sort],
  );

  const hasLocalFilter = Boolean(query || roleId || accessFilter !== "all");
  const metrics = useMemo(() => {
    if (!hasLocalFilter && summary)
      return {
        revenue: summary.totalRevenue,
        won: summary.completedProjects,
        active: summary.openProjects,
        winRate: summary.winRate,
      };
    const won = visibleReps.reduce((sum, rep) => sum + rep.wonProjects, 0);
    const lost = visibleReps.reduce((sum, rep) => sum + rep.lostProjects, 0);
    return {
      revenue: visibleReps.reduce((sum, rep) => sum + rep.revenue, 0),
      won,
      active: visibleReps.reduce((sum, rep) => sum + rep.openProjects, 0),
      winRate: won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : 0,
    };
  }, [hasLocalFilter, summary, visibleReps]);
  const limitedCount = accessError
    ? null
    : employees.filter((employee) => {
        const role = roles.find((item) => item.id === employee.role?.id);
        const codes = new Set(
          role?.permissions.map((permission) => permission.code) || [],
        );
        return (
          employee.isActive &&
          ["leads", "clients", "projects", "invoices"].some(
            (module) => !codes.has(`${module}.view`),
          )
        );
      }).length;
  const roleRows = roles.map((role) => ({
    role,
    members: employees.filter((employee) => employee.role?.id === role.id)
      .length,
    coverage: permissions.length
      ? Math.round((role.permissions.length / permissions.length) * 100)
      : 0,
    revenue: visibleReps
      .filter((rep) => accessFor(rep).role?.id === role.id)
      .reduce((sum, rep) => sum + rep.revenue, 0),
  }));

  const exportVisible = () => {
    if (!canExportAnalytics) return;
    setExporting(true);
    try {
      downloadRows([
        [
          "Sales Rep",
          "Role",
          `Revenue (${currency})`,
          "Deals Won",
          "Win Rate (%)",
          "Access Level",
          "Permissions",
          "Status",
        ],
        ...visibleReps.map((rep) => {
          const access = accessFor(rep);
          return [
            rep.name,
            access.roleName,
            rep.revenue,
            rep.wonProjects,
            rep.winRate,
            access.level,
            access.permissionCount ?? "Unavailable",
            access.employee?.isActive === false ? "Inactive" : "Active",
          ];
        }),
      ]);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="sales-permissions-page">
      <header className="sp-topbar">
        <div className="sp-heading">
          <span className="sp-heading-icon">
            <TrendingUp size={23} />
          </span>
          <div>
            <h1>Sales &amp; Permissions</h1>
            <p>
              Monitor sales performance and manage secure access across your
              team
            </p>
          </div>
        </div>
        <div className="sp-top-actions">
          <button
            type="button"
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportVisible}
            disabled={loading || exporting || !canExportAnalytics}
          >
            <Download size={16} />
            Export CSV
          </button>
          <Link className="sp-primary" to={rolesPath}>
            <ShieldCheck size={16} />
            Manage Access
          </Link>
        </div>
      </header>
      <main className="sp-content">
        <section className="sp-filters" aria-label="Sales filters">
          <div className="sp-preset-row">
            {datePresets.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={preset === item.value}
                onClick={() => setPreset(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="sp-filter-row">
              <label>
                From
                <input
                  type="date"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(event) => setCustomFrom(event.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(event) => setCustomTo(event.target.value)}
                />
              </label>
            </div>
          )}
          <div className="sp-filter-row">
            <label className="sp-search">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search rep, role, email..."
                aria-label="Search sales representatives"
              />
            </label>
            <select
              aria-label="Sales representative"
              value={repId}
              onChange={(event) => setRepId(event.target.value)}
            >
              <option value="">All Sales Reps</option>
              {repOptions.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Role"
              value={roleId}
              onChange={(event) => setRoleId(event.target.value)}
              disabled={Boolean(accessError)}
            >
              <option value="">All Roles</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Permission status"
              value={accessFilter}
              onChange={(event) => setAccessFilter(event.target.value)}
              disabled={Boolean(accessError)}
            >
              <option value="all">All Permission Status</option>
              <option value="Full Access">Full Access</option>
              <option value="Limited">Limited</option>
              <option value="Restricted">Restricted</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </section>
        {error && (
          <div className="sp-alert" role="alert">
            {error}{" "}
            <button
              type="button"
              onClick={() => setRefresh((value) => value + 1)}
            >
              Retry
            </button>
          </div>
        )}
        {accessError && (
          <div className="sp-access-note" role="status">
            {accessError} Sales figures remain available.
          </div>
        )}
        <section className="sp-kpis" aria-label="Sales and access summary">
          {[
            {
              label: "Total Revenue",
              value: money(metrics.revenue),
              icon: TrendingUp,
              tone: "violet",
            },
            {
              label: "Deals Won",
              value: metrics.won.toLocaleString(),
              icon: Trophy,
              tone: "green",
            },
            {
              label: "Win Rate",
              value: `${Math.round(metrics.winRate)}%`,
              icon: Target,
              tone: "amber",
            },
            {
              label: "Active Deals",
              value: metrics.active.toLocaleString(),
              icon: Users,
              tone: "blue",
            },
            {
              label: "Limited Access Users",
              value:
                limitedCount === null ? "—" : limitedCount.toLocaleString(),
              icon: LockKeyhole,
              tone: "violet",
            },
          ].map(({ label, value, icon: Icon, tone }) => (
            <article className={`sp-kpi sp-${tone}`} key={label}>
              <span className="sp-kpi-icon">
                <Icon size={19} />
              </span>
              <div>
                <small>{label}</small>
                <strong>{loading ? "…" : value}</strong>
                <p>
                  {label === "Limited Access Users"
                    ? "Based on assigned role permissions"
                    : "Based on selected report filters"}
                </p>
              </div>
            </article>
          ))}
        </section>
        <section className="sp-panel sp-trend">
          <div className="sp-panel-heading">
            <div>
              <h2>Revenue Over Time</h2>
              <p>Revenue for the selected dates and sales representative</p>
            </div>
            <div className="sp-segment">
              <button
                type="button"
                aria-pressed={granularity === "week"}
                onClick={() => setGranularity("week")}
              >
                Week
              </button>
              <button
                type="button"
                aria-pressed={granularity === "month"}
                onClick={() => setGranularity("month")}
              >
                Month
              </button>
            </div>
          </div>
          {trend.length ? (
            <div className="sp-chart">
              <ResponsiveContainer width="100%" height="100%">
                {trend.length === 1 ? (
                  <BarChart
                    data={trend}
                    margin={{ top: 12, right: 12, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="#e8e9f2" />
                    <XAxis
                      dataKey="period"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#929ab0", fontSize: 12 }}
                    />
                    <YAxis
                      tickFormatter={(value: number) => money(value)}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#929ab0", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(value: number) => money(value)}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="#7655f6"
                      radius={[7, 7, 0, 0]}
                      maxBarSize={100}
                    />
                  </BarChart>
                ) : (
                  <AreaChart
                    data={trend}
                    margin={{ top: 12, right: 12, left: 4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="spRevenueFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#6c4df6"
                          stopOpacity={0.24}
                        />
                        <stop
                          offset="100%"
                          stopColor="#6c4df6"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#e8e9f2" />
                    <XAxis
                      dataKey="period"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#929ab0", fontSize: 12 }}
                    />
                    <YAxis
                      tickFormatter={(value: number) => money(value)}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "#929ab0", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(value: number) => money(value)}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#6c4df6"
                      strokeWidth={3}
                      fill="url(#spRevenueFill)"
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="sp-empty">
              {loading
                ? "Loading revenue trend…"
                : "No revenue activity for these filters."}
            </div>
          )}
          {hasLocalFilter && (
            <p className="sp-footnote">
              Role, permission, and text filters apply to the representative
              table and summary cards. The trend uses date and representative
              filters.
            </p>
          )}
        </section>
        <div className="sp-lower-grid">
          <section className="sp-panel">
            <div className="sp-panel-heading">
              <div>
                <h2>Sales Performance by Role</h2>
                <p>
                  Revenue contribution from representatives with a matched role
                </p>
              </div>
            </div>
            {roleRows.length ? (
              <div className="sp-role-list">
                {roleRows.map(({ role, revenue, members }) => (
                  <div className="sp-role-row" key={role.id}>
                    <div>
                      <strong>{role.name}</strong>
                      <span>
                        {members} member{members === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="sp-role-track">
                      <i
                        style={{
                          width: `${metrics.revenue ? Math.min(100, (revenue / metrics.revenue) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <b>{money(revenue)}</b>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sp-empty">
                {loading ? "Loading roles…" : "No role information available."}
              </div>
            )}
          </section>
          <section className="sp-panel">
            <div className="sp-panel-heading">
              <div>
                <h2>Permission Coverage</h2>
                <p>Assigned permissions across workspace roles</p>
              </div>
            </div>
            {roleRows.length ? (
              <div className="sp-coverage-list">
                {roleRows.map(({ role, coverage, members }) => (
                  <div key={role.id}>
                    <span>
                      <ShieldCheck size={15} />
                      {role.name}
                    </span>
                    <strong>
                      {coverage}%{" "}
                      <small>
                        · {members} member{members === 1 ? "" : "s"}
                      </small>
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sp-empty">
                {loading
                  ? "Loading permissions…"
                  : "No permission data available."}
              </div>
            )}
            <Link className="sp-text-link" to={rolesPath}>
              View Permission Matrix <ArrowRight size={15} />
            </Link>
          </section>
        </div>
        <section className="sp-panel sp-table-panel">
          <div className="sp-panel-heading">
            <div>
              <h2>Sales Team Performance &amp; Access</h2>
              <p>Representative performance beside assigned access</p>
            </div>
            <select
              aria-label="Sort representatives"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
            >
              <option value="revenue">Sort by Revenue</option>
              <option value="winRate">Sort by Win Rate</option>
              <option value="wonProjects">Sort by Deals Won</option>
              <option value="name">Sort by Name</option>
            </select>
          </div>
          <div className="sp-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sales Rep</th>
                  <th>Role</th>
                  <th>Revenue</th>
                  <th>Deals Won</th>
                  <th>Win Rate</th>
                  <th>Access Level</th>
                  <th>Permissions</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleReps.map((rep) => {
                  const access = accessFor(rep);
                  return (
                    <tr key={rep.salesRepId}>
                      <td>
                        <span className="sp-avatar">
                          {rep.name
                            .split(" ")
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </span>
                        <span className="sp-rep-name">
                          <strong>{rep.name}</strong>
                          <small>{access.employee?.user?.email || ""}</small>
                        </span>
                      </td>
                      <td>{access.roleName}</td>
                      <td>{money(rep.revenue)}</td>
                      <td>{rep.wonProjects}</td>
                      <td>{Math.round(rep.winRate)}%</td>
                      <td>
                        <span className="sp-access-pill">{access.level}</span>
                      </td>
                      <td>{access.permissionCount ?? "—"}</td>
                      <td>
                        {access.employee?.isActive === false
                          ? "Inactive"
                          : "Active"}
                      </td>
                      <td>
                        <Link to={rolesPath}>Manage role</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!loading && !visibleReps.length && (
            <div className="sp-empty">
              No representatives match your filters.
            </div>
          )}
        </section>
        <section className="sp-quick">
          <div>
            <Activity size={20} />
            <span>
              <strong>Sales and access in one view</strong>
              <small>Use role management to change access for your team.</small>
            </span>
          </div>
          <div>
            <Link to={analyticsPath}>
              Open Analytics <ArrowRight size={15} />
            </Link>
            <Link to={rolesPath}>
              Manage Sales Roles <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
