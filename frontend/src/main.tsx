import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./styles/brand.css";
import "./index.css";
import "./styles/zform-system.css";
import "./styles/planora/tokens.css";
import "./styles/planora/shell.css";
import "./styles/planora/blocks.css";
import "./styles/planora/tpl/index.css";
import "./styles/planora/forms.css";
import "./styles/planora/roofing-shell.css";
import { initializeUserLocalization } from "@/lib/user-localization";
import { installDemoFetchGuard } from "@/features/demo/demo-safety";
import { applyAppearancePrefs } from "@/lib/appearance-prefs";

const activateFontStylesheet = () => {
  const fontStylesheet = document.getElementById("zodo-font-stylesheet") as HTMLLinkElement | null;
  if (!fontStylesheet) return;

  window.requestAnimationFrame(() => {
    fontStylesheet.rel = "stylesheet";
    fontStylesheet.removeAttribute("as");
  });
};

activateFontStylesheet();
installDemoFetchGuard();
initializeUserLocalization();
applyAppearancePrefs();

// WhatsApp is not available yet; drop the browser-only fake connections an earlier build saved.
try { window.localStorage.removeItem("zodo.whatsapp.integrations.v1"); } catch { /* storage blocked */ }

const CURRENT_ENTRY_PATH = new URL(import.meta.url).pathname;
// The page itself just loaded the newest build, so the first check waits a full
// interval; returning to the tab also checks.
const BUILD_CHECK_INTERVAL_MS = 5 * 60_000;

const extractLatestEntryPath = (html: string): string | null => {
  const matches = html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/gi);
  for (const match of matches) {
    const src = match[1] || "";
    if (src.startsWith("/@vite/") || src.startsWith("/src/")) {
      continue;
    }
    return src;
  }
  return null;
};

const startBuildVersionWatcher = () => {
  if (typeof window === "undefined") return;

  let checking = false;

  const checkForNewBuild = async () => {
    if (checking) return;
    checking = true;

    try {
      const response = await fetch("/", { cache: "no-store", credentials: "same-origin" });
      const html = await response.text();
      const latestEntryPath = extractLatestEntryPath(html);

      if (latestEntryPath && latestEntryPath !== CURRENT_ENTRY_PATH) {
        window.location.reload();
      }
    } catch {
      // Non-blocking: if the version check fails we keep the current app running.
    } finally {
      checking = false;
    }
  };

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void checkForNewBuild();
    }
  }, BUILD_CHECK_INTERVAL_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkForNewBuild();
    }
  });

  window.addEventListener("beforeunload", () => {
    window.clearInterval(intervalId);
  });
};

startBuildVersionWatcher();

createRoot(document.getElementById("root")!).render(<App />);
