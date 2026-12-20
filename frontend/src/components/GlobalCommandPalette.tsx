import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  CheckSquare,
  FileStack,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Mail,
  MessageSquare,
  PanelLeft,
  Plus,
  Receipt,
  Settings,
  Sparkles,
  Upload,
  Download,
  UserPlus,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import api from "@/lib/axios";
import { extractApiArray } from "@/types/api";

type RecordHit = { id: string; label: string; detail: string; icon: LucideIcon; section: string; to: string };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Leads, clients and jobs matching the typed text (each list is optional: 403s are skipped). */
async function searchRecords(query: string): Promise<RecordHit[]> {
  const params = { search: query, limit: 5 };
  // The lead search matches one name field at a time, so "First Last" finds
  // nothing; for a multi-word query also search by the longest word and keep
  // the leads whose full name contains the whole query.
  const words = query.trim().split(/\s+/).filter(Boolean);
  const longestWord = words.length > 1 ? [...words].sort((a, b) => b.length - a.length)[0] : "";
  const [leads, clients, projects, leadsByWord] = await Promise.allSettled([
    api.get("/leads", { params }),
    api.get("/clients", { params }),
    api.get("/projects", { params }),
    longestWord ? api.get("/leads", { params: { search: longestWord, limit: 25 } }) : Promise.reject(new Error("single word")),
  ]);
  const hits: RecordHit[] = [];
  const leadName = (row: Record<string, unknown>) =>
    text(row.fullName) || [text(row.firstName), text(row.lastName)].filter(Boolean).join(" ") || text(row.companyName);
  const leadRows = leads.status === "fulfilled" ? extractApiArray<Record<string, unknown>>(leads.value.data) : [];
  if (leadsByWord.status === "fulfilled") {
    const wanted = query.trim().toLowerCase().replace(/\s+/g, " ");
    for (const row of extractApiArray<Record<string, unknown>>(leadsByWord.value.data)) {
      const full = leadName(row).toLowerCase().replace(/\s+/g, " ");
      if (full.includes(wanted) && !leadRows.some((existing) => existing.id === row.id)) leadRows.push(row);
    }
  }
  for (const row of leadRows.slice(0, 5)) {
    const name = leadName(row);
    if (row.id && name) hits.push({ id: `lead-${row.id}`, label: name, detail: text(row.email) || text(row.phone), icon: UserPlus, section: "Leads", to: `/leads/${row.id}` });
  }
  if (clients.status === "fulfilled") {
    for (const row of extractApiArray<Record<string, unknown>>(clients.value.data)) {
      const name = text(row.clientName) || text(row.companyName);
      if (row.id && name) hits.push({ id: `client-${row.id}`, label: name, detail: text(row.primaryEmail) || text(row.city), icon: Users, section: "Clients", to: `/client-list/${row.id}` });
    }
  }
  if (projects.status === "fulfilled") {
    for (const row of extractApiArray<Record<string, unknown>>(projects.value.data)) {
      const name = text(row.name);
      if (row.id && name) hits.push({ id: `job-${row.id}`, label: name, detail: text(row.projectCode) || text(row.jobSiteAddress), icon: FolderKanban, section: "Jobs", to: `/projects/${row.id}` });
    }
  }
  return hits;
}

type PaletteAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  section: string;
  keywords?: string[];
  shortcut?: string;
  action: () => void;
};

interface GlobalCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: () => void;
  onExport: () => void;
  onImport: () => void;
  onOpenHelp: () => void;
  onOpenAi: () => void;
  onToggleSidebar: () => void;
}

export function GlobalCommandPalette({
  open,
  onOpenChange,
  onCreate,
  onExport,
  onImport,
  onOpenHelp,
  onOpenAi,
  onToggleSidebar,
}: GlobalCommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<RecordHit[]>([]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setRecords([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchRecords(term)
        .then((hits) => { if (!cancelled) setRecords(hits); })
        .catch(() => { if (!cancelled) setRecords([]); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  const items = useMemo<PaletteAction[]>(
    () => [
      {
        id: "nav-dashboard",
        label: "Go to Dashboard",
        icon: LayoutDashboard,
        section: "Navigate",
        keywords: ["home overview dashboard"],
        action: () => navigate("/dashboard"),
      },
      {
        id: "nav-leads",
        label: "Go to Leads",
        icon: UserPlus,
        section: "Navigate",
        keywords: ["crm leads all leads pipeline"],
        action: () => navigate("/leads"),
      },
      {
        id: "nav-clients",
        label: "Go to Client List",
        icon: Users,
        section: "Navigate",
        keywords: ["clients client list directory"],
        action: () => navigate("/client-list"),
      },
      {
        id: "nav-jobs",
        label: "Go to Jobs",
        icon: FolderKanban,
        section: "Navigate",
        keywords: ["projects jobs kanban"],
        action: () => navigate("/projects"),
      },
      {
        id: "nav-calendar",
        label: "Go to Calendar",
        icon: Calendar,
        section: "Navigate",
        keywords: ["events meetings calendar"],
        action: () => navigate("/calendar"),
      },
      {
        id: "nav-tasks",
        label: "Go to Tasks",
        icon: CheckSquare,
        section: "Navigate",
        keywords: ["tasks todos follow up"],
        action: () => navigate("/tasks"),
      },
      {
        id: "nav-invoices",
        label: "Go to Invoices",
        icon: Receipt,
        section: "Navigate",
        keywords: ["finance invoices billing"],
        action: () => navigate("/invoice"),
      },
      {
        id: "nav-quotes",
        label: "Go to Quotes",
        icon: FileStack,
        section: "Navigate",
        keywords: ["quotes estimates proposals"],
        action: () => navigate("/quotes"),
      },
      {
        id: "nav-letterbox",
        label: "Go to Zodo Mail",
        icon: Mail,
        section: "Navigate",
        keywords: ["email mailbox zodo mail letter box"],
        action: () => navigate("/letterbox"),
      },
      {
        id: "nav-chats",
        label: "Go to Chats",
        icon: MessageSquare,
        section: "Navigate",
        keywords: ["chat employee messaging"],
        action: () => navigate("/chats"),
      },
      {
        id: "nav-settings",
        label: "Go to Settings",
        icon: Settings,
        section: "Navigate",
        keywords: ["settings preferences email security"],
        action: () => navigate("/settings"),
      },
      {
        id: "nav-estimator",
        label: "Go to AI Roof Estimator",
        icon: Zap,
        section: "Navigate",
        keywords: ["roof estimator ai eagleview"],
        action: () => navigate("/roof-estimator"),
      },
      {
        id: "action-create",
        label: "Create New Item",
        icon: Plus,
        section: "Actions",
        shortcut: "⌘N",
        keywords: ["new create add"],
        action: onCreate,
      },
      {
        id: "action-export",
        label: "Export Current Data",
        icon: Download,
        section: "Actions",
        shortcut: "⌘⇧E",
        keywords: ["export download csv report"],
        action: onExport,
      },
      {
        id: "action-import",
        label: "Import Data",
        icon: Upload,
        section: "Actions",
        shortcut: "⌘⇧I",
        keywords: ["import upload csv"],
        action: onImport,
      },
      {
        id: "action-help",
        label: "Open Help Center",
        icon: HelpCircle,
        section: "Actions",
        shortcut: "⌘/",
        keywords: ["help support shortcuts docs"],
        action: onOpenHelp,
      },
      {
        id: "action-ai",
        label: "Open AI Assistant",
        icon: Sparkles,
        section: "Actions",
        shortcut: "⌘⇧A",
        keywords: ["ai assistant ask zodo copilot"],
        action: onOpenAi,
      },
      {
        id: "action-sidebar",
        label: "Toggle Sidebar",
        icon: PanelLeft,
        section: "Actions",
        shortcut: "⌘B",
        keywords: ["sidebar collapse expand navigation"],
        action: onToggleSidebar,
      },
    ],
    [navigate, onCreate, onExport, onImport, onOpenAi, onOpenHelp, onToggleSidebar]
  );

  const grouped = useMemo(() => {
    return items.reduce<Record<string, PaletteAction[]>>((acc, item) => {
      acc[item.section] = acc[item.section] || [];
      acc[item.section].push(item);
      return acc;
    }, {});
  }, [items]);

  const handleSelect = (action: () => void) => {
    onOpenChange(false);
    window.setTimeout(() => action(), 0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-guidance="search-dialog" className="overflow-hidden border border-[rgba(15,23,42,0.06)] bg-card p-0 card-shadow sm:max-w-2xl">
        <DialogTitle className="sr-only">Global search and command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search pages, create items, and run global CRM actions with the keyboard.
        </DialogDescription>
        <Command className="bg-card">
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search leads, clients, jobs, pages and actions..." />
          <CommandList className="max-h-[460px]">
            <CommandEmpty>No matching records, pages or actions found.</CommandEmpty>

            {["Leads", "Clients", "Jobs"].map((section) => {
              const hits = records.filter((hit) => hit.section === section);
              if (!hits.length) return null;
              return (
                <CommandGroup key={section} heading={section}>
                  {hits.map((hit) => (
                    <CommandItem
                      key={hit.id}
                      // The server already matched these; keep the typed text in the value so the list filter keeps them.
                      value={`${hit.label} ${hit.detail} ${query} ${hit.id}`}
                      onSelect={() => handleSelect(() => navigate(hit.to))}
                      className="rounded-md px-3 py-3"
                    >
                      <hit.icon className="mr-3 h-4 w-4 text-primary" />
                      <span className="text-sm text-foreground">{hit.label}</span>
                      {hit.detail ? <span className="ml-2 truncate text-xs text-muted-foreground">{hit.detail}</span> : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
            {records.length ? <CommandSeparator /> : null}

            {Object.entries(grouped).map(([section, sectionItems], sectionIndex) => (
              <div key={section}>
                {sectionIndex > 0 ? <CommandSeparator /> : null}
                <CommandGroup heading={section}>
                  {sectionItems.map((item) => (
                    <CommandItem
                      key={item.id}
                      value={`${item.label} ${item.keywords?.join(" ") || ""}`}
                      onSelect={() => handleSelect(item.action)}
                      className="rounded-md px-3 py-3"
                    >
                      <item.icon className="mr-3 h-4 w-4 text-primary" />
                      <span className="text-sm text-foreground">{item.label}</span>
                      {item.shortcut ? <CommandShortcut>{item.shortcut}</CommandShortcut> : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export default GlobalCommandPalette;
