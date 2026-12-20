// /reports/expenses — spending by category, month and vendor from the
// tenant's expense records (it used to render the Sales report).
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Icon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Empty, Field, PageHead, Segmented } from "@/components/planora/tpl/ui";
import { Bars } from "@/components/planora/tpl/Charts";
import { getAllExpenses, type ExpenseEntity } from "@/features/expenses/services/expenses-service";
import { DonutLegend, StateCard, toNumber, uniqueLabels } from "../analytics/parts";
import "../analytics/analytics-page.css";
import { presets, getDateRange, getCustomRange, type DatePreset } from "./report-dates";

function formatCurrency(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function expenseDate(expense: ExpenseEntity): Date | null {
  const raw = expense.paymentDate || expense.expenseDate || expense.date || expense.createdAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function label(value: string | undefined, fallback: string): string {
  const text = String(value || "").trim();
  if (!text) return fallback;
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase().replace(/_/g, " ");
}

function groupTotals(rows: ExpenseEntity[], keyOf: (e: ExpenseEntity) => string) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    totals.set(key, (totals.get(key) || 0) + toNumber(row.amount));
  }
  return [...totals.entries()].map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v);
}

export default function ExpenseReport() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseEntity[] | null>(null);
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [activeCategory, setActiveCategory] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setExpenses(await getAllExpenses());
    } catch (err) {
      console.error("Failed to load expenses:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    const refreshReport = () => void loadData();
    window.addEventListener("zodo:reports-refresh", refreshReport);
    return () => window.removeEventListener("zodo:reports-refresh", refreshReport);
  }, [loadData]);

  const inRange = useMemo(() => {
    const range = datePreset === "custom" ? getCustomRange(customFrom, customTo) : getDateRange(datePreset);
    const from = range.dateFrom ? new Date(range.dateFrom) : null;
    const to = range.dateTo ? new Date(range.dateTo) : null;
    return (expenses || []).filter((expense) => {
      if (String(expense.status || "").toUpperCase() === "REJECTED") return false;
      if (!from && !to) return true;
      const d = expenseDate(expense);
      if (!d) return false;
      return (!from || d >= from) && (!to || d <= to);
    });
  }, [expenses, datePreset, customFrom, customTo]);

  const total = inRange.reduce((sum, e) => sum + toNumber(e.amount), 0);
  const pending = inRange.filter((e) => String(e.status || "").toUpperCase() === "PENDING");
  const pendingTotal = pending.reduce((sum, e) => sum + toNumber(e.amount), 0);
  const byCategory = groupTotals(inRange, (e) => label(e.category, "Uncategorized"));
  const byVendor = groupTotals(inRange, (e) => String(e.vendor || e.merchant || "").trim() || "No vendor").slice(0, 10);

  const monthBars = useMemo(() => {
    const months = new Map<string, number>();
    const sorted = [...inRange].map((e) => ({ e, d: expenseDate(e) })).filter((r) => r.d)
      .sort((a, b) => (a.d as Date).getTime() - (b.d as Date).getTime());
    for (const { e, d } of sorted) {
      const key = (d as Date).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
      months.set(key, (months.get(key) || 0) + toNumber(e.amount));
    }
    return [...months.entries()].slice(-12).map(([labelText, v]) => ({ label: labelText, v }));
  }, [inRange]);
  const vendorLabels = uniqueLabels(byVendor.map((row) => row.name));

  const statCards = [
    { label: "Total Expenses", value: formatCurrency(total), icon: "dollar", color: "var(--red)", context: `${inRange.length} expenses` },
    { label: "Pending Approval", value: formatCurrency(pendingTotal), icon: "clock", color: "var(--amber)", context: `${pending.length} pending` },
    { label: "Top Category", value: byCategory[0] ? formatCurrency(byCategory[0].v) : "$0", icon: "chart", color: "var(--accent)", context: byCategory[0]?.name || "No expenses yet" },
    { label: "Average Expense", value: formatCurrency(inRange.length ? total / inRange.length : 0), icon: "target", color: "var(--blue)", context: "Per expense in range" },
  ];

  return (
    <div className="pl-tpl" data-testid="reports-page">
      <div className="analytics">
        <PageHead title="Expense Report" eyebrow="Reports" sub="Spending by category, month and vendor">
          <Segmented items={presets} value={datePreset} onChange={setDatePreset} label="Date range" />
          <button type="button" className="icon-btn" onClick={() => void loadData()} disabled={loading} aria-label="Refresh" data-tip="Refresh">
            <Icon name="refresh" size={18} className={loading ? "spin" : ""} />
          </button>
        </PageHead>

        {datePreset === "custom" ? (
          <Card className="an-range-card" d={60}>
            <div className="an-range form">
              <Field label="From">
                <input type="date" className="input" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} aria-label="From date" />
              </Field>
              <Field label="To">
                <input type="date" className="input" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} aria-label="To date" />
              </Field>
            </div>
          </Card>
        ) : null}

        {loading && !expenses ? (
          <StateCard icon="chart" title="Loading report…" />
        ) : loadError && !expenses ? (
          <StateCard
            alert
            icon="info"
            title="Expenses could not be loaded."
            body="Check your connection and try again."
            action={<button type="button" className="btn accent sm" onClick={() => void loadData()}>Retry</button>}
          />
        ) : (
          <>
            <div className="an-kpis">
              {statCards.map((card, idx) => (
                <Card
                  as="div"
                  key={card.label}
                  className="an-kpi rp-kpi reports-reference-stat"
                  d={80 + idx * 60}
                  style={{ "--kc": card.color } as CSSProperties}
                >
                  <strong className="an-kpi-val rv" style={{ "--i": 1 } as CSSProperties}>{card.value}</strong>
                  <div className="an-kpi-top rv" style={{ "--i": 0 } as CSSProperties}>
                    <span className="an-kpi-ic"><Icon name={card.icon} size={17} stroke={2} /></span>
                    <span>{card.label}</span>
                  </div>
                  <small className="rv" style={{ "--i": 2 } as CSSProperties}>{card.context}</small>
                </Card>
              ))}
            </div>

            <div className="an-row r1">
              <Card className="an-rev" d={320}>
                <CardHead title="Expenses by Month" sub="Last 12 months with spending in the selected range" />
                {monthBars.length ? (
                  <Bars data={monthBars} height={268} format={formatCurrency} />
                ) : (
                  <div className="an-chart-empty"><Empty icon="chart" title="No expenses in this period" /></div>
                )}
              </Card>
              <Card className="an-ind" d={400}>
                <CardHead title="By Category" sub="Share of spending" />
                {byCategory.length ? (
                  <DonutLegend
                    items={byCategory}
                    active={activeCategory}
                    onActive={setActiveCategory}
                    centerLabel="Spent"
                    centerNote={formatCurrency(total)}
                    format={formatCurrency}
                  />
                ) : (
                  <div className="an-chart-empty"><Empty icon="chart" title="No expenses in this period" /></div>
                )}
              </Card>
            </div>

            <Card className="an-table-card" d={480}>
              <CardHead title="Top Vendors" sub={`${byVendor.length} vendors by amount spent`} />
              {byVendor.length ? (
                <div className="table-wrap">
                  <table className="table an-table">
                    <thead>
                      <tr><th>Vendor</th><th className="num">Amount</th><th className="num">Share</th></tr>
                    </thead>
                    <tbody>
                      {byVendor.map((row, i) => (
                        <tr key={row.name} style={{ "--i": i } as CSSProperties}>
                          <td><strong>{vendorLabels[i]}</strong></td>
                          <td className="num">{formatCurrency(row.v)}</td>
                          <td className="num">{total > 0 ? `${Math.round((row.v / total) * 100)}%` : "0%"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty icon="users" title="Nothing to show" body="No expenses found for the selected range." />
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
