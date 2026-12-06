// The Planora app frame around every signed-in CRM route:
// page background → rounded frame → [violet band | top bar + page].
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AppRail } from "./AppRail";
import { PageStage } from "./PageStage";
import { WorkspaceNavigationProvider } from "./WorkspaceNavigation";
import { WorkspaceTopBar } from "./WorkspaceTopBar";

interface WorkspaceShellProps {
  children: ReactNode;
  /** Route used for page styling hooks; demo URLs pass their workspace path (`/demo/leads` → `/leads`). */
  routePath?: string;
  onOpenSearch: () => void;
  onCreate: () => void;
  onSave: () => void;
  onExport: () => void;
}

export function WorkspaceShell({ children, routePath, onOpenSearch, onCreate, onSave, onExport }: WorkspaceShellProps) {
  const location = useLocation();
  return (
    <WorkspaceNavigationProvider>
      <div className="pl-app">
        <div className="pl-shell">
          <AppRail />
          {/* zodo-crm-v2 keeps the roofing page stylesheets (scoped to it) applying inside the shell. */}
          <div className="pl-content zodo-crm-v2" data-crm-route={routePath ?? location.pathname} data-testid="crm-reference-workspace">
            <WorkspaceTopBar onOpenSearch={onOpenSearch} onCreate={onCreate} onSave={onSave} onExport={onExport} />
            <div data-guidance="dock-slot" />
            <main className="pl-main">
              <PageStage path={location.pathname}>{children}</PageStage>
            </main>
          </div>
        </div>
      </div>
    </WorkspaceNavigationProvider>
  );
}
