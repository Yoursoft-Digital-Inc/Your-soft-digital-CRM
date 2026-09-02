const FONT_WAIT_TIMEOUT_MS = 1_800;
const LOADER_TRANSITION_MS = 320;

let readyPromise: Promise<void> | null = null;

const waitForNextPaint = () =>
  new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });

const waitForFonts = async () => {
  if (!("fonts" in document)) return;

  await Promise.race([
    document.fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, FONT_WAIT_TIMEOUT_MS)),
  ]);
};

export const markApplicationReady = (): Promise<void> => {
  if (readyPromise) return readyPromise;

  readyPromise = (async () => {
    await waitForFonts();
    await waitForNextPaint();
    await waitForNextPaint();

    const rootElement = document.getElementById("root");
    const loaderElement = document.getElementById("app-bootstrap-loader");

    document.documentElement.dataset.appState = "ready";
    document.body.removeAttribute("aria-busy");
    rootElement?.removeAttribute("aria-hidden");
    window.dispatchEvent(new CustomEvent("zodo:app-ready"));

    if (loaderElement) {
      window.setTimeout(() => loaderElement.remove(), LOADER_TRANSITION_MS);
    }
  })();

  return readyPromise;
};
