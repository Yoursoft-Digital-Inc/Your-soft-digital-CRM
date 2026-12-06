/**
 * Recharts theme helpers: spread these into axes/grid/tooltip so charts follow the design tokens
 * (light, dark and accent presets) instead of hard-coded hex values.
 */
export const chartColors = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--pink))",
  "hsl(var(--teal))",
] as const;

export const chartAxis = {
  stroke: "hsl(var(--line-2))",
  tickLine: false,
  axisLine: false,
  tick: { fill: "hsl(var(--muted-foreground))", fontSize: 11.5, fontFamily: "var(--font-sans)", fontWeight: 500 },
} as const;

export const chartGrid = {
  stroke: "hsl(var(--border))",
  strokeDasharray: "4 6",
  vertical: false,
} as const;

export const chartTooltip = {
  cursor: { fill: "hsl(var(--soft))", stroke: "hsl(var(--line-2))" },
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 14,
    boxShadow: "var(--shadow-pop)",
    color: "hsl(var(--popover-foreground))",
    fontFamily: "var(--font-sans)",
    fontSize: 12.5,
    padding: "10px 12px",
  },
  labelStyle: { color: "hsl(var(--muted-foreground))", fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: "hsl(var(--foreground))", fontWeight: 600, padding: 0 },
} as const;

export const chartLegend = {
  iconType: "circle" as const,
  iconSize: 8,
  wrapperStyle: { fontFamily: "var(--font-sans)", fontSize: 12, color: "hsl(var(--muted-foreground))" },
};
