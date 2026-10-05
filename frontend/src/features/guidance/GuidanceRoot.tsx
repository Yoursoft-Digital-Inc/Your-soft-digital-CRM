import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CircleHelp, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canAccessFeature, canAccessPermission, subscribeToPermissionChanges } from "@/lib/access-control";
import { isOnboardingRequired, subscribeEnabledFeatures, type FeatureId } from "@/lib/enabled-features";
import { guidanceScope, readProgress, writeProgress } from "./storage";
import { GUIDANCE_OPEN, GUIDANCE_SIGNAL, type GuidanceSignal } from "./events";
import { checklist, tours } from "./tours";
import { placeCoach, reconcileRun, type Outcome, type Progress, type Step, type Tour, type TourId } from "./model";
import "./guidance.css";

function visible(element: Element): element is HTMLElement {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return element instanceof HTMLElement && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.opacity !== "0" && !element.closest('[aria-hidden="true"], [inert]');
}
function findVisible(selector?: string): HTMLElement | null {
  return selector ? Array.from(document.querySelectorAll(selector)).find(visible) as HTMLElement || null : null;
}
function stepAllowed(step: Step, demo: boolean) {
  return demo || (canAccessFeature(step.feature as FeatureId) && (step.permissions || []).every(canAccessPermission));
}

// Re-evaluate real elements after route, dialog, or responsive layout changes.
function useTarget(step: Step | undefined, route: string) {
  const [revision, refresh] = useState(0);
  const [state, setState] = useState<{ target: HTMLElement | null; revealed: boolean; modal: HTMLElement | null; checklistHost: HTMLElement | null }>({ target: null, revealed: false, modal: null, checklistHost: null });
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const modals = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')).filter(visible).filter((node) => !node.dataset.guidanceModal);
        const modal = modals[modals.length - 1] || null;
        const target = findVisible(step?.target);
        const revealed = Boolean(findVisible(step?.revealed));
        const checklistHost = document.querySelector<HTMLElement>('[data-guidance="checklist-slot"]');
        setState((old) => old.target === target && old.revealed === revealed && old.modal === modal && old.checklistHost === checklistHost ? old : { target, revealed, modal, checklistHost });
      });
    };
    const observer = new MutationObserver(measure);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state", "aria-hidden", "hidden", "class", "style"] });
    window.addEventListener("resize", measure);
    document.addEventListener("animationend", measure, true);
    document.addEventListener("transitionend", measure, true);
    measure();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", measure);
      document.removeEventListener("animationend", measure, true);
      document.removeEventListener("transitionend", measure, true);
    };
  }, [step, route, revision]);
  return { ...state, retry: () => refresh((value) => value + 1) };
}

export function GuidanceRoot({ enabled }: { enabled: boolean }) {
  const location = useLocation();
  const [accessRevision, refresh] = useState(0);
  useEffect(() => {
    const changed = () => refresh((n) => n + 1);
    const unsubscribePermissions = subscribeToPermissionChanges(changed);
    const unsubscribeFeatures = subscribeEnabledFeatures(changed);
    return () => { unsubscribePermissions(); unsubscribeFeatures(); };
  }, []);
  const scope = guidanceScope();
  if (!enabled || !scope || (scope !== "demo" && isOnboardingRequired())) return null;
  return <GuidanceSession key={scope} scope={scope} route={location.pathname} accessRevision={accessRevision} />;
}

function GuidanceSession({ scope, route, accessRevision }: { scope: string; route: string; accessRevision: number }) {
  const demo = scope === "demo";
  const navigate = useNavigate();
  const [progress, setProgress] = useState<Progress>(() => readProgress(scope));
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => readProgress(scope).welcome === "pending");
  const [finished, setFinished] = useState<TourId | null>(null);
  const [actionState, setActionState] = useState<"pending" | "error" | null>(null);
  const [preview, setPreview] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  // Permissions live in the existing external store; its revision invalidates this cache.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const available = useMemo(() => tours.map((tour) => ({ ...tour, steps: tour.steps.filter((step) => stepAllowed(step, demo)) })).filter((tour) => tour.steps.length), [demo, accessRevision]);
  const activeTour = available.find((tour) => progress.runs[tour.id]?.status === "active");
  const run = activeTour ? reconcileRun(progress.runs[activeTour.id], activeTour) : undefined;
  const step = activeTour?.steps.find((item) => item.id === run?.step);
  const index = activeTour?.steps.findIndex((item) => item.id === step?.id) || 0;
  const outcome = step ? run?.outcomes[step.id] : undefined;
  const targetState = useTarget(step, route);
  const update = useCallback((change: (old: Progress) => Progress) => setProgress((old) => {
    const next = change(old);
    writeProgress(scope, next);
    return next;
  }), [scope]);
  const routeFor = (path: string) => demo ? `/demo${path === "/dashboard" ? "" : path}` : path;

  const start = (tour: Tour, restart = false) => {
    opener.current = document.activeElement as HTMLElement;
    const nextRun = reconcileRun(restart ? undefined : progress.runs[tour.id], tour);
    update((old) => ({ ...old, welcome: "dismissed", runs: {
      ...Object.fromEntries(Object.entries(old.runs).map(([id, value]) => [id, value?.status === "active" ? { ...value, status: "paused" } : value])),
      [tour.id]: { ...nextRun, status: "active" },
    } }));
    setCatalogOpen(false); setWelcomeOpen(false); setFinished(null);
    const first = tour.steps.find((item) => item.id === nextRun.step)!;
    navigate(routeFor(first.route));
  };
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    const open = (event: Event) => {
      const id = (event as CustomEvent<{ tour?: TourId }>).detail?.tour;
      const tour = available.find((item) => item.id === id);
      if (tour) startRef.current(tour);
      else { opener.current = document.activeElement as HTMLElement; setCatalogOpen(true); }
    };
    window.addEventListener(GUIDANCE_OPEN, open);
    return () => window.removeEventListener(GUIDANCE_OPEN, open);
  }, [available]);

  useEffect(() => {
    setActionState(null); setPreview(false); setCollapsed(false);
  }, [activeTour?.id, step?.id]);

  useEffect(() => {
    const signal = (event: Event) => {
      const detail = (event as CustomEvent<GuidanceSignal>).detail;
      if (!detail || detail.scope !== scope || guidanceScope() !== scope) return;
      if (detail.state === "success") update((old) => {
        const runs = { ...old.runs };
        if (activeTour && step?.event === detail.signal && stepAllowed(step, demo)) {
          runs[activeTour.id] = { ...reconcileRun(runs[activeTour.id], activeTour), outcomes: { ...runs[activeTour.id]?.outcomes, [step.id]: "completed" } };
        }
        return { ...old, milestones: { ...old.milestones, [detail.signal]: true }, runs };
      });
      if (step?.event === detail.signal) setActionState(detail.state === "success" ? null : detail.state);
    };
    window.addEventListener(GUIDANCE_SIGNAL, signal);
    return () => window.removeEventListener(GUIDANCE_SIGNAL, signal);
  }, [scope, activeTour, step, update, demo]);

  useEffect(() => {
    if (!activeTour || !step?.revealed || !targetState.revealed || outcome === "completed") return;
    update((old) => ({ ...old, runs: { ...old.runs, [activeTour.id]: { ...reconcileRun(old.runs[activeTour.id], activeTour), outcomes: { ...old.runs[activeTour.id]?.outcomes, [step.id]: "completed" } } } }));
  }, [activeTour, step, targetState.revealed, outcome, update]);

  const pause = (status: "paused" | "skipped") => {
    if (activeTour && run) update((old) => ({ ...old, runs: { ...old.runs, [activeTour.id]: { ...run, status } } }));
    const restore = targetState.modal?.querySelector<HTMLElement>("input, textarea, select") || (opener.current?.isConnected ? opener.current : findVisible('[data-guidance="product-tour"], [data-guidance="mobile-menu"]'));
    restore?.focus({ preventScroll: true });
  };
  const pauseRef = useRef(pause); pauseRef.current = pause;
  useEffect(() => {
    if (!activeTour) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[data-guidance-modal][data-state="open"]')) return;
      // Let an existing modal process Escape first; do not close a form and its tour together.
      if (targetState.modal) return;
      event.preventDefault(); pauseRef.current("paused");
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [activeTour, targetState.modal]);

  const advance = (result: Outcome) => {
    if (!activeTour || !run || !step || !stepAllowed(step, demo)) return;
    const nextStep = activeTour.steps[index + 1];
    update((old) => ({ ...old, runs: { ...old.runs, [activeTour.id]: { ...run, outcomes: { ...run.outcomes, [step.id]: result }, step: nextStep?.id || step.id, status: nextStep ? "active" : "finished" } } }));
    if (nextStep) navigate(routeFor(nextStep.route));
    else setFinished(activeTour.id);
  };
  const previous = () => {
    if (!activeTour || !run || index < 1) return;
    const previousStep = activeTour.steps[index - 1];
    update((old) => ({ ...old, runs: { ...old.runs, [activeTour.id]: { ...run, step: previousStep.id } } }));
    navigate(routeFor(previousStep.route));
  };
  const dismissWelcome = () => { update((old) => ({ ...old, welcome: "dismissed" })); setWelcomeOpen(false); };
  const ready = Boolean(outcome === "completed" || preview || (!step?.event && !step?.revealed && targetState.target));
  const items = checklist.filter((item) => demo || (canAccessPermission(item.permission) && canAccessFeature(item.feature)));
  const checklistView = !progress.checklistDismissed && items.length > 0 ? <section className="guidance-checklist" aria-label="Workspace onboarding checklist" data-testid="guidance-checklist">
    <div className="guidance-row"><h2>Workspace checklist <small>{items.filter((item) => progress.milestones[item.signal]).length} of {items.length}</small></h2><button aria-label="Dismiss onboarding checklist" title="Dismiss checklist" onClick={() => update((old) => ({ ...old, checklistDismissed: true }))}><X size={16} /></button></div>
    <p>{demo ? "Sample actions in this demo session." : "Completed actions on this browser, for your user and workspace."}</p>
    <ul>{items.map((item) => <li key={item.signal}><Check size={16} aria-hidden="true" className={progress.milestones[item.signal] ? "guidance-done" : "guidance-undone"} /><button onClick={() => { const tour = available.find((t) => t.id === item.tour); if (tour) start(tour); }}>{item.label}</button><span className="sr-only">{progress.milestones[item.signal] ? "Completed" : "Not completed"}</span></li>)}</ul>
  </section> : null;

  return <>
    <Dialog open={welcomeOpen} onOpenChange={(open) => { if (!open) dismissWelcome(); }}>
      <DialogContent data-guidance-modal="welcome" className="guidance-modal"><DialogHeader><DialogTitle>Your workspace is ready</DialogTitle><DialogDescription>Get hands-on guidance at your own pace. You can return to Product Tour from Help at any time.</DialogDescription></DialogHeader><Button onClick={() => { dismissWelcome(); setCatalogOpen(true); }}>Start Guided Tour</Button><Button variant="outline" onClick={dismissWelcome}>Explore on My Own</Button></DialogContent>
    </Dialog>
    <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
      <DialogContent data-guidance-modal="catalog" className="guidance-modal" data-testid="guidance-catalog" onCloseAutoFocus={(event) => {
        if (activeTour) { event.preventDefault(); findVisible('[data-testid="guidance-card"]')?.focus({ preventScroll: true }); }
      }}><DialogHeader><DialogTitle>Product Tour</DialogTitle><DialogDescription>Choose a workflow. Only modules available to your role and plan are shown. You stay in control of every real action.</DialogDescription></DialogHeader>
        <div className="guidance-catalog">{available.map((tour) => <section key={tour.id}><h3>{tour.title}</h3><p>{tour.description}</p><div className="guidance-row"><Button size="sm" data-testid={`guidance-start-${tour.id}`} onClick={() => start(tour, progress.runs[tour.id]?.status === "finished")}>{!progress.runs[tour.id] ? "Start" : progress.runs[tour.id]?.status === "finished" ? "Review again" : "Resume"}<ArrowRight size={14} /></Button>{progress.runs[tour.id] && <Button variant="ghost" size="sm" onClick={() => start(tour, true)} aria-label={`Restart ${tour.title}`}><RotateCcw size={14} /> Restart</Button>}</div></section>)}</div>
        <Button variant="outline" onClick={() => { update((old) => ({ ...old, checklistDismissed: false })); setCatalogOpen(false); navigate(routeFor("/help")); }}>Show onboarding checklist</Button>
      </DialogContent>
    </Dialog>
    {targetState.checklistHost && createPortal(checklistView, targetState.checklistHost)}
    {activeTour && step && !catalogOpen && !welcomeOpen && <Coach target={targetState.target} modal={targetState.modal} demo={demo} collapsed={collapsed}>
      <section data-testid="guidance-card" tabIndex={-1} aria-label={`${activeTour.title} guidance`} className="guidance-card">
        <div className="guidance-row"><span className="guidance-step">{activeTour.title} · Step {index + 1} of {activeTour.steps.length}</span><button aria-label="Close tour and save progress" title="Close tour and save progress" onClick={() => pause("paused")}><X size={17} /></button></div>
        {collapsed ? <Button variant="outline" size="sm" onClick={() => setCollapsed(false)}>Continue guidance</Button> : <>
          {targetState.modal ? <details><summary>{step.title}</summary><p>{step.body}</p></details> : <><h2>{step.title}</h2><p>{step.body}</p></>}
          {step.event && <p className="guidance-safety">{demo ? "Demo only. No production data is changed." : "Real workspace. Preview or skip if you do not intend to save a change."}</p>}
          <div role="status" aria-live="polite" className="guidance-status">
            {outcome === "completed" ? "Step completed successfully." : actionState === "pending" ? "Waiting for the operation to finish..." : actionState === "error" ? "The operation failed. Correct the form or retry the action. This step has not been completed." : !targetState.target && !targetState.modal ? "This control is not visible yet. Open the relevant record or tab, wait for loading, or skip this step if the workspace is empty." : step.event ? "Waiting for a successful save, or choose Preview." : step.revealed ? "Open the highlighted control to continue." : "Review the highlighted area, then continue."}
          </div>
          {preview && <aside className="guidance-preview"><strong>Preview only</strong><p>{step.preview}</p><small>This does not complete an action on your checklist.</small></aside>}
          {(step.preview || !targetState.modal) && <div className="guidance-row guidance-tools">
            {step.preview && <button onClick={() => setPreview(!preview)}><CircleHelp size={14} />{preview ? "Hide preview" : "Preview"}</button>}
            {!targetState.target && !targetState.modal && <button onClick={() => { navigate(routeFor(step.route)); targetState.retry(); }}>Find control / retry</button>}
            {!targetState.modal && <button onClick={() => setCollapsed(true)}>Minimize</button>}
          </div>}
          <div className="guidance-row guidance-controls"><Button size="sm" variant="outline" disabled={index === 0} onClick={previous}><ArrowLeft size={14} />Previous</Button><Button size="sm" disabled={!ready || actionState === "pending"} onClick={() => advance(outcome === "completed" ? "completed" : preview ? "previewed" : "completed")}>{index === activeTour.steps.length - 1 ? "Finish" : "Next"}<ArrowRight size={14} /></Button></div>
          <div className="guidance-row guidance-tools"><button onClick={() => advance("skipped")}>Skip step</button><button onClick={() => pause("skipped")}>Skip tour</button></div>
        </>}
      </section>
    </Coach>}
    <Dialog open={Boolean(finished)} onOpenChange={(open) => { if (!open) setFinished(null); }}><DialogContent data-guidance-modal="complete" className="guidance-modal" data-testid="guidance-complete"><DialogHeader><DialogTitle>Walkthrough finished</DialogTitle><DialogDescription>Completed actions are saved separately from previews and skipped steps. You can revisit any workflow from Product Tour.</DialogDescription></DialogHeader><Button onClick={() => { setFinished(null); setCatalogOpen(true); }}>Choose another tour</Button><Button variant="outline" onClick={() => setFinished(null)}>Back to my workspace</Button>{demo && <Button variant="outline" onClick={() => { setFinished(null); navigate("/demo/complete"); }}>Explore options for your team</Button>}</DialogContent></Dialog>
  </>;
}

function Coach({ target, modal, demo, collapsed, children }: { target: HTMLElement | null; modal: HTMLElement | null; demo: boolean; collapsed: boolean; children: React.ReactNode }) {
  const element = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: "hidden" });
  const [docked, setDocked] = useState(false);
  useLayoutEffect(() => { setDocked(false); }, [target, host]);
  useLayoutEffect(() => {
    if (!modal) { setHost(null); return; }
    const slot = document.createElement("div");
    slot.className = "guidance-dialog-slot";
    modal.prepend(slot); setHost(slot);
    return () => { slot.remove(); };
  }, [modal]);
  useEffect(() => {
    if (!target || modal) return;
    target.setAttribute("data-guidance-highlight", "true");
    target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    return () => target.removeAttribute("data-guidance-highlight");
  }, [target, modal]);
  useLayoutEffect(() => {
    if (host) return;
    let frame = 0;
    const measure = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!element.current) return;
        const viewport = window.visualViewport;
        const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
        const rect = target?.getBoundingClientRect() || null;
        const size = element.current.getBoundingClientRect();
        const bottomInset = width < 768 ? (demo ? 170 : 80) : demo ? 85 : 16;
        const placement = placeCoach(rect, size.width, size.height, { width, height, top: viewport?.offsetTop || 0, left: viewport?.offsetLeft || 0, bottomInset });
        setDocked(placement.overlaps);
        setStyle({ left: placement.left, top: placement.top, maxHeight: Math.max(100, height - bottomInset - 24) });
      });
    };
    const observer = new ResizeObserver(measure);
    if (element.current) observer.observe(element.current);
    if (target) observer.observe(target);
    window.addEventListener("scroll", measure, true); window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure); window.visualViewport?.addEventListener("scroll", measure);
    measure();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("scroll", measure, true); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("scroll", measure); };
  }, [target, host, demo, collapsed]);
  if (host) return createPortal(<div className="guidance-inline">{children}</div>, host);
  // A large form/board needs its whole viewport: place guidance in document flow, not over its controls.
  if (docked && target && !modal) return createPortal(<div className="guidance-in-flow">{children}</div>, document.querySelector('[data-guidance="dock-slot"]') || target.parentElement || document.body);
  return createPortal(<div className="guidance-floating" ref={element} style={style}>{children}</div>, document.body);
}
