// Parts shared by the Analytics and Reports pages. Markup and class names
// follow the Planora template's Analytics page (pages/Analytics.jsx and
// pages/analytics/Parts.jsx); the numbers always come from the CRM.
/* eslint-disable react-refresh/only-export-components */
import type { CSSProperties, ReactNode } from "react";
import Icon from "@/components/planora/tpl/Icon";
import { Donut } from "@/components/planora/tpl/Charts";
import { Avatar, Card, CardHead, CountUp, Empty, Progress, Ring } from "@/components/planora/tpl/ui";
import { compact, cx, hueOf } from "@/components/planora/tpl/format";

export const SERIES_COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

export const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Short money label used on chart axes and summaries ($12.4k). */
export const money = (value: unknown) => compact(toNumber(value));

/** Chart labels must be unique (they are React keys): first names, with a last initial when two clash. */
export function uniqueLabels(names: string[]) {
  // Shortest label that still tells people apart: the first name when it is
  // unique, otherwise the full name (so "QA Fa Inv2" and "QA Fa Inv3" stay
  // distinct instead of both becoming "QA F."), numbered only if even that repeats.
  const full = names.map((name) => String(name || "Unknown").trim().replace(/\s+/g, " ") || "Unknown");
  const first = full.map((name) => name.split(" ")[0]);
  return full.map((name, index) => {
    if (first.filter((item) => item === first[index]).length < 2) return first[index];
    const sameSoFar = full.slice(0, index).filter((item) => item === name).length;
    return sameSoFar ? `${name} ${sameSoFar + 1}` : name;
  });
}

/**
 * One KPI tile (template `.an-kpi`). A number counts up; `display` shows a
 * value the CRM already formatted (e.g. "$84.5K" or "—") as given.
 */
export function AnKpi({
  label,
  value,
  display,
  format = (n: number) => Math.round(n).toLocaleString("en-US"),
  icon,
  color,
  note,
  badge,
  d = 0,
  className,
}: {
  label: string;
  value?: number;
  display?: ReactNode;
  format?: (n: number) => string;
  icon: string;
  color: string;
  note?: ReactNode;
  badge?: ReactNode;
  d?: number;
  className?: string;
}) {
  return (
    <Card className={cx("an-kpi", className)} d={d} style={{ "--kc": color } as CSSProperties}>
      <div className="an-kpi-top rv" style={{ "--i": 0 } as CSSProperties}>
        <span className="an-kpi-ic">
          <Icon name={icon} size={17} stroke={2} />
        </span>
        <span>{label}</span>
        {badge}
      </div>
      <strong className="an-kpi-val rv" style={{ "--i": 1 } as CSSProperties}>
        {display ?? <CountUp value={toNumber(value)} format={format} duration={1200} />}
      </strong>
      {note ? (
        <small className="rv" style={{ "--i": 2 } as CSSProperties}>
          {note}
        </small>
      ) : null}
    </Card>
  );
}

/** Trend chip for a KPI tile, shown only when the CRM returned a change. */
export function TrendChip({ change, trend }: { change?: string; trend?: "up" | "down" }) {
  if (!change) return null;
  return (
    <span className={cx("delta", trend === "down" ? "down" : "up")}>
      <Icon name={trend === "down" ? "arrowDown" : "arrowUp"} size={12} stroke={2.4} />
      {change}
    </span>
  );
}

/** A card holding a plain template table. */
export function TableCard({
  title,
  sub,
  head,
  columns,
  rows,
  empty,
  d = 0,
  className,
}: {
  title: string;
  sub?: string;
  head?: ReactNode;
  columns: Array<{ label: string; num?: boolean; hide?: boolean }>;
  rows: Array<{ key: string; cells: ReactNode[]; onClick?: () => void }>;
  empty: string;
  d?: number;
  className?: string;
}) {
  return (
    <Card className={cx("an-table-card", className)} d={d}>
      <CardHead title={title} sub={sub}>
        {head}
      </CardHead>
      {rows.length ? (
        <div className="table-wrap">
          <table className="table an-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.label} className={cx(column.num && "num", column.hide && "lb-hide")}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.key} className={row.onClick ? "click" : undefined} style={{ "--i": index } as CSSProperties} onClick={row.onClick}>
                  {row.cells.map((cell, cellIndex) => (
                    <td key={cellIndex} className={cx(columns[cellIndex]?.num && "num", columns[cellIndex]?.hide && "lb-hide")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon="chart" title="Nothing to show" body={empty} />
      )}
    </Card>
  );
}

/** Loading / error / empty states, drawn as a template card. */
export function StateCard({ icon = "chart", title, body, action, alert = false }: { icon?: string; title: string; body?: string; action?: ReactNode; alert?: boolean }) {
  return (
    <Card className="an-state" d={140}>
      <div role={alert ? "alert" : "status"}>
        <Empty icon={icon} title={title} body={body} action={action} />
      </div>
    </Card>
  );
}

/** Template-style inline notice (insights, risks, partial failures). */
export function AnNote({ children, tone, icon = "sparkle" }: { children: ReactNode; tone?: "warn"; icon?: string }) {
  return (
    <p className={cx("an-note", tone === "warn" && "warn")}>
      <Icon name={icon} size={14} />
      <span>{children}</span>
    </p>
  );
}

export const ringColor = (p: number) => (p >= 0.6 ? "var(--green)" : p >= 0.45 ? "var(--accent)" : p >= 0.3 ? "var(--amber)" : "var(--red)");

export interface LeaderRow {
  id: string;
  name: string;
  sub?: string;
  /** Already formatted by the CRM (e.g. "$12K"). */
  value: ReactNode;
  /** 0–100 */
  rate: number;
  cells?: ReactNode[];
}

/** Team leaderboard (template `.lb-table`), ranked as given. The bar is the rep's win rate. */
export function Leaderboard({
  rows,
  valueLabel = "Revenue",
  extra = [],
  empty = "Reps appear here once they own leads or jobs.",
}: {
  rows: LeaderRow[];
  valueLabel?: string;
  extra?: Array<{ label: string; hide?: boolean }>;
  empty?: string;
}) {
  if (!rows.length) return <Empty icon="users" title="No rep data yet" body={empty} />;
  return (
    <div className="table-wrap">
      <table className="table lb-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Rep</th>
            <th className="num">{valueLabel}</th>
            <th>Win rate</th>
            {extra.map((column) => (
              <th key={column.label} className={cx("num", column.hide && "lb-hide")}>
                {column.label}
              </th>
            ))}
            <th aria-label="Win rate ring" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const att = Math.max(0, Math.min(1, row.rate / 100));
            return (
              <tr key={row.id || `${row.name}-${i}`} style={{ "--i": i } as CSSProperties}>
                <td>
                  <span className={cx("lb-rank", i < 3 && `top${i + 1}`)}>{i < 3 ? <Icon name="trophy" size={14} /> : i + 1}</span>
                </td>
                <td>
                  <div className="person">
                    <Avatar name={row.name} hue={hueOf(row.name)} size={36} />
                    <div>
                      <strong>{row.name}</strong>
                      {row.sub ? <small>{row.sub}</small> : null}
                    </div>
                  </div>
                </td>
                <td className="num">{row.value}</td>
                <td>
                  <span className="lb-att">
                    <Progress value={row.rate} color={ringColor(att)} />
                    <b>{Math.round(row.rate)}%</b>
                  </span>
                </td>
                {(row.cells || []).map((cell, cellIndex) => (
                  <td key={cellIndex} className={cx("num", extra[cellIndex]?.hide && "lb-hide")}>
                    {cell}
                  </td>
                ))}
                <td className="lb-ring">
                  <Ring value={att} size={36} stroke={4} color={ringColor(att)} delay={i * 60}>
                    <Icon name={att >= 0.6 ? "check" : "target"} size={13} stroke={2.2} style={{ color: ringColor(att) }} />
                  </Ring>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Pipeline funnel (template Charts `Funnel`). The right column shows the
 * stage's own rate when the CRM returned one, otherwise the step conversion;
 * a 0 previous stage prints "—", never "Infinity%".
 */
export function SafeFunnel({
  data,
  format = (v: number) => v.toLocaleString("en-US"),
}: {
  data: Array<{ label: string; v: number; rate?: number; note?: string }>;
  format?: (v: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.v));
  return (
    <ol className="funnel">
      {data.map((d, i) => {
        const w = 22 + (Math.log10(d.v + 1) / Math.log10(max + 1)) * 78;
        const prev = i ? data[i - 1].v : 0;
        const conv = d.rate != null ? d.rate : i && prev > 0 ? Math.round((d.v / prev) * 1000) / 10 : null;
        return (
          <li key={d.label} style={{ "--i": i } as CSSProperties}>
            <span className="funnel-label" title={d.label}>{d.label}</span>
            <span className="funnel-bar" style={{ width: `${w}%`, "--o": Math.max(0.3, 1 - i * 0.12) } as CSSProperties}>
              <strong>
                {format(d.v)}
                {d.note ? <em className="funnel-note"> · {d.note}</em> : null}
              </strong>
            </span>
            <span className="funnel-conv">{conv != null ? `${conv}%` : "—"}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Donut + legend body (template `.ind-body`). */
export function DonutLegend({
  items,
  active,
  onActive,
  centerLabel,
  centerNote,
  format = money,
  size = 186,
}: {
  items: Array<{ name: string; v: number }>;
  active: number | null;
  onActive: (i: number | null) => void;
  centerLabel: string;
  centerNote: string;
  format?: (v: number) => string;
  size?: number;
}) {
  const total = items.reduce((sum, item) => sum + item.v, 0);
  return (
    <div className="ind-body">
      <Donut data={items} colors={SERIES_COLORS} size={size} stroke={24} active={active} onActive={onActive}>
        <span key={active ?? "all"} className="ind-center">
          <small>{active != null ? items[active].name : centerLabel}</small>
          <strong>{format(active != null ? items[active].v : total)}</strong>
          <em>{active != null && total ? `${Math.round((items[active].v / total) * 100)}% of total` : centerNote}</em>
        </span>
      </Donut>
      <ul className="ind-legend">
        {items.map((item, i) => (
          <li key={item.name} className={cx(active === i && "on", active != null && active !== i && "dim")} onMouseEnter={() => onActive(i)} onMouseLeave={() => onActive(null)} style={{ "--i": i } as CSSProperties}>
            <i className="sw" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
            <span>{item.name}</span>
            <b>{format(item.v)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
