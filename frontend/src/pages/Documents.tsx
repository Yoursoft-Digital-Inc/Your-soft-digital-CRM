// src/pages/Documents.tsx
// Roofing document library on the Planora template: Contacts-style KPI strip,
// quick-access category cards, a toolbar + table / card grid inside one
// template card, and the template empty state with roofing artwork.
import { useState, useMemo, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  FileText, Upload, File, FileSpreadsheet, FileImage,
  FileVideo, FileArchive, Download, Share2, Link2, Trash2, Globe, Lock,
  type LucideIcon,
} from "lucide-react";
import { Card, Checkbox as TplCheckbox, Menu, SearchInput, Segmented, Select as TplSelect } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Icon, TplKpis, TplPage, cx } from "./field/TplPage";
import { houseFor } from "./dashboard/Roofing";
import "./documents-planora.css";

// ============================================
// TYPES
// ============================================
interface Document {
  id: string; name: string; type: "pdf" | "doc" | "spreadsheet" | "image" | "video" | "archive" | "other";
  size: number; category: string; tags: string[];
  uploadedBy: string; uploadedAt: string; updatedAt: string;
  starred: boolean; shared: boolean; version: number;
  description?: string; linkedEntity?: { type: string; name: string };
}

interface Folder {
  id: string; name: string; icon: string; tone: string;
}

// ============================================
// CONSTANTS & MOCK DATA
// ============================================
const now = new Date();
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

/** Dialog glyphs (rendered outside the template scope, so shadcn tokens). */
const fileIcons: Record<string, { icon: LucideIcon; tone: string }> = {
  pdf: { icon: FileText, tone: "text-destructive bg-destructive/10" },
  doc: { icon: FileText, tone: "text-primary bg-primary/10" },
  spreadsheet: { icon: FileSpreadsheet, tone: "text-success bg-success/10" },
  image: { icon: FileImage, tone: "text-primary bg-primary/10" },
  video: { icon: FileVideo, tone: "text-warning bg-warning/10" },
  archive: { icon: FileArchive, tone: "text-muted-foreground bg-muted" },
  other: { icon: File, tone: "text-muted-foreground bg-muted" },
};

/** Template glyph + tone per type (inside the template scope, tokens only). */
const typeGlyph: Record<Document["type"], { icon: string; tone: string; label: string }> = {
  pdf: { icon: "file", tone: "var(--red)", label: "PDF" },
  doc: { icon: "file", tone: "var(--blue)", label: "Document" },
  spreadsheet: { icon: "grid", tone: "var(--green)", label: "Spreadsheet" },
  image: { icon: "image", tone: "var(--accent)", label: "Image" },
  video: { icon: "video", tone: "var(--pink)", label: "Video" },
  archive: { icon: "archive", tone: "var(--amber)", label: "Archive" },
  other: { icon: "paperclip", tone: "var(--muted)", label: "File" },
};

const mockFolders: Folder[] = [
  { id: "f1", name: "Contracts", icon: "file", tone: "var(--accent)" },
  { id: "f2", name: "Estimates", icon: "receipt", tone: "var(--amber)" },
  { id: "f3", name: "Inspection Reports", icon: "shield", tone: "var(--blue)" },
  { id: "f4", name: "Site Photos", icon: "image", tone: "var(--teal)" },
  { id: "f5", name: "Insurance Claims", icon: "briefcase", tone: "var(--pink)" },
  { id: "f6", name: "Invoices", icon: "dollar", tone: "var(--green)" },
  { id: "f7", name: "Templates", icon: "layers", tone: "var(--muted)" },
];

const mockDocuments: Document[] = [
  { id: "d1", name: "Roof Replacement Contract - Johnson Residence.pdf", type: "pdf", size: 2450000, category: "Contracts",
    tags: ["contract", "signed"], uploadedBy: "Admin", uploadedAt: daysAgo(2), updatedAt: daysAgo(1),
    starred: true, shared: true, version: 3, description: "Signed full tear-off and architectural shingle replacement agreement.",
    linkedEntity: { type: "Job", name: "Johnson Residence" } },
  { id: "d2", name: "Material Takeoff - Northview Plaza.xlsx", type: "spreadsheet", size: 1240000, category: "Estimates",
    tags: ["takeoff", "commercial"], uploadedBy: "Ava Thompson", uploadedAt: daysAgo(5), updatedAt: daysAgo(3),
    starred: true, shared: false, version: 2, description: "TPO membrane, insulation and flashing quantities for the flat roof.",
    linkedEntity: { type: "Job", name: "Northview Plaza" } },
  { id: "d3", name: "Storm Damage Inspection - Wilson Property.pdf", type: "pdf", size: 3890000, category: "Inspection Reports",
    tags: ["inspection", "hail"], uploadedBy: "Marcus Reed", uploadedAt: daysAgo(7), updatedAt: daysAgo(7),
    starred: false, shared: true, version: 1, linkedEntity: { type: "Job", name: "Wilson Property" } },
  { id: "d4", name: "Northview Plaza Site Photos.zip", type: "archive", size: 28000000, category: "Site Photos",
    tags: ["photos", "before"], uploadedBy: "Crew A", uploadedAt: daysAgo(4), updatedAt: daysAgo(4),
    starred: false, shared: true, version: 1, linkedEntity: { type: "Job", name: "Northview Plaza" } },
  { id: "d5", name: "Hail Claim Supplement - Patel Family Homes.pdf", type: "pdf", size: 1560000, category: "Insurance Claims",
    tags: ["claim", "supplement"], uploadedBy: "Admin", uploadedAt: daysAgo(6), updatedAt: daysAgo(5),
    starred: false, shared: false, version: 2, description: "Supplement for drip edge, ice & water shield and code upgrades.",
    linkedEntity: { type: "Claim", name: "Patel Family Homes" } },
  { id: "d6", name: "Drone Roof Survey - Johnson Residence.mp4", type: "video", size: 45000000, category: "Site Photos",
    tags: ["drone", "survey"], uploadedBy: "Marcus Reed", uploadedAt: daysAgo(3), updatedAt: daysAgo(3),
    starred: false, shared: true, version: 1, linkedEntity: { type: "Job", name: "Johnson Residence" } },
  { id: "d7", name: "Final Invoice - Patel Family Homes.pdf", type: "pdf", size: 980000, category: "Invoices",
    tags: ["invoice", "paid"], uploadedBy: "Admin", uploadedAt: daysAgo(8), updatedAt: daysAgo(6),
    starred: false, shared: false, version: 1, linkedEntity: { type: "Client", name: "Patel Family Homes" } },
  { id: "d8", name: "Architectural Shingle Estimate - Chen Properties.pdf", type: "pdf", size: 860000, category: "Estimates",
    tags: ["estimate", "residential"], uploadedBy: "Ava Thompson", uploadedAt: daysAgo(20), updatedAt: daysAgo(20),
    starred: false, shared: false, version: 1, linkedEntity: { type: "Job", name: "Chen Properties" } },
  { id: "d9", name: "Back Slope Damage Photo.jpg", type: "image", size: 3400000, category: "Site Photos",
    tags: ["photo", "damage"], uploadedBy: "Crew A", uploadedAt: daysAgo(4), updatedAt: daysAgo(4),
    starred: false, shared: true, version: 1, linkedEntity: { type: "Job", name: "Johnson Residence" } },
  { id: "d10", name: "Workmanship Warranty Template.docx", type: "doc", size: 320000, category: "Templates",
    tags: ["warranty", "template"], uploadedBy: "Office", uploadedAt: daysAgo(40), updatedAt: daysAgo(35),
    starred: true, shared: false, version: 2 },
];

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(1)} GB`;
};

const formatDate = (d: string) => new Date(d).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
const timeAgo = (d: string) => {
  const diff = (now.getTime() - new Date(d).getTime()) / 86400000;
  if (diff < 1) return "Today";
  if (diff < 2) return "Yesterday";
  return `${Math.floor(diff)}d ago`;
};

const folderTone = (category: string) => mockFolders.find((f) => f.name === category)?.tone ?? "var(--muted)";

// ============================================
// MAIN COMPONENT
// ============================================
const DocumentsPage = () => {
  const { toast } = useToast();
  const [documents, setDocuments] = useState(mockDocuments);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [currentDoc, setCurrentDoc] = useState<Document | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  // Upload form
  const [uploadForm, setUploadForm] = useState({ name: "", description: "", category: "Contracts", tags: "" });

  // Stats
  const stats = useMemo(() => ({
    totalFiles: documents.length,
    totalSize: documents.reduce((s, d) => s + d.size, 0),
    sharedFiles: documents.filter(d => d.shared).length,
    starredFiles: documents.filter(d => d.starred).length,
  }), [documents]);

  // Job folders: every job with linked paperwork, shown with its house.
  const jobNames = useMemo(
    () => Array.from(new Set(documents.filter((d) => d.linkedEntity?.type === "Job").map((d) => d.linkedEntity!.name))),
    [documents],
  );
  const houseOf = (doc: Document) => {
    const index = doc.linkedEntity ? jobNames.indexOf(doc.linkedEntity.name) : -1;
    return index >= 0 ? houseFor(index) : null;
  };

  // AI insights
  const aiInsights = useMemo(() => {
    const insights: { icon: string; text: string; tone: string }[] = [];
    const largeFiles = documents.filter(d => d.size > 10000000).length;
    if (largeFiles > 0) insights.push({ icon: "archive", text: `${largeFiles} large file${largeFiles > 1 ? 's' : ''} (>10MB) — consider archiving.`, tone: "var(--blue)" });
    const oldFiles = documents.filter(d => (now.getTime() - new Date(d.updatedAt).getTime()) > 2592000000).length;
    if (oldFiles > 0) insights.push({ icon: "clock", text: `${oldFiles} file${oldFiles > 1 ? 's' : ''} not updated in 30+ days.`, tone: "var(--amber)" });
    const contractCount = documents.filter(d => d.category === "Contracts").length;
    if (contractCount > 0) insights.push({ icon: "file", text: `${contractCount} active contract${contractCount > 1 ? 's' : ''} on file.`, tone: "var(--green)" });
    return insights;
  }, [documents]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    documents.forEach((d) => { counts[d.category] = (counts[d.category] || 0) + 1; });
    return counts;
  }, [documents]);

  // Filtered
  const filtered = useMemo(() => {
    let result = [...documents];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(d => d.name.toLowerCase().includes(q) || d.tags.some(t => t.includes(q)));
    }
    if (categoryFilter !== "all") result = result.filter(d => d.category === categoryFilter);
    if (typeFilter !== "all") result = result.filter(d => d.type === typeFilter);
    return result;
  }, [documents, searchQuery, categoryFilter, typeFilter]);

  // Handlers
  const handleUpload = () => {
    const newDoc: Document = {
      id: `d-${Date.now()}`, name: uploadForm.name || "Untitled Document", type: "pdf",
      size: Math.floor(Math.random() * 5000000) + 500000, category: uploadForm.category,
      tags: uploadForm.tags.split(",").map(t => t.trim()).filter(Boolean),
      uploadedBy: "Admin", uploadedAt: now.toISOString(), updatedAt: now.toISOString(),
      starred: false, shared: false, version: 1, description: uploadForm.description,
    };
    setDocuments(prev => [newDoc, ...prev]);
    setIsUploadOpen(false);
    setUploadForm({ name: "", description: "", category: "Contracts", tags: "" });
    toast({ title: "Document Uploaded", description: `${newDoc.name} has been uploaded.` });
  };

  const toggleStar = (id: string) => setDocuments(prev => prev.map(d => d.id === id ? { ...d, starred: !d.starred } : d));
  const toggleShare = (id: string) => {
    setDocuments(prev => prev.map(d => d.id === id ? { ...d, shared: !d.shared } : d));
    toast({ title: "Sharing Updated" });
  };
  const handleDelete = () => {
    if (!deleteId) return;
    setDocuments(prev => prev.filter(d => d.id !== deleteId));
    setSelectedIds(prev => { const next = new Set(prev); next.delete(deleteId); return next; });
    setDeleteId(null); setIsDetailOpen(false);
    toast({ title: "Document Deleted" });
  };
  const bulkDelete = () => {
    setDocuments(prev => prev.filter(d => !selectedIds.has(d.id)));
    toast({ title: `${selectedIds.size} documents deleted` });
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
  };
  const handleDownload = (doc: Document) => toast({ title: "Downloading", description: `${doc.name} download started.` });
  const handleCopyLink = (doc: Document) => {
    navigator.clipboard?.writeText(`${window.location.origin}/documents/${doc.id}`);
    toast({ title: "Link Copied" });
  };
  const openDetail = (doc: Document) => { setCurrentDoc(doc); setIsDetailOpen(true); };
  const toggleSelected = (id: string, checked: boolean) => {
    const nextIds = new Set(selectedIds);
    if (checked) nextIds.add(id);
    else nextIds.delete(id);
    setSelectedIds(nextIds);
  };

  const allCategories = ["all", ...Array.from(new Set(mockDocuments.map(d => d.category)))];
  const allOn = filtered.length > 0 && filtered.every((d) => selectedIds.has(d.id));
  const someOn = selectedIds.size > 0;

  const docMenu = (doc: Document) => [
    { label: "View Details", icon: "eye", run: () => openDetail(doc) },
    { label: "Download", icon: "download", run: () => handleDownload(doc) },
    { label: "Copy Link", icon: "link", run: () => handleCopyLink(doc) },
    { label: doc.shared ? "Unshare" : "Share", icon: "share", run: () => toggleShare(doc.id) },
    "divider",
    { label: "Delete", icon: "trash", tone: "danger", run: () => setDeleteId(doc.id) },
  ];

  return (
    <>
      <TplPage
        page="/documents"
        title="Documents"
        sub={`${stats.totalFiles} files · ${formatFileSize(stats.totalSize)} total — contracts, estimates, inspection reports and site photos for every job.`}
        eyebrow="Jobs"
        className="dcx-page"
        actions={<>
          <button type="button" className="btn outline"
            onClick={() => { setDocuments([...mockDocuments]); toast({ title: "Refreshed" }); }}>
            <Icon name="refresh" size={17} />Refresh
          </button>
          <button type="button" className="btn accent" onClick={() => setIsUploadOpen(true)}>
            <Icon name="upload" size={17} />Upload
          </button>
        </>}
      >
        <TplKpis tiles={[
          { id: "total", label: "Total Files", value: stats.totalFiles, icon: "file", note: "in the document library" },
          { id: "storage", label: "Storage Used", value: formatFileSize(stats.totalSize), icon: "layers", tone: "var(--blue)", note: "across all jobs" },
          { id: "shared", label: "Shared Files", value: stats.sharedFiles, icon: "share", tone: "var(--green)", note: "with homeowners & adjusters" },
          { id: "starred", label: "Starred", value: stats.starredFiles, icon: "star", tone: "var(--amber)", note: "marked important" },
        ]} />

        {/* AI Insights */}
        {aiInsights.length > 0 && (
          <div className="dcx-insights">
            <span className="dcx-ai-tag"><Icon name="sparkle" size={13} />AI Insights</span>
            <div className="dcx-insight-row">
              {aiInsights.map((ins, i) => (
                <div key={i} className="dcx-insight rv" style={{ "--i": i, "--it": ins.tone } as CSSProperties}>
                  <span className="dcx-insight-ic"><Icon name={ins.icon} size={16} /></span>
                  <p>{ins.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Folders Quick Access */}
        <Card className="dcx-folders" d={380}>
          <div className="dcx-sec">
            <h2>Quick Access Folders</h2>
            {categoryFilter !== "all" ? (
              <button type="button" className="link-btn" onClick={() => setCategoryFilter("all")}>Show all</button>
            ) : null}
          </div>
          <div className="dcx-folder-row">
            {mockFolders.map((folder, i) => (
              <button
                key={folder.id}
                type="button"
                className={cx("dcx-folder rv", categoryFilter === folder.name && "on")}
                style={{ "--i": i, "--ft": folder.tone } as CSSProperties}
                aria-pressed={categoryFilter === folder.name}
                onClick={() => setCategoryFilter(categoryFilter === folder.name ? "all" : folder.name)}
              >
                <span className="dcx-folder-ic"><Icon name={folder.icon} size={18} /></span>
                <strong>{folder.name}</strong>
                <small>{folderCounts[folder.name] || 0} files</small>
              </button>
            ))}
          </div>
        </Card>

        {/* Library */}
        <Card className="dcx-library" d={460}>
          <div className="toolbar dcx-toolbar">
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search documents..." />
            <span className="grow" />
            <TplSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              icon="filter"
              label="Category"
              options={allCategories.map((c) => ({ value: c, label: c === "all" ? "All Categories" : c }))}
            />
            <TplSelect
              value={typeFilter}
              onChange={setTypeFilter}
              label="Type"
              align="end"
              options={[
                { value: "all", label: "All Types" },
                { value: "pdf", label: "PDF" },
                { value: "doc", label: "Documents" },
                { value: "spreadsheet", label: "Spreadsheets" },
                { value: "image", label: "Images" },
                { value: "video", label: "Videos" },
                { value: "archive", label: "Archives" },
              ]}
            />
            <Segmented
              iconOnly
              size="sm"
              label="Document layout"
              value={viewMode}
              onChange={(value: string) => setViewMode(value as "list" | "grid")}
              items={[{ value: "list", label: "List view", icon: "list" }, { value: "grid", label: "Grid view", icon: "grid" }]}
            />
          </div>

          {/* Bulk */}
          {someOn ? (
            <div className="bulkbar dcx-bulk">
              <TplCheckbox checked mixed={!allOn} onChange={() => setSelectedIds(new Set())} label="Clear selection" />
              <span className="grow">{selectedIds.size} selected</span>
              <button type="button" className="btn sm outline" onClick={() => { selectedIds.forEach(id => { const doc = documents.find(d => d.id === id); if (doc) handleDownload(doc); }); setSelectedIds(new Set()); }}>
                <Icon name="download" size={15} />Download
              </button>
              <button type="button" className="btn sm danger" onClick={() => setBulkDeleteOpen(true)}>
                <Icon name="trash" size={15} />Delete
              </button>
              <button type="button" className="btn sm ghost" onClick={() => setSelectedIds(new Set())}>Clear</button>
            </div>
          ) : null}

          {/* Content */}
          {filtered.length === 0 ? (
            <div className="empty dcx-empty">
              <Illustration name="estimateSheet" className="dcx-empty-art" />
              <strong>No documents found</strong>
              <p>Upload your first document to get started</p>
              <button type="button" className="btn accent" onClick={() => setIsUploadOpen(true)}>
                <Icon name="upload" size={16} />Upload Document
              </button>
            </div>
          ) : viewMode === "list" ? (
            <div className="table-wrap">
              <table className="table ct-table dcx-table">
                <thead>
                  <tr>
                    <th className="th-check">
                      <TplCheckbox checked={allOn} mixed={!allOn && someOn}
                        onChange={(c: boolean) => setSelectedIds(c ? new Set(filtered.map(d => d.id)) : new Set())}
                        label="Select all documents" />
                    </th>
                    <th>Name</th>
                    <th className="hide-sm">Category</th>
                    <th className="hide-md">Size</th>
                    <th className="hide-sm">Modified</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((doc, i) => {
                    const g = typeGlyph[doc.type] || typeGlyph.other;
                    const house = houseOf(doc);
                    return (
                      <tr key={doc.id} className={cx("click", selectedIds.has(doc.id) && "sel")} style={{ "--i": Math.min(i, 12) } as CSSProperties}
                        onClick={() => openDetail(doc)}>
                        <td>
                          <TplCheckbox checked={selectedIds.has(doc.id)} onChange={(c: boolean) => toggleSelected(doc.id, c)} label={`Select ${doc.name}`} />
                        </td>
                        <td>
                          <div className="person dcx-name">
                            <span className="dcx-thumb" style={{ "--ft": g.tone } as CSSProperties}>
                              <Icon name={g.icon} size={18} />
                            </span>
                            <div>
                              <strong title={doc.name}>{doc.name}</strong>
                              <small>
                                {doc.starred ? <Icon name="star" size={11} className="dcx-starred" /> : null}
                                {doc.shared ? <Icon name="globe" size={11} className="dcx-shared" /> : null}
                                {doc.linkedEntity ? (
                                  <span className="dcx-link">
                                    {house ? <img src={house} alt="" loading="lazy" /> : null}
                                    {doc.linkedEntity.name}
                                  </span>
                                ) : doc.uploadedBy}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td className="hide-sm">
                          <span className="dcx-cat" style={{ "--ct": folderTone(doc.category) } as CSSProperties}>{doc.category}</span>
                        </td>
                        <td className="hide-md dcx-muted">{formatFileSize(doc.size)}</td>
                        <td className="hide-sm dcx-muted">{timeAgo(doc.updatedAt)}</td>
                        <td className="dcx-row-actions" onClick={e => e.stopPropagation()}>
                          <button type="button" className={cx("icon-btn sm dcx-star", doc.starred && "on")}
                            aria-label={doc.starred ? `Unstar ${doc.name}` : `Star ${doc.name}`} onClick={() => toggleStar(doc.id)}>
                            <Icon name="star" size={15} />
                          </button>
                          <button type="button" className="icon-btn sm" aria-label={`Download ${doc.name}`} onClick={() => handleDownload(doc)}>
                            <Icon name="download" size={15} />
                          </button>
                          <Menu items={docMenu(doc)} label={`Actions for ${doc.name}`} size={18} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dcx-grid">
              {filtered.map((doc, i) => {
                const g = typeGlyph[doc.type] || typeGlyph.other;
                const house = houseOf(doc);
                return (
                  <article key={doc.id} className={cx("dcx-card rv", selectedIds.has(doc.id) && "sel")}
                    style={{ "--i": Math.min(i, 10), "--ft": g.tone } as CSSProperties}
                    onClick={() => openDetail(doc)}>
                    <div className={cx("dcx-cover", house && "house")}>
                      {house ? <img src={house} alt="" loading="lazy" /> : <span className="dcx-cover-ic"><Icon name={g.icon} size={28} /></span>}
                      <span className="dcx-ext">{g.label}</span>
                      <span className="dcx-flags">
                        {doc.starred ? <Icon name="star" size={14} className="dcx-starred" /> : null}
                        {doc.shared ? <Icon name="globe" size={14} className="dcx-shared" /> : null}
                      </span>
                      <span className="dcx-check" onClick={(e) => e.stopPropagation()}>
                        <TplCheckbox checked={selectedIds.has(doc.id)} onChange={(c: boolean) => toggleSelected(doc.id, c)} label={`Select ${doc.name}`} />
                      </span>
                    </div>
                    <div className="dcx-card-body">
                      <strong title={doc.name}>{doc.name}</strong>
                      <div className="dcx-card-meta">
                        <span className="dcx-cat" style={{ "--ct": folderTone(doc.category) } as CSSProperties}>{doc.category}</span>
                        <small>{formatFileSize(doc.size)}</small>
                      </div>
                      <div className="dcx-card-foot">
                        <small><Icon name="user" size={12} />{doc.linkedEntity?.name ?? doc.uploadedBy}</small>
                        <small>{timeAgo(doc.updatedAt)}</small>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      </TplPage>

      {/* Upload Dialog */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
          <div className="zf-split">
          <div className="zf-split-main">
          <div className="zf-header">
            <div className="zf-header-icon"><Upload size={20} /></div>
            <DialogHeader className="zf-header-text">
              <DialogTitle className="zf-header-title">Upload Document</DialogTitle>
              <DialogDescription className="zf-header-desc">Add a new document to your CRM.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="zf-body space-y-4">
            {/* Drop zone */}
            <div className="border-2 border-dashed border-border rounded-md p-8 text-center hover:border-primary/40 transition-colors cursor-pointer">
              <Upload size={32} className="text-muted-foreground mx-auto mb-3" />
              <p className="text-sm font-medium text-foreground">Drop files here or click to browse</p>
              <p className="text-xs text-muted-foreground mt-1">Supports PDF, DOCX, XLSX, PNG, JPG, MP4, ZIP</p>
            </div>
            <div><Label className="text-xs text-muted-foreground">Document Name *</Label>
              <Input value={uploadForm.name} onChange={e => setUploadForm(p => ({ ...p, name: e.target.value }))} placeholder="Enter file name" className="mt-1 rounded-md" /></div>
            <div><Label className="text-xs text-muted-foreground">Description</Label>
              <Textarea value={uploadForm.description} onChange={e => setUploadForm(p => ({ ...p, description: e.target.value }))} placeholder="Brief description..." className="mt-1 rounded-md h-20" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label className="text-xs text-muted-foreground">Category</Label>
                <Select value={uploadForm.category} onValueChange={v => setUploadForm(p => ({ ...p, category: v }))}>
                  <SelectTrigger className="mt-1 rounded-md"><SelectValue /></SelectTrigger>
                  <SelectContent>{mockFolders.map(f => <SelectItem key={f.id} value={f.name}>{f.name}</SelectItem>)}</SelectContent>
                </Select></div>
              <div><Label className="text-xs text-muted-foreground">Tags (comma separated)</Label>
                <Input value={uploadForm.tags} onChange={e => setUploadForm(p => ({ ...p, tags: e.target.value }))} placeholder="contract, signed" className="mt-1 rounded-md" /></div>
            </div>
          </div>
          <div className="zf-footer">
            <Button variant="outline" data-zf-secondary onClick={() => setIsUploadOpen(false)}>Cancel</Button>
            <Button onClick={handleUpload} disabled={!uploadForm.name} data-zf-primary><Upload size={16} className="mr-2" />Upload</Button>
          </div>
          </div>
          <FormAside
            variant="upload"
            title="Secure file storage"
            caption="Upload contracts, plans, and photos to one place."
          />
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[550px] p-0 rounded-md overflow-hidden">
          {currentDoc && (() => {
            const fi = fileIcons[currentDoc.type] || fileIcons.other; const FileIcon = fi.icon;
            const house = houseOf(currentDoc);
            return (<>
              <div className="p-6 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
                <div className="flex items-center gap-4">
                  {house ? (
                    <img src={house} alt="" className="w-14 h-14 rounded-md object-contain bg-primary/10 p-1" />
                  ) : (
                    <div className={cn("w-14 h-14 rounded-md flex items-center justify-center", fi.tone)}><FileIcon size={28} /></div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-bold text-foreground truncate">{currentDoc.name}</h2>
                    <div className="flex items-center gap-3 mt-1">
                      <Badge variant="secondary" className="text-xs">{currentDoc.category}</Badge>
                      <span className="text-xs text-muted-foreground">{formatFileSize(currentDoc.size)}</span>
                      <span className="text-xs text-muted-foreground">v{currentDoc.version}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-6 space-y-4">
                {currentDoc.description && <div><p className="text-xs text-muted-foreground mb-1">Description</p><p className="text-sm text-foreground/80">{currentDoc.description}</p></div>}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-xs text-muted-foreground">Uploaded By</p><p className="text-foreground font-medium">{currentDoc.uploadedBy}</p></div>
                  <div><p className="text-xs text-muted-foreground">Upload Date</p><p className="text-foreground">{formatDate(currentDoc.uploadedAt)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Last Modified</p><p className="text-foreground">{formatDate(currentDoc.updatedAt)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Access</p><p className="text-foreground flex items-center gap-1">{currentDoc.shared ? <><Globe size={12} className="text-success" /> Shared</> : <><Lock size={12} className="text-muted-foreground" /> Private</>}</p></div>
                </div>
                {currentDoc.linkedEntity && (
                  <div className="p-3 bg-muted rounded-md"><p className="text-xs text-muted-foreground">Linked To</p>
                    <p className="text-sm text-primary font-medium">{currentDoc.linkedEntity.type}: {currentDoc.linkedEntity.name}</p></div>
                )}
                {currentDoc.tags.length > 0 && (
                  <div><p className="text-xs text-muted-foreground mb-1">Tags</p><div className="flex flex-wrap gap-1">{currentDoc.tags.map(t => <Badge key={t} variant="secondary" className="text-xs rounded-md">#{t}</Badge>)}</div></div>
                )}
                <div className="flex items-center gap-2 pt-2">
                  <Button variant="outline" size="sm" className="rounded-md flex-1" onClick={() => handleDownload(currentDoc)}><Download size={14} className="mr-2" />Download</Button>
                  <Button variant="outline" size="sm" className="rounded-md flex-1" onClick={() => { toggleShare(currentDoc.id); setCurrentDoc(p => p ? { ...p, shared: !p.shared } : null); }}>
                    <Share2 size={14} className="mr-2" />{currentDoc.shared ? "Unshare" : "Share"}
                  </Button>
                  <Button variant="outline" size="sm" className="rounded-md" aria-label="Copy link" onClick={() => handleCopyLink(currentDoc)}><Link2 size={14} /></Button>
                  <Button variant="outline" size="sm" className="rounded-md text-destructive hover:bg-destructive/10" aria-label="Delete document" onClick={() => { setDeleteId(currentDoc.id); setIsDetailOpen(false); }}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            </>); })()}
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className="rounded-md"><AlertDialogHeader><AlertDialogTitle>Delete Document</AlertDialogTitle>
          <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk delete */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent className="rounded-md"><AlertDialogHeader><AlertDialogTitle>Delete {selectedIds.size} document{selectedIds.size === 1 ? "" : "s"}?</AlertDialogTitle>
          <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default DocumentsPage;
