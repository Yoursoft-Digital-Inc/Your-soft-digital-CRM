import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/guidance/model.ts", import.meta.url), "utf8");
const module = { exports: {} };
new Function("module", "exports", ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(module, module.exports);
const { mutationSignals, reconcileRun, placeCoach } = module.exports;

test("Only the exact successful operation's route can produce an action signal", () => {
  assert.deepEqual(mutationSignals("post", "/leads/check-duplicates", {}, "/leads"), []);
  assert.deepEqual(mutationSignals("get", "/leads", {}, "/leads"), []);
  assert.deepEqual(mutationSignals("post", "/leads", {}, "/leads"), ["lead.created"]);
  assert.deepEqual(mutationSignals("post", "/leads/one/convert", {}, "/leads/one"), ["lead.converted"]);
  assert.deepEqual(mutationSignals("delete", "/leads/one", {}, "/leads"), []);
});
test("Kanban requires a status mutation, not loading or other task edits", () => {
  assert.deepEqual(mutationSignals("put", "/tasks/one", { status: "DONE" }, "/kanban"), ["kanban.moved"]);
  assert.deepEqual(mutationSignals("put", "/tasks/one", { taskTitle: "Updated" }, "/kanban"), []);
  assert.deepEqual(mutationSignals("put", "/tasks/one", { status: "DONE" }, "/tasks"), []);
});
test("Crew and scheduling signals require their actual payload fields", () => {
  assert.deepEqual(mutationSignals("put", "/projects/one", { teamMembers: ["employee"], startDate: "2026-10-01" }, "/projects/one/edit"), ["crew.assigned", "work.scheduled"]);
  assert.deepEqual(mutationSignals("put", "/projects/one", { description: "change" }, "/projects/one/edit"), []);
  assert.deepEqual(mutationSignals("post", "/projects", { customFields: { crewId: "crew-1", assignCrewLater: false }, estimatedStartDate: "2026-10-01" }, "/projects/add"), ["crew.assigned", "work.scheduled"]);
  assert.deepEqual(mutationSignals("post", "/projects/draft", { startDate: "2026-10-01" }, "/projects/add"), []);
  assert.deepEqual(mutationSignals("put", "/projects/one", { status: "DRAFT", startDate: "2026-10-01" }, "/projects/one/edit"), []);
});
test("Definition updates retain surviving completed IDs and reset only a missing current step", () => {
  const run = { version: 1, step: "removed", status: "paused", outcomes: { retained: "completed", removed: "skipped" } };
  assert.deepEqual(reconcileRun(run, { version: 2, steps: [{ id: "new" }, { id: "retained" }] }), { version: 2, step: "new", status: "paused", outcomes: { retained: "completed" } });
});
for (const width of [390, 768, 1440]) test(`Placement stays within ${width}px viewport and avoids a small target`, () => {
  const target = { left: 20, top: 80, right: 150, bottom: 120, width: 130, height: 40 };
  const result = placeCoach(target, 350, 330, { width, height: 844, top: 0, left: 0, bottomInset: 100 });
  assert.ok(result.left >= 12 && result.left + 350 <= width - 12);
  assert.ok(result.top >= 12 && result.top + 330 <= 744);
  assert.equal(result.overlaps, false);
});
test("Impossible placements request document-flow fallback", () => {
  assert.equal(placeCoach({ left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 }, 350, 330, { width: 390, height: 844, top: 0, left: 0, bottomInset: 100 }).overlaps, true);
});

function sandbox() {
  const local = new Map(), session = new Map();
  const store = (map) => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) });
  const localStorage = store(local), sessionStorage = store(session);
  const window = new EventTarget();
  window.location = { pathname: "/tasks" };
  const load = (file, require) => {
    const target = { exports: {} };
    const code = ts.transpileModule(readFileSync(new URL(`../src/features/guidance/${file}.ts`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    new Function("module", "exports", "require", "window", "localStorage", "sessionStorage", "CustomEvent", code)(target, target.exports, require, window, localStorage, sessionStorage, CustomEvent);
    return target.exports;
  };
  const storage = load("storage", (id) => id === "./model" ? module.exports : id.includes("auth-storage") ? { getAccessToken: () => localStorage.getItem("accessToken") } : { isDemoPath: (path) => /^\/demo(?:\/|$)/.test(path) });
  const events = load("events", (id) => id === "./storage" ? storage : module.exports);
  const auth = (user, tenant) => {
    localStorage.setItem("accessToken", "test");
    localStorage.setItem("user", JSON.stringify({ id: user }));
    localStorage.setItem("tenant", JSON.stringify({ id: tenant }));
  };
  return { storage, events, window, localStorage, sessionStorage, auth };
}

test("Persistence is isolated by user, workspace and demo with safe corrupt-state recovery", () => {
  const { storage, window, auth, localStorage } = sandbox();
  assert.equal(storage.guidanceScope(), null);
  auth("person-1", "company-1");
  const scope = storage.guidanceScope();
  assert.equal(scope, "company-1:person-1");
  storage.writeProgress(scope, { ...module.exports.emptyProgress(), milestones: { "task.created": true } });
  assert.equal(storage.readProgress(scope).milestones["task.created"], true);
  auth("person-2", "company-1");
  assert.deepEqual(storage.readProgress(storage.guidanceScope()).milestones, {});
  auth("person-1", "company-2");
  assert.deepEqual(storage.readProgress(storage.guidanceScope()).milestones, {});
  window.location.pathname = "/demo/tasks";
  assert.equal(storage.guidanceScope(), "demo");
  assert.deepEqual(storage.readProgress("demo").milestones, {});
  localStorage.setItem(storage.GUIDANCE_STORAGE_PREFIX + "corrupt", "{bad json");
  assert.deepEqual(storage.readProgress("corrupt"), module.exports.emptyProgress());
});

test("Request observer records pending, failure and success, ignores unmatched responses and tenant switches", () => {
  const { events, window, auth } = sandbox();
  auth("person", "company");
  const signals = [];
  window.addEventListener(events.GUIDANCE_SIGNAL, (event) => signals.push(event.detail));
  const failed = { method: "post", url: "/tasks", data: { taskTitle: "Call" } };
  events.observeGuidanceRequest(failed);
  events.observeGuidanceResponse(failed, false);
  const saved = { ...failed };
  events.observeGuidanceRequest(saved);
  events.observeGuidanceResponse(saved, true);
  events.observeGuidanceResponse(saved, true);
  assert.deepEqual(signals.map((item) => item.state), ["pending", "error", "pending", "success"]);
  const stale = { ...failed };
  events.observeGuidanceRequest(stale);
  auth("person", "other-company");
  events.observeGuidanceResponse(stale, true);
  assert.equal(signals.at(-1).state, "pending");
  window.location.pathname = "/demo/tasks";
  const count = signals.length;
  events.observeGuidanceRequest({ ...failed });
  assert.equal(signals.length, count);
  events.demoActionCompleted("task.created");
  assert.deepEqual(signals.at(-1), { scope: "demo", signal: "task.created", state: "success" });
});

test("Setup offer is scoped to a newly completed production workspace, never demo", () => {
  const { storage, window, auth } = sandbox();
  auth("owner", "workspace");
  storage.offerGuidanceAfterSetup();
  assert.equal(storage.readProgress("workspace:owner").welcome, "pending");
  window.location.pathname = "/demo";
  storage.offerGuidanceAfterSetup();
  assert.equal(storage.readProgress("demo").welcome, "dismissed");
});
