import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

const SCRIPT_ID = "zodo-landing-analytics";

export function LandingAnalyticsBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isLandingPage = pathname === "/";
  const needsFreshDocument = !isLandingPage && Boolean(document.getElementById(SCRIPT_ID));

  useEffect(() => {
    if (needsFreshDocument) {
      // The supplied tracker has no teardown API. Do not render another route
      // into its document, where session recording could capture private data.
      window.location.replace(window.location.href);
      return;
    }
    if (!isLandingPage || document.getElementById(SCRIPT_ID)) return;

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = "https://salesapi.zodo.ca/api/v1/public/website-analytics/tracker.js";
    script.dataset.trackingKey = "ys_mLkB5g4k_J7g3f1_z74mf0Cy";
    document.head.appendChild(script);
    // Keep the marker until document navigation; removing the tag would not
    // stop the tracker's event listeners, timers, or recording observer.
  }, [isLandingPage, needsFreshDocument]);

  return needsFreshDocument ? null : children;
}
