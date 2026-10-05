import { getAccessToken } from "@/features/auth/lib/auth-storage";
import { isDemoPath } from "@/features/demo/demo-safety";
import { emptyProgress, type Progress } from "./model";

const memory = new Map<string, Progress>();
export const GUIDANCE_STORAGE_PREFIX = "zodo:guidance:v1:";
export function guidanceScope(): string | null {
  if (isDemoPath(window.location.pathname)) return "demo";
  try {
    if (!getAccessToken()) return null;
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const tenant = JSON.parse(localStorage.getItem("tenant") || "null");
    return user?.id && tenant?.id ? `${encodeURIComponent(tenant.id)}:${encodeURIComponent(user.id)}` : null;
  } catch { return null; }
}
const storage = (scope: string) => scope === "demo" ? sessionStorage : localStorage;
export function readProgress(scope: string): Progress {
  try {
    const raw = storage(scope).getItem(GUIDANCE_STORAGE_PREFIX + scope);
    if (!raw) return emptyProgress();
    const data = JSON.parse(raw);
    if (data?.schema === 1 && data.runs && typeof data.runs === "object" && !Array.isArray(data.runs)) {
      return { ...emptyProgress(), ...data, milestones: data.milestones || {} };
    }
  } catch { /* Private browsing or corrupt saved state must never block the CRM. */ }
  return memory.get(scope) || emptyProgress();
}
export function writeProgress(scope: string, progress: Progress) {
  memory.set(scope, progress);
  try { storage(scope).setItem(GUIDANCE_STORAGE_PREFIX + scope, JSON.stringify(progress)); } catch { /* Session-only fallback. */ }
}
export function offerGuidanceAfterSetup() {
  const scope = guidanceScope();
  if (!scope || scope === "demo") return;
  const progress = readProgress(scope);
  if (!Object.keys(progress.runs).length) writeProgress(scope, { ...progress, welcome: "pending" });
}
