import { guidanceScope } from "./storage";
import { mutationSignals, type Signal, type TourId } from "./model";

export const GUIDANCE_OPEN = "zodo:guidance:open";
export const GUIDANCE_SIGNAL = "zodo:guidance:signal";
export interface GuidanceSignal { scope: string; signal: Signal; state: "pending" | "success" | "error" }
export function openProductTour() { window.dispatchEvent(new CustomEvent(GUIDANCE_OPEN)); }
export function startProductTour(tour: TourId) { window.dispatchEvent(new CustomEvent(GUIDANCE_OPEN, { detail: { tour } })); }
export function emitGuidanceSignal(signal: Signal, state: GuidanceSignal["state"] = "success", scope = guidanceScope()) {
  if (scope) window.dispatchEvent(new CustomEvent<GuidanceSignal>(GUIDANCE_SIGNAL, { detail: { scope, signal, state } }));
}
export function demoActionCompleted(signal: Signal) {
  if (guidanceScope() === "demo") emitGuidanceSignal(signal);
}

interface Request { method?: string; url?: string; data?: unknown }
const pending = new WeakMap<object, { scope: string; signals: Signal[] }>();
export function observeGuidanceRequest(config: Request) {
  const scope = guidanceScope();
  if (!scope || scope === "demo") return;
  let data = config.data;
  if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
  const signals = mutationSignals(config.method || "get", config.url || "", data, window.location.pathname);
  if (!signals.length) return;
  pending.set(config, { scope, signals });
  signals.forEach((signal) => emitGuidanceSignal(signal, "pending", scope));
}
export function observeGuidanceResponse(config: Request | undefined, succeeded: boolean) {
  if (!config) return;
  const operation = pending.get(config);
  pending.delete(config);
  // An old workspace request cannot complete guidance in a new session.
  if (!operation || operation.scope !== guidanceScope()) return;
  operation.signals.forEach((signal) => emitGuidanceSignal(signal, succeeded ? "success" : "error", operation.scope));
}
