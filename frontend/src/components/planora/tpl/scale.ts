// Ported from the Planora template (lib/scale.js). Keep in step with the template; app data comes in through props.
/* Shared chart maths. */
/**
 * Catmull-Rom → cubic Bézier, for soft curves through every point.
 * CRM: `monotone` keeps each segment's control points between its two end
 * values, so a curve never dips below $0 or overshoots a peak between months.
 */
export const smooth = (pts, t = 0.18, monotone = false) => {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    let c1y = p1[1] + (p2[1] - p0[1]) * t
    let c2y = p2[1] - (p3[1] - p1[1]) * t
    if (monotone) {
      const lo = Math.min(p1[1], p2[1])
      const hi = Math.max(p1[1], p2[1])
      c1y = Math.min(hi, Math.max(lo, c1y))
      c2y = Math.min(hi, Math.max(lo, c2y))
    }
    d += ` C ${p1[0] + (p2[0] - p0[0]) * t} ${c1y} ${p2[0] - (p3[0] - p1[0]) * t} ${c2y} ${p2[0]} ${p2[1]}`
  }
  return d
}

const niceStep = (x) => {
  const p = Math.pow(10, Math.floor(Math.log10(x)))
  const n = x / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

/** Axis range with round ticks. zero=false lets the axis start above 0 so a wave shows its shape. */
export const niceScale = (minV, maxV, zero = true, ticks = 4) => {
  // CRM: an all-zero (or empty) series would collapse every tick to 0.
  if (!(maxV > 0)) maxV = 1
  if (!Number.isFinite(minV)) minV = 0
  let lo = zero ? 0 : Math.max(0, minV - (maxV - minV) * 0.45)
  const step = niceStep(Math.max(1e-9, (maxV * 1.04 - lo) / ticks))
  lo = Math.floor(lo / step) * step
  let hi = lo + step * ticks
  while (hi < maxV * 1.02) hi += step
  const list = []
  for (let v = hi; v >= lo - step / 2; v -= step) list.push(Math.round(v * 1000) / 1000)
  return { lo, hi, ticks: list }
}

export const niceMax = (v) => {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  // Finer steps so the tallest bar fills most of its track (63.6K -> 70K, not 100K).
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => n <= s) ?? 10
  return step * p
}

