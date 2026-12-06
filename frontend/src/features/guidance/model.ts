export type TourId = "getting-started" | "sales" | "jobs" | "finance" | "roofing-ai" | "admin";
export type Outcome = "completed" | "previewed" | "skipped";
export type Signal = "lead.created" | "lead.converted" | "task.created" | "crew.assigned" | "work.scheduled" | "kanban.moved" | "estimate.created";
export interface Step {
  id: string;
  title: string;
  body: string;
  route: string;
  target: string;
  revealed?: string;
  event?: Signal;
  permissions?: string[];
  feature?: string;
  preview?: string;
}
export interface Tour { id: TourId; version: number; title: string; description: string; steps: Step[] }
export interface Run {
  version: number;
  step: string;
  status: "active" | "paused" | "skipped" | "finished";
  outcomes: Record<string, Outcome>;
}
export interface Progress {
  schema: 1;
  welcome: "pending" | "dismissed";
  checklistDismissed: boolean;
  milestones: Partial<Record<Signal, boolean>>;
  runs: Partial<Record<TourId, Run>>;
}
export const emptyProgress = (): Progress => ({ schema: 1, welcome: "dismissed", checklistDismissed: false, milestones: {}, runs: {} });

// Stable step IDs retain completed work when a definition adds or reorders steps.
export function reconcileRun(run: Run | undefined, tour: Tour): Run {
  const ids = new Set(tour.steps.map((step) => step.id));
  return {
    version: tour.version,
    step: run && ids.has(run.step) ? run.step : tour.steps[0]?.id || "",
    status: run?.status || "paused",
    outcomes: Object.fromEntries(Object.entries(run?.outcomes || {}).filter(([id]) => ids.has(id))),
  };
}

export function mutationSignals(method: string, url: string, body: unknown, route: string): Signal[] {
  const path = url.split("?")[0].replace(/^.*\/api\/v1/, "");
  const data = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const verb = method.toLowerCase();
  if (verb === "post" && path === "/leads") return ["lead.created"];
  if (verb === "post" && /^\/leads\/[^/]+\/convert$/.test(path)) return ["lead.converted"];
  if (verb === "post" && path === "/tasks") return ["task.created"];
  if (verb === "post" && path === "/quotes") return ["estimate.created"];
  if (["put", "patch"].includes(verb) && /^\/tasks\/[^/]+(?:\/status)?$/.test(path) && data.status && route === "/kanban") return ["kanban.moved"];
  if (["post", "put"].includes(verb) && /^\/projects(?:\/[^/]+)?$/.test(path) && path !== "/projects/draft" && data.status !== "DRAFT") {
    const signals: Signal[] = [];
    const custom = data.customFields && typeof data.customFields === "object" ? data.customFields as Record<string, unknown> : {};
    if ((custom.crewId && !custom.assignCrewLater) || (Array.isArray(data.crewAssignments) && data.crewAssignments.length) || (Array.isArray(data.teamMembers) && data.teamMembers.length)) signals.push("crew.assigned");
    if (data.startDate || data.scheduledStartDate || data.estimatedStartDate) signals.push("work.scheduled");
    return signals;
  }
  return [];
}

export interface Rect { left: number; top: number; right: number; bottom: number; width: number; height: number }
export function placeCoach(target: Rect | null, width: number, height: number, viewport: { width: number; height: number; top: number; left: number; bottomInset: number }) {
  const gap = 12;
  const minX = viewport.left + gap;
  const minY = viewport.top + gap;
  const maxX = Math.max(minX, viewport.left + viewport.width - width - gap);
  const maxY = Math.max(minY, viewport.top + viewport.height - viewport.bottomInset - height - gap);
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  if (!target) return { left: maxX, top: maxY, overlaps: false };
  const candidates = [
    { left: target.right + gap, top: target.top },
    { left: target.left - width - gap, top: target.top },
    { left: target.left, top: target.bottom + gap },
    { left: target.left, top: target.top - height - gap },
    { left: maxX, top: maxY },
    { left: minX, top: maxY },
  ].map((point) => ({ left: clamp(point.left, minX, maxX), top: clamp(point.top, minY, maxY) }));
  const overlaps = (point: { left: number; top: number }) => point.left < target.right && point.left + width > target.left && point.top < target.bottom && point.top + height > target.top;
  const selected = candidates.find((point) => !overlaps(point));
  return { ...(selected || candidates[0]), overlaps: !selected };
}
