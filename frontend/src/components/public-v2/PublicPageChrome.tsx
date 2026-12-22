// Marketing header and footer around an app page that a signed-out visitor can
// open (Help Center), so they see the public site instead of workspace chrome.
import type { ReactNode } from "react";
import { MarketingNavbar } from "./MarketingNavbar";
import { PublicV2Shell } from "./PublicV2Shell";
import { LandingFooter } from "./LandingSections";

export default function PublicPageChrome({ children }: { children: ReactNode }) {
  return (
    <PublicV2Shell>
      <MarketingNavbar />
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">{children}</div>
      <LandingFooter />
    </PublicV2Shell>
  );
}
