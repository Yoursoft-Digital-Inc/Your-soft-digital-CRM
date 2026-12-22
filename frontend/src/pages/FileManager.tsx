// src/pages/FileManager.tsx

import React, { useRef, useState, useCallback, useMemo, useEffect } from "react";
import { canPerformAction } from "@/lib/access-control";
import { useSearchParams } from "react-router-dom";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  Bell,
  Maximize2,
  Star,
  StarOff,
  Search,
  Upload,
  Folder,
  FolderPlus,
  FolderOpen,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileSpreadsheet,
  FileCode,
  FileArchive,
  File,
  Clock,
  Share2,
  Trash2,
  MoreVertical,
  MoreHorizontal,
  LayoutGrid,
  List,
  HardDrive,
  Download,
  Eye,
  Pencil,
  Copy,
  Link2,
  Users,
  Lock,
  Globe,
  ChevronRight,
  ChevronDown,
  Plus,
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Info,
  Filter,
  SortAsc,
  SortDesc,
  Calendar,
  Tag,
  Sparkles,
  Cloud,
  CloudUpload,
  RefreshCw,
  Settings,
  ExternalLink,
  Move,
  FolderInput,
  ArrowLeft,
  ArrowUpRight,
  RotateCcw,
  TrendingUp,
  BarChart3,
  PieChart,
  Zap,
  Shield,
  Activity,
  type LucideIcon,
} from "lucide-react";
import {
  uploadFile as apiUploadFile,
  getFiles,
  getAllFolders,
  getRecentFiles,
  getStarredFiles,
  getTrashedFiles,
  getTrashedFolders,
  getStorageAnalytics,
  toggleFileStar,
  toggleFolderStar,
  deleteFile as apiDeleteFile,
  deleteFolder as apiDeleteFolder,
  downloadFile as apiDownloadFile,
  createFolder as apiCreateFolder,
  renameFile as apiRenameFile,
  renameFolder as apiRenameFolder,
  bulkDeleteFiles,
  restoreFile as apiRestoreFile,
  restoreFolder as apiRestoreFolder,
  permanentDeleteFile as apiPermanentDeleteFile,
  permanentDeleteFolder as apiPermanentDeleteFolder,
  createShareLink as apiCreateShareLink,
  isPreviewable,
  getPreviewType,
  getPreviewUrl,
  fetchFileBlob,
  fetchTextContent,
  type FileResponse,
  type FolderResponse,
  type StorageAnalytics as StorageAnalyticsType,
  moveFile as apiMoveFile,
  getFolderTree,
} from "@/features/files/services/files-service";
import { Card, Checkbox as TplCheckbox, Menu, Progress as TplProgress, SearchInput, Segmented, Select as TplSelect } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Icon, TplKpis, TplLoading, TplPage, cx } from "./field/TplPage";
import { houseFor } from "./dashboard/Roofing";
import "./file-manager-planora.css";

// ============================================
// TYPES
// ============================================

interface FileItem {
  id: string;
  name: string;
  type: "folder" | "file";
  fileType?: string;
  size: number;
  sizeFormatted: string;
  modified: string;
  modifiedDate: Date;
  created: string;
  owner: string;
  shared: boolean;
  starred: boolean;
  tags: string[];
  path: string;
  thumbnail?: string;
  color?: string;
  filesCount?: number;
}

interface UploadingFile {
  id: string;
  name: string;
  progress: number;
  size: string;
  status: "uploading" | "completed" | "error";
}

interface StorageInfo {
  used: number;
  total: number;
  breakdown: {
    documents: number;
    images: number;
    videos: number;
    audio: number;
    other: number;
  };
}

// ============================================
// CONSTANTS & DATA
// ============================================

const folderColors = [
  { id: "default", color: "#8b5cf6", name: "Teal" },
  { id: "gold", color: "#FBBF24", name: "Gold" },
  { id: "blue", color: "#3B82F6", name: "Blue" },
  { id: "purple", color: "#8B5CF6", name: "Purple" },
  { id: "pink", color: "#EC4899", name: "Pink" },
  { id: "orange", color: "#F97316", name: "Orange" },
  { id: "green", color: "#22C55E", name: "Green" },
  { id: "red", color: "#EF4444", name: "Red" },
];
// ============================================
// UTILITY FUNCTIONS
// ============================================

const getFileIcon = (fileType?: string): LucideIcon => {
  switch (fileType) {
    case "pdf":
    case "document":
    case "doc":
      return FileText;
    case "image":
    case "jpg":
    case "png":
    case "gif":
      return FileImage;
    case "video":
    case "mp4":
    case "mov":
      return FileVideo;
    case "audio":
    case "mp3":
    case "wav":
      return FileAudio;
    case "spreadsheet":
    case "xlsx":
    case "csv":
      return FileSpreadsheet;
    case "code":
    case "js":
    case "ts":
    case "py":
      return FileCode;
    case "archive":
    case "zip":
    case "rar":
      return FileArchive;
    default:
      return File;
  }
};

const getFileTypeColor = (fileType?: string): string => {
  switch (fileType) {
    case "pdf":
      return "#EF4444";
    case "document":
    case "doc":
      return "#3B82F6";
    case "image":
      return "#8B5CF6";
    case "video":
      return "#EC4899";
    case "audio":
      return "#F97316";
    case "spreadsheet":
      return "#22C55E";
    case "figma":
      return "#A855F7";
    case "presentation":
      return "#F59E0B";
    case "archive":
      return "#6B7280";
    default:
      return "#8b5cf6";
  }
};

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

const getRelativeTime = (date: Date): string => {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  const ago = (value: number, unit: string) => `${value} ${unit}${value === 1 ? "" : "s"} ago`;
  if (diffInSeconds < 60) return "Just now";
  if (diffInSeconds < 3600) return ago(Math.floor(diffInSeconds / 60), "min");
  if (diffInSeconds < 86400) return ago(Math.floor(diffInSeconds / 3600), "hour");
  if (diffInSeconds < 604800) return ago(Math.floor(diffInSeconds / 86400), "day");
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
};

const FILE_PAGE_SIZE = 24;

const filesLabel = (count?: number | null) => `${count ?? 0} ${count === 1 ? "file" : "files"}`;

// ============================================
// ROOFING FILE CATEGORIES + TEMPLATE TILES
// ============================================

type FileCategory = "photos" | "inspections" | "estimates" | "contracts" | "invoices" | "other";

const FILE_CATEGORIES: { id: FileCategory; label: string; icon: string; tone: string }[] = [
  { id: "photos", label: "Site photos", icon: "image", tone: "var(--teal)" },
  { id: "inspections", label: "Inspection reports", icon: "shield", tone: "var(--blue)" },
  { id: "estimates", label: "Estimates", icon: "receipt", tone: "var(--amber)" },
  { id: "contracts", label: "Contracts", icon: "file", tone: "var(--accent)" },
  { id: "invoices", label: "Invoices & receipts", icon: "dollar", tone: "var(--green)" },
  { id: "other", label: "Other files", icon: "paperclip", tone: "var(--muted)" },
];

const IMAGE_TYPES = new Set(["image", "jpg", "jpeg", "png", "gif", "webp", "heic", "svg"]);

/** Roofing category from the file's name and type (site photos, reports, estimates, contracts). */
const categoryOf = (item: FileItem): FileCategory => {
  const name = item.name.toLowerCase();
  const type = (item.fileType || "").toLowerCase();
  if (/inspect|damage|hail|storm-report|assessment/.test(name)) return "inspections";
  if (/estimat|quote|bid|proposal|measure|takeoff/.test(name)) return "estimates";
  if (/contract|agreement|signed|authori[sz]ation|waiver|permit|warranty/.test(name)) return "contracts";
  if (/invoice|receipt|payment|supplement/.test(name)) return "invoices";
  if (IMAGE_TYPES.has(type) || /photo|picture|img_|drone/.test(name)) return "photos";
  if (/report|scope/.test(name)) return "inspections";
  return "other";
};

const categoryMeta = (id: FileCategory) => FILE_CATEGORIES.find((c) => c.id === id) ?? FILE_CATEGORIES[FILE_CATEGORIES.length - 1];

/** Template icon name per file type. */
const fileGlyph = (fileType?: string): string => {
  const t = (fileType || "").toLowerCase();
  if (IMAGE_TYPES.has(t)) return "image";
  if (["video", "mp4", "mov", "avi", "webm"].includes(t)) return "video";
  if (["audio", "mp3", "wav", "m4a"].includes(t)) return "mic";
  if (["spreadsheet", "xlsx", "xls", "csv"].includes(t)) return "grid";
  if (["archive", "zip", "rar", "7z"].includes(t)) return "archive";
  if (["code", "js", "ts", "py", "json"].includes(t)) return "command";
  if (["pdf", "document", "doc", "docx", "txt", "md"].includes(t)) return "file";
  return "paperclip";
};

/** Template tone per file type (tokens only, so dark mode follows). */
const fileTone = (fileType?: string): string => {
  const t = (fileType || "").toLowerCase();
  if (t === "pdf") return "var(--red)";
  if (["document", "doc", "docx", "txt", "md"].includes(t)) return "var(--blue)";
  if (IMAGE_TYPES.has(t)) return "var(--accent)";
  if (["video", "mp4", "mov", "avi", "webm"].includes(t)) return "var(--pink)";
  if (["audio", "mp3", "wav", "m4a"].includes(t)) return "var(--amber)";
  if (["spreadsheet", "xlsx", "xls", "csv"].includes(t)) return "var(--green)";
  if (["archive", "zip", "rar", "7z"].includes(t)) return "var(--muted)";
  return "var(--accent)";
};

/** Job / client / property folders get a house cover; office folders keep a folder tile. */
const isOfficeFolder = (name: string) => /marketing|brand|design|template|archive|admin|hr\b|policy|policies|training/i.test(name);

type ItemActions = {
  onSelect: () => void;
  onOpen: () => void;
  onStar: () => void;
  onShare: () => void;
  onRename: () => void;
  onMove?: () => void;
  onDownload?: () => void;
  onRestore?: () => void;
  onDelete: () => void;
};

const itemMenu = (item: FileItem, inTrash: boolean, a: ItemActions) => {
  const isFolder = item.type === "folder";
  if (inTrash) {
    return [
      ...(!isFolder && a.onDownload ? [{ label: "Download", icon: "download", run: a.onDownload }] : []),
      { label: "Restore", icon: "replay", run: a.onRestore ?? (() => undefined) },
      "divider",
      { label: "Delete Permanently", icon: "trash", tone: "danger", run: a.onDelete },
    ];
  }
  return [
    isFolder ? { label: "Open", icon: "layers", run: a.onOpen } : { label: "Preview", icon: "eye", run: a.onOpen },
    ...(!isFolder && a.onDownload ? [{ label: "Download", icon: "download", run: a.onDownload }] : []),
    { label: "Share", icon: "share", run: a.onShare },
    { label: "Rename", icon: "pencil", run: a.onRename },
    ...(!isFolder && a.onMove ? [{ label: "Move to", icon: "arrowUpRight", run: a.onMove }] : []),
    "divider",
    { label: "Delete", icon: "trash", tone: "danger", run: a.onDelete },
  ];
};

/** Grid tile for a folder: job folders show a house cover, like the dashboard job cards. */
const FolderTile = ({
  folder,
  index,
  isSelected,
  inTrash,
  actions,
}: {
  folder: FileItem;
  index: number;
  isSelected: boolean;
  inTrash: boolean;
  actions: ItemActions;
}) => {
  const office = isOfficeFolder(folder.name);
  return (
    <article
      className={cx("fmx-tile fmx-folder rv", isSelected && "sel", inTrash && "trash")}
      style={{ "--i": Math.min(index, 10) } as React.CSSProperties}
      onClick={inTrash ? undefined : actions.onOpen}
      data-testid="file-manager-folder"
    >
      <div className={cx("fmx-cover", office && "office")}>
        {office ? (
          <span className="fmx-cover-ic"><Icon name="layers" size={30} /></span>
        ) : (
          <img src={houseFor(index)} alt="" loading="lazy" />
        )}
        <span className="fmx-check" onClick={(e) => e.stopPropagation()}>
          <TplCheckbox checked={isSelected} onChange={actions.onSelect} label={`Select ${folder.name}`} />
        </span>
        <span className="fmx-menu" onClick={(e) => e.stopPropagation()}>
          <Menu items={itemMenu(folder, inTrash, actions)} label={`Actions for ${folder.name}`} size={18} />
        </span>
      </div>
      <div className="fmx-tile-body">
        <strong title={folder.name}>{folder.name}</strong>
        <small>
          {filesLabel(folder.filesCount)} · {folder.modified}
        </small>
        <div className="fmx-tile-foot">
          {folder.shared ? <span className="chip blue">Shared</span> : <span className="chip muted">{office ? "Office" : "Job folder"}</span>}
          <span className="grow" />
          {!inTrash ? (
            <button
              type="button"
              className={cx("icon-btn sm fmx-star", folder.starred && "on")}
              onClick={(event) => {
                event.stopPropagation();
                actions.onStar();
              }}
              aria-label={`${folder.starred ? "Unstar" : "Star"} ${folder.name}`}
            >
              <Icon name="star" size={15} />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
};

/** Grid tile for a file: image-style preview block with type glyph + roofing category chip. */
const FileTile = ({
  file,
  index,
  isSelected,
  inTrash,
  actions,
}: {
  file: FileItem;
  index: number;
  isSelected: boolean;
  inTrash: boolean;
  actions: ItemActions;
}) => {
  const tone = fileTone(file.fileType);
  const cat = categoryMeta(categoryOf(file));
  return (
    <article
      className={cx("fmx-tile fmx-file rv", isSelected && "sel")}
      style={{ "--i": Math.min(index, 10), "--ft": tone } as React.CSSProperties}
      onClick={actions.onOpen}
      data-testid="file-manager-file"
    >
      <div className="fmx-cover file">
        {file.thumbnail ? (
          <img src={file.thumbnail} alt="" loading="lazy" />
        ) : (
          <span className="fmx-cover-ic"><Icon name={fileGlyph(file.fileType)} size={30} /></span>
        )}
        <span className="fmx-ext">{(file.fileType || "file").toUpperCase()}</span>
        <span className="fmx-check" onClick={(e) => e.stopPropagation()}>
          <TplCheckbox checked={isSelected} onChange={actions.onSelect} label={`Select ${file.name}`} />
        </span>
        <span className="fmx-menu" onClick={(e) => e.stopPropagation()}>
          <Menu items={itemMenu(file, inTrash, actions)} label={`Actions for ${file.name}`} size={18} />
        </span>
      </div>
      <div className="fmx-tile-body">
        <strong title={file.name}>{file.name}</strong>
        <small>
          {file.sizeFormatted} · {file.modified}
        </small>
        <div className="fmx-tile-foot">
          <span className="fmx-cat" style={{ "--ct": cat.tone } as React.CSSProperties}>
            <Icon name={cat.icon} size={13} />
            {cat.label}
          </span>
          <span className="grow" />
          {!inTrash ? (
            <button
              type="button"
              className={cx("icon-btn sm fmx-star", file.starred && "on")}
              onClick={(event) => {
                event.stopPropagation();
                actions.onStar();
              }}
              aria-label={`${file.starred ? "Unstar" : "Star"} ${file.name}`}
            >
              <Icon name="star" size={15} />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
};

/** Table row (list view) shared by folders and files. */
const ItemRow = ({
  item,
  index,
  isSelected,
  inTrash,
  actions,
}: {
  item: FileItem;
  index: number;
  isSelected: boolean;
  inTrash: boolean;
  actions: ItemActions;
}) => {
  const isFolder = item.type === "folder";
  const office = isFolder && isOfficeFolder(item.name);
  const cat = isFolder ? null : categoryMeta(categoryOf(item));
  return (
    <tr
      className={cx("click", isSelected && "sel")}
      style={{ "--i": Math.min(index, 12) } as React.CSSProperties}
      onClick={isFolder && inTrash ? undefined : actions.onOpen}
    >
      <td>
        <TplCheckbox checked={isSelected} onChange={actions.onSelect} label={`Select ${item.name}`} />
      </td>
      <td>
        <div className="person fmx-name">
          {isFolder && !office ? (
            <img className="fmx-thumb" src={houseFor(index)} alt="" loading="lazy" />
          ) : (
            <span className="fmx-thumb ic" style={{ "--ft": isFolder ? "var(--accent)" : fileTone(item.fileType) } as React.CSSProperties}>
              <Icon name={isFolder ? "layers" : fileGlyph(item.fileType)} size={18} />
            </span>
          )}
          <div>
            <strong title={item.name}>
              {item.name}
              {item.starred ? <Icon name="star" size={12} className="fmx-starred" /> : null}
            </strong>
            <small>{isFolder ? filesLabel(item.filesCount) : `${(item.fileType || "file").toUpperCase()} · ${item.sizeFormatted}`}</small>
          </div>
        </div>
      </td>
      <td className="hide-sm">
        {cat ? (
          <span className="fmx-cat" style={{ "--ct": cat.tone } as React.CSSProperties}>
            <Icon name={cat.icon} size={13} />
            {cat.label}
          </span>
        ) : (
          <span className="chip muted">{office ? "Office folder" : "Job folder"}</span>
        )}
      </td>
      <td className="hide-md">{item.shared ? <span className="chip blue">Shared</span> : <span className="chip muted">Private</span>}</td>
      <td className="hide-sm fmx-muted">{item.modified}</td>
      <td className="hide-md fmx-muted">{item.owner}</td>
      <td className="fmx-row-actions" onClick={(e) => e.stopPropagation()}>
        {!isFolder && actions.onDownload ? (
          <button type="button" className="icon-btn sm" aria-label={`Download ${item.name}`} onClick={actions.onDownload}>
            <Icon name="download" size={15} />
          </button>
        ) : null}
        {!inTrash ? (
          <button
            type="button"
            className={cx("icon-btn sm fmx-star", item.starred && "on")}
            aria-label={`${item.starred ? "Unstar" : "Star"} ${item.name}`}
            onClick={actions.onStar}
          >
            <Icon name="star" size={15} />
          </button>
        ) : null}
        <Menu items={itemMenu(item, inTrash, actions)} label={`Actions for ${item.name}`} size={18} />
      </td>
    </tr>
  );
};

/** Template empty state with roofing artwork. */
const RoofEmpty = ({ art, title, body, action }: { art: string; title: string; body: string; action?: React.ReactNode }) => (
  <div className="empty fmx-empty">
    <Illustration name={art} className="fmx-empty-art" />
    <strong>{title}</strong>
    <p>{body}</p>
    {action}
  </div>
);
// ============================================
// UPLOAD PROGRESS COMPONENT
// ============================================

const UploadProgress = ({
  files,
  onCancel,
  onClose,
}: {
  files: UploadingFile[];
  onCancel: (id: string) => void;
  onClose: () => void;
}) => {
  if (files.length === 0) return null;

  const allCompleted = files.every((f) => f.status === "completed");

  return (
    <motion.div
      initial={{ opacity: 0, y: 100 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 100 }}
      className="fixed inset-x-4 bottom-4 z-[60] mx-auto w-auto max-w-md rounded-md border border-[rgba(15,23,42,0.06)] bg-card card-shadow overflow-hidden sm:inset-x-auto sm:bottom-6 sm:right-6 sm:mx-0 sm:w-96"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-[rgba(15,23,42,0.06)] bg-teal-soft">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-primary/10 flex items-center justify-center">
            <CloudUpload size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">
              {allCompleted ? "Upload Complete" : "Uploading Files"}
            </h3>
            <p className="text-xs text-muted-foreground">{files.length} file(s)</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md" onClick={onClose}>
          <X size={16} />
        </Button>
      </div>

      {/* Files List */}
      <div className="max-h-64 overflow-y-auto p-4 space-y-3">
        {files.map((file) => (
          <div key={file.id} className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-white/5 flex items-center justify-center">
              <FileText size={18} className="text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
              <div className="flex items-center gap-2 mt-1">
                {file.status === "uploading" && (
                  <>
                    <Progress value={file.progress} className="h-1.5 flex-1" />
                    <span className="text-xs text-muted-foreground">{file.progress}%</span>
                  </>
                )}
                {file.status === "completed" && (
                  <span className="flex items-center gap-1 text-xs text-green-600">
                    <CheckCircle2 size={12} />
                    Completed
                  </span>
                )}
                {file.status === "error" && (
                  <span className="flex items-center gap-1 text-xs text-red-600">
                    <AlertCircle size={12} />
                    Failed
                  </span>
                )}
              </div>
            </div>
            {file.status === "uploading" && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-md"
                onClick={() => onCancel(file.id)}
              >
                <X size={14} />
              </Button>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
};

// ============================================
// CREATE FOLDER DIALOG
// ============================================

const CreateFolderDialog = ({
  isOpen,
  onClose,
  onCreate,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, color: string) => void;
}) => {
  const [name, setName] = useState("");
  const [selectedColor, setSelectedColor] = useState(folderColors[0].color);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onCreate(name.trim(), selectedColor);
      setName("");
      setSelectedColor(folderColors[0].color);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon"><Folder size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">Create New Folder</DialogTitle>
            <DialogDescription className="zf-header-desc">
              Add a new folder to organize your files
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="zf-body space-y-5">
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Folder Name</Label>
            <div className="relative">
              <Folder size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: selectedColor }} />
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter folder name..."
                className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                autoFocus
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Folder Color</Label>
            <div className="flex flex-wrap gap-2">
              {folderColors.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => setSelectedColor(color.color)}
                  className={cn(
                    "w-10 h-10 rounded-md flex items-center justify-center transition-all",
                    selectedColor === color.color
                      ? "ring-2 ring-offset-2"
                      : "hover:scale-110"
                  )}
                  style={{
                    backgroundColor: `${color.color}20`,
                    boxShadow: selectedColor === color.color ? `0 0 0 2px white, 0 0 0 4px ${color.color}` : undefined,
                  }}
                >
                  <Folder size={20} style={{ color: color.color }} />
                </button>
              ))}
            </div>
          </div>

          <div className="zf-footer">
            <Button type="button" data-zf-secondary onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              data-zf-primary
              disabled={!name.trim()}
            >
              <FolderPlus size={16} className="mr-2" />
              Create Folder
            </Button>
          </div>
        </form>
          </div>
          <FormAside variant="document" title="Organize everything" caption="Create folders to keep contracts, plans, and photos tidy." />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// SHARE DIALOG
// ============================================

const ShareDialog = ({
  isOpen,
  onClose,
  item,
}: {
  isOpen: boolean;
  onClose: () => void;
  item: FileItem | null;
}) => {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [accessType, setAccessType] = useState("view");

  const handleCopy = async () => {
    const link = `https://crm.yoursoft.ca/files/${item?.id}`;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    toast({
      title: "Link Copied!",
      description: "The sharing link has been copied to your clipboard.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  if (!item) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-header">
          <div className="zf-header-icon"><Share2 size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">Share "{item.name}"</DialogTitle>
            <DialogDescription className="zf-header-desc">
              Share this {item.type} with others
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="zf-body space-y-5">
          {/* Share Link */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Share Link</Label>
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <Link2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={`https://crm.yoursoft.ca/files/${item.id}`}
                  readOnly
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] bg-soft"
                />
              </div>
              <Button
                onClick={handleCopy}
                className={cn(
                  "rounded-md h-11 px-4",
                  copied
                    ? "bg-green-500 hover:bg-green-500"
                    : "bg-primary hover:bg-primary/90"
                )}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </Button>
            </div>
          </div>

          {/* Access Type */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Access Type</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { id: "view", icon: Eye, label: "View Only" },
                { id: "comment", icon: FileText, label: "Can Comment" },
                { id: "edit", icon: Pencil, label: "Can Edit" },
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => setAccessType(option.id)}
                  className={cn(
                    "flex flex-col items-center gap-2 p-4 rounded-md border-2 transition-all",
                    accessType === option.id
                      ? "border-primary bg-primary/5"
                      : "border-[rgba(15,23,42,0.06)] hover:border-slate-300"
                  )}
                >
                  <option.icon size={20} className={accessType === option.id ? "text-primary" : "text-ink-2"} />
                  <span className={cn("text-xs font-medium", accessType === option.id ? "text-primary" : "text-ink-2")}>
                    {option.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Share with People */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Share with People</Label>
            <div className="relative">
              <Users size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                placeholder="Enter email addresses..."
                className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Privacy Settings */}
          <div className="p-4 rounded-md bg-soft space-y-3">
            <h4 className="text-sm font-medium text-foreground">Privacy Settings</h4>
            <div className="space-y-2">
              {[
                { icon: Globe, label: "Anyone with the link", desc: "Public access" },
                { icon: Users, label: "Only people added", desc: "Restricted access" },
                { icon: Lock, label: "Only you", desc: "Private" },
              ].map((option, index) => (
                <label
                  key={index}
                  className="flex items-center gap-3 p-3 rounded-md hover:bg-card cursor-pointer transition-colors"
                >
                  <input type="radio" name="privacy" className="text-primary" defaultChecked={index === 0} />
                  <option.icon size={18} className="text-ink-2" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{option.label}</p>
                    <p className="text-xs text-muted-foreground">{option.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="zf-footer">
          <Button data-zf-secondary onClick={onClose}>
            Cancel
          </Button>
          <Button data-zf-primary>
            <Share2 size={16} className="mr-2" />
            Share
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// FILE PREVIEW DIALOG
// ============================================

const FilePreviewDialog = ({
  isOpen,
  onClose,
  file,
  onDownload,
}: {
  isOpen: boolean;
  onClose: () => void;
  file: FileItem | null;
  onDownload: () => void;
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const previewType = file ? getPreviewType({ extension: file.fileType, fileType: file.fileType }) : 'unknown';

  useEffect(() => {
    if (!file || !isOpen) return;

    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError(null);
    setBlobUrl(null);
    setTextContent(null);

    const load = async () => {
      try {
        if (previewType === 'text') {
          const content = await fetchTextContent(file.id);
          if (!cancelled) setTextContent(content);
        } else {
          const url = await fetchFileBlob(file.id);
          if (!cancelled) setBlobUrl(url);
        }
      } catch (err) {
        if (!cancelled) setPreviewError('Failed to load preview. The file may not exist on the server.');
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (blobUrl) {
        window.URL.revokeObjectURL(blobUrl);
      }
    };
  }, [file?.id, isOpen]);

  // Cleanup blob on close
  useEffect(() => {
    if (!isOpen && blobUrl) {
      window.URL.revokeObjectURL(blobUrl);
      setBlobUrl(null);
      setTextContent(null);
    }
  }, [isOpen]);

  if (!file) return null;

  const renderPreview = () => {
    if (previewLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-ink-2 text-sm">Loading preview...</p>
        </div>
      );
    }

    if (previewError) {
      return (
        <div className="flex flex-col items-center justify-center py-16 gap-4">
          <AlertCircle size={48} className="text-red-400" />
          <p className="text-ink-2">{previewError}</p>
          <Button onClick={onDownload} className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
            <Download size={16} className="mr-2" /> Download Instead
          </Button>
        </div>
      );
    }

    switch (previewType) {
      case 'image':
        return blobUrl ? (
          <div className="flex items-center justify-center bg-black/5 rounded-lg p-4 min-h-[400px]">
            <img
              src={blobUrl}
              alt={file.name}
              className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-lg"
            />
          </div>
        ) : null;
      case 'video':
        return blobUrl ? (
          <div className="bg-black rounded-lg overflow-hidden">
            <video
              src={blobUrl}
              controls
              autoPlay
              className="w-full max-h-[70vh]"
            >
              Your browser does not support video playback.
            </video>
          </div>
        ) : null;
      case 'audio':
        return blobUrl ? (
          <div className="flex flex-col items-center justify-center py-12 gap-6">
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary to-primary flex items-center justify-center shadow-xl">
              <Activity size={40} className="text-white" />
            </div>
            <audio src={blobUrl} controls autoPlay className="w-full max-w-md">
              Your browser does not support audio playback.
            </audio>
          </div>
        ) : null;
      case 'pdf':
        return blobUrl ? (
          <iframe
            src={blobUrl}
            className="w-full rounded-lg border border-[rgba(15,23,42,0.06)]"
            style={{ height: '75vh' }}
            title={file.name}
          />
        ) : null;
      case 'office':
        return (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <FileText size={64} className="text-muted-foreground" />
            <p className="text-ink-2 text-center">Office file preview is not available in the browser.</p>
            <p className="text-muted-foreground text-sm">Click download to view this file.</p>
            <Button onClick={onDownload} className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
              <Download size={16} className="mr-2" /> Download File
            </Button>
          </div>
        );
      case 'text':
        return textContent !== null ? (
          <div className="rounded-lg border border-[rgba(15,23,42,0.06)] bg-[#1E293B] text-[#E2E8F0] overflow-auto" style={{ maxHeight: '75vh' }}>
            <pre className="p-4 text-sm font-mono whitespace-pre-wrap break-words">{textContent}</pre>
          </div>
        ) : null;
      default:
        return (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <FileText size={64} className="text-muted-foreground" />
            <p className="text-ink-2">Preview not available for this file type</p>
            <Button onClick={onDownload} className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">
              <Download size={16} className="mr-2" /> Download File
            </Button>
          </div>
        );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog max-w-5xl w-[95vw] p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{file.name}</DialogTitle>
          <DialogDescription>Preview of {file.name}</DialogDescription>
        </DialogHeader>
        <div className="zf-split">
          <div className="zf-split-main">
            <div className="zf-header">
              <div className="zf-header-icon">
                <FileText size={20} />
              </div>
              <div className="zf-header-text">
                <div className="zf-header-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</div>
                <div className="zf-header-desc">
                  {file.fileType?.toUpperCase()} • {file.sizeFormatted} • {file.modified}
                </div>
              </div>
            </div>

            {/* Preview Content */}
            <div className="zf-body">
              {renderPreview()}
            </div>

            <div className="zf-footer">
              <div className="zf-footer-info">{file.sizeFormatted} • {file.modified}</div>
              <button type="button" className="zf-btn zf-btn-primary" onClick={onDownload}>
                <Download size={15} />
                Download
              </button>
            </div>
          </div>
          <FormAside
            variant="document"
            title="File preview"
            caption="Preview, verify and download in one place"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN FILE MANAGER COMPONENT
// ============================================

const FileManagerPage = () => {
  const profile = useWorkspaceProfile();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchParams] = useSearchParams();
  const leadFilterId = searchParams.get("leadId") || undefined;
  const clientFilterId = searchParams.get("clientId") || undefined;
  const projectFilterId = searchParams.get("projectId") || undefined;

  const linkedRecordFilters = useMemo(() => ({
    leadId: leadFilterId,
    clientId: clientFilterId,
    projectId: projectFilterId,
  }), [clientFilterId, leadFilterId, projectFilterId]);
  const hasLinkedRecordFilters = Boolean(
    linkedRecordFilters.leadId || linkedRecordFilters.clientId || linkedRecordFilters.projectId,
  );
  const linkedRecordLabel = linkedRecordFilters.projectId
    ? "Job Files"
    : linkedRecordFilters.clientId
      ? "Client Files"
      : linkedRecordFilters.leadId
        ? "Lead Files"
        : "My Files";
  const linkedRecordSubtitle = linkedRecordFilters.projectId
    ? "Showing files linked to this job."
    : linkedRecordFilters.clientId
      ? "Showing files linked to this client."
      : linkedRecordFilters.leadId
        ? "Showing files linked to this lead."
        : null;

  // State
  // Phones start in the compact list; large job-folder cards make a very long page there.
  const [viewMode, setViewMode] = useState<"grid" | "list">(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "list" : "grid",
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [sortBy, setSortBy] = useState("modified");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [folders, setFolders] = useState<FileItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string | null; name: string }[]>([{ id: null, name: linkedRecordLabel }]);
  const [storage, setStorage] = useState<StorageAnalyticsType | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Dialogs
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  // Buttons the server would refuse are not shown.
  const canCreateFolders = canPerformAction("folders", "create");
  const canUploadFiles = canPerformAction("files", "create");
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareItem, setShareItem] = useState<FileItem | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteItem, setDeleteItem] = useState<FileItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<"all" | FileCategory>("all");
  const [renameItem, setRenameItem] = useState<FileItem | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [moveItem, setMoveItem] = useState<FileItem | null>(null);
  const [moveTarget, setMoveTarget] = useState<string>("root");
  const [moveFolders, setMoveFolders] = useState<{ id: string; name: string }[]>([]);
  const [moving, setMoving] = useState(false);
  const isTrashView = activeTab === "trash";
  const canNavigateBack = activeTab === "all" && breadcrumbs.length > 1;

  useEffect(() => {
    setCurrentFolderId(null);
    setBreadcrumbs([{ id: null, name: linkedRecordLabel }]);
    setSelectedItems([]);
  }, [linkedRecordLabel]);

  useEffect(() => {
    if (uploadingFiles.length === 0) {
      return;
    }

    const allCompleted = uploadingFiles.every((file) => file.status === "completed");
    if (!allCompleted) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setUploadingFiles([]);
    }, 3000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [uploadingFiles]);

  // ── Helper: Convert API response to FileItem ──
  const fileToItem = (f: FileResponse): FileItem => ({
    id: f.id,
    name: f.name,
    type: "file",
    fileType: f.extension?.replace('.', '') || f.mimeType.split('/')[0] || 'file',
    size: f.size,
    sizeFormatted: formatBytes(f.size),
    modified: getRelativeTime(new Date(f.updatedAt)),
    modifiedDate: new Date(f.updatedAt),
    created: new Date(f.createdAt).toLocaleDateString(),
    owner: "You",
    shared: f.isShared,
    starred: f.isStarred,
    tags: f.tags?.map(t => t.name) || [],
    path: f.path,
  });

  const folderToItem = (f: FolderResponse): FileItem => ({
    id: f.id,
    name: f.name,
    type: "folder",
    size: 0,
    sizeFormatted: "—",
    modified: getRelativeTime(new Date(f.updatedAt)),
    modifiedDate: new Date(f.updatedAt),
    created: new Date(f.createdAt).toLocaleDateString(),
    owner: "You",
    shared: f.isShared,
    starred: f.isStarred,
    tags: [],
    path: `/${f.name}`,
    color: "#8b5cf6",
    filesCount: f.filesCount,
  });

  // ── Load data from API ──
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      let apiFiles: FileResponse[] = [];
      let apiFolders: FolderResponse[] = [];

      if (activeTab === "recent") {
        apiFiles = await getRecentFiles();
      } else if (activeTab === "starred") {
        apiFiles = await getStarredFiles();
      } else if (activeTab === "trash") {
        const [trashedFiles, trashedFolders] = await Promise.all([
          getTrashedFiles(),
          getTrashedFolders(),
        ]);
        apiFiles = trashedFiles;
        apiFolders = trashedFolders;
      } else if (hasLinkedRecordFilters) {
        apiFiles = await getFiles({
          folderId: currentFolderId || undefined,
          search: searchTerm || undefined,
          ...linkedRecordFilters,
        });
        apiFolders = [];
      } else {
        // A folder list the role may not read must not hide the files it may.
        const [filesRes, foldersRes] = await Promise.allSettled([
          getFiles({ folderId: currentFolderId || undefined, search: searchTerm || undefined }),
          getAllFolders({ parentId: currentFolderId || undefined, search: searchTerm || undefined }),
        ]);
        if (filesRes.status === "rejected") throw filesRes.reason;
        apiFiles = filesRes.value;
        apiFolders = foldersRes.status === "fulfilled" ? foldersRes.value : [];
      }

      setFiles(apiFiles.map(fileToItem));
      setFolders(apiFolders.map(folderToItem));
    } catch (err) {
      console.error("Failed to load files", err);
      // Keep existing data on error
    } finally {
      setLoading(false);
    }
  }, [activeTab, currentFolderId, hasLinkedRecordFilters, linkedRecordFilters, searchTerm]);

  // Load storage analytics
  const loadStorage = useCallback(async () => {
    try {
      const analytics = await getStorageAnalytics();
      setStorage(analytics);
    } catch (err) {
      console.error("Failed to load storage analytics", err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadStorage();
  }, [loadStorage]);

  useEffect(() => {
    const refreshWorkspace = () => {
      loadData();
      loadStorage();
    };

    window.addEventListener("zodo:workspace-refresh", refreshWorkspace);
    return () => window.removeEventListener("zodo:workspace-refresh", refreshWorkspace);
  }, [loadData, loadStorage]);

  // Filtered and sorted items (client-side filtering on top of server-side)
  const filteredFolders = useMemo(() => {
    // A file-type filter (site photos, estimates…) narrows the view to matching files.
    const result = categoryFilter === "all" ? [...folders] : [];
    return result.sort((a, b) => {
      const modifier = sortOrder === "asc" ? 1 : -1;
      if (sortBy === "name") return a.name.localeCompare(b.name) * modifier;
      if (sortBy === "size") return (a.size - b.size) * modifier;
      return (a.modifiedDate.getTime() - b.modifiedDate.getTime()) * modifier;
    });
  }, [folders, sortBy, sortOrder, categoryFilter]);

  const filteredFiles = useMemo(() => {
    const result = categoryFilter === "all" ? [...files] : files.filter((file) => categoryOf(file) === categoryFilter);
    return result.sort((a, b) => {
      const modifier = sortOrder === "asc" ? 1 : -1;
      if (sortBy === "name") return a.name.localeCompare(b.name) * modifier;
      if (sortBy === "size") return (a.size - b.size) * modifier;
      return (a.modifiedDate.getTime() - b.modifiedDate.getTime()) * modifier;
    });
  }, [files, sortBy, sortOrder, categoryFilter]);

  // Roofing category counts for the side card and the toolbar filter.
  const categoryCounts = useMemo(() => {
    const counts: Record<FileCategory, number> = { photos: 0, inspections: 0, estimates: 0, contracts: 0, invoices: 0, other: 0 };
    files.forEach((file) => {
      counts[categoryOf(file)] += 1;
    });
    return counts;
  }, [files]);

  // Stats
  const stats = useMemo(() => ({
    totalFiles: files.length + folders.length,
    totalSize: storage ? formatBytes(storage.totalUsed) : "—",
    sharedItems: folders.filter((f) => f.shared).length + files.filter((f) => f.shared).length,
    starredItems: folders.filter((f) => f.starred).length + files.filter((f) => f.starred).length,
  }), [folders, files, storage]);

  // Handlers
  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (selectedFiles) {
      handleUpload(Array.from(selectedFiles));
    }
    event.target.value = "";
  };

  const handleUpload = async (filesToUpload: File[]) => {
    const newUploadingFiles: UploadingFile[] = filesToUpload.map((file) => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name,
      progress: 0,
      size: formatBytes(file.size),
      status: "uploading" as const,
    }));

    setUploadingFiles((prev) => [...prev.filter((file) => file.status === "uploading"), ...newUploadingFiles]);

    toast({
      title: "Upload Started",
      description: `Uploading ${filesToUpload.length} file(s)...`,
    });

    // Upload each file via API
    for (let i = 0; i < filesToUpload.length; i++) {
      const file = filesToUpload[i];
      const uploadId = newUploadingFiles[i].id;
      try {
        await apiUploadFile(
          file,
          {
            folderId: currentFolderId || undefined,
            // Opened from a job/client/lead ("Manage Files"): link the upload to it.
            projectId: projectFilterId,
            clientId: clientFilterId,
            leadId: leadFilterId,
          },
          (pct) => {
            setUploadingFiles((prev) =>
              prev.map((f) => f.id === uploadId ? { ...f, progress: pct } : f)
            );
          }
        );
        setUploadingFiles((prev) =>
          prev.map((f) => f.id === uploadId ? { ...f, progress: 100, status: "completed" as const } : f)
        );
      } catch (err) {
        console.error("Upload failed", err);
        setUploadingFiles((prev) =>
          prev.map((f) => f.id === uploadId ? { ...f, status: "error" as const } : f)
        );
      }
    }

    // Reload file list
    loadData();
    loadStorage();
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length > 0) {
      handleUpload(droppedFiles);
    }
  }, [currentFolderId]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleCreateFolder = async (name: string, _color: string) => {
    try {
      await apiCreateFolder(name, currentFolderId);
      toast({
        title: "Folder Created",
        description: `"${name}" has been created successfully.`,
      });
      loadData();
    } catch (err) {
      toast({ title: "Error", description: "Failed to create folder.", variant: "destructive" });
    }
  };

  const handleToggleStar = async (item: FileItem) => {
    try {
      if (item.type === "folder") {
        await toggleFolderStar(item.id);
        setFolders((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, starred: !f.starred } : f))
        );
      } else {
        await toggleFileStar(item.id);
        setFiles((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, starred: !f.starred } : f))
        );
      }
      toast({
        title: item.starred ? "Removed from Starred" : "Added to Starred",
        description: `"${item.name}" has been ${item.starred ? "removed from" : "added to"} starred items.`,
      });
    } catch (err) {
      toast({ title: "Error", description: "Failed to toggle star.", variant: "destructive" });
    }
  };

  const handleShare = async (item: FileItem) => {
    if (item.type === "file") {
      try {
        await apiCreateShareLink(item.id);
      } catch (err) {
        // ignore — sharing dialog handles display
      }
    }
    setShareItem(item);
    setShowShareDialog(true);
  };

  const handleDeleteConfirm = (item: FileItem) => {
    setDeleteItem(item);
    setShowDeleteConfirm(true);
  };

  const handleRestore = async (item: FileItem) => {
    try {
      if (item.type === "folder") {
        await apiRestoreFolder(item.id);
        setFolders((prev) => prev.filter((folder) => folder.id !== item.id));
      } else {
        await apiRestoreFile(item.id);
        setFiles((prev) => prev.filter((file) => file.id !== item.id));
      }

      setSelectedItems((prev) => prev.filter((selectedId) => selectedId !== item.id));
      toast({
        title: "Restored",
        description: `"${item.name}" is back in your files.`,
      });
      loadStorage();
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to restore the selected item.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    try {
      if (isTrashView) {
        if (deleteItem.type === "folder") {
          await apiPermanentDeleteFolder(deleteItem.id);
          setFolders((prev) => prev.filter((f) => f.id !== deleteItem.id));
        } else {
          await apiPermanentDeleteFile(deleteItem.id);
          setFiles((prev) => prev.filter((f) => f.id !== deleteItem.id));
        }
      } else {
        if (deleteItem.type === "folder") {
          await apiDeleteFolder(deleteItem.id);
          setFolders((prev) => prev.filter((f) => f.id !== deleteItem.id));
        } else {
          await apiDeleteFile(deleteItem.id);
          setFiles((prev) => prev.filter((f) => f.id !== deleteItem.id));
        }
      }
      toast({
        title: isTrashView ? "Deleted permanently" : "Deleted",
        description: isTrashView
          ? `"${deleteItem.name}" has been permanently deleted.`
          : `"${deleteItem.name}" has been moved to trash.`,
      });
      setSelectedItems((prev) => prev.filter((selectedId) => selectedId !== deleteItem.id));
      loadStorage();
    } catch (err) {
      toast({
        title: "Error",
        description: isTrashView ? "Failed to permanently delete the item." : "Failed to delete.",
        variant: "destructive",
      });
    }
    setShowDeleteConfirm(false);
    setDeleteItem(null);
  };

  const handleSelectItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const allIds = [...folders, ...files].map((item) => item.id);
    if (selectedItems.length === allIds.length) {
      setSelectedItems([]);
    } else {
      setSelectedItems(allIds);
    }
  };

  const handleBulkDelete = async () => {
    try {
      const fileIds = selectedItems.filter(id => files.some(f => f.id === id));
      const folderIds = selectedItems.filter(id => folders.some(f => f.id === id));

      if (isTrashView) {
        if (fileIds.length > 0) {
          await Promise.all(fileIds.map((fileId) => apiPermanentDeleteFile(fileId)));
        }
        if (folderIds.length > 0) {
          await Promise.all(folderIds.map((folderId) => apiPermanentDeleteFolder(folderId)));
        }
      } else {
        if (fileIds.length > 0) {
          await bulkDeleteFiles(fileIds);
        }
        for (const folderId of folderIds) {
          await apiDeleteFolder(folderId);
        }
      }

      setFolders((prev) => prev.filter((f) => !selectedItems.includes(f.id)));
      setFiles((prev) => prev.filter((f) => !selectedItems.includes(f.id)));

      toast({
        title: isTrashView ? "Items deleted permanently" : "Items Deleted",
        description: isTrashView
          ? `${selectedItems.length} item(s) were permanently deleted.`
          : `${selectedItems.length} item(s) have been moved to trash.`,
      });
      setSelectedItems([]);
      loadStorage();
    } catch (err) {
      toast({
        title: "Error",
        description: isTrashView ? "Failed to permanently delete selected items." : "Failed to delete items.",
        variant: "destructive",
      });
    }
  };

  const handleBulkRestore = async () => {
    try {
      const fileIds = selectedItems.filter(id => files.some(f => f.id === id));
      const folderIds = selectedItems.filter(id => folders.some(f => f.id === id));

      if (fileIds.length > 0) {
        await Promise.all(fileIds.map((fileId) => apiRestoreFile(fileId)));
      }
      if (folderIds.length > 0) {
        await Promise.all(folderIds.map((folderId) => apiRestoreFolder(folderId)));
      }

      setFolders((prev) => prev.filter((folder) => !selectedItems.includes(folder.id)));
      setFiles((prev) => prev.filter((file) => !selectedItems.includes(file.id)));
      toast({
        title: "Items restored",
        description: `${selectedItems.length} item(s) were restored.`,
      });
      setSelectedItems([]);
      loadStorage();
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to restore selected items.",
        variant: "destructive",
      });
    }
  };

  const handleDownload = async (file: FileItem) => {
    try {
      toast({
        title: "Download Started",
        description: `Downloading "${file.name}"...`,
      });
      await apiDownloadFile(file.id, file.name);
    } catch (err) {
      toast({ title: "Error", description: "Download failed.", variant: "destructive" });
    }
  };

  const handleOpenFolder = (folder: FileItem) => {
    setCurrentFolderId(folder.id);
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    setSelectedItems([]);
  };

  const handleGoBack = () => {
    if (!canNavigateBack) {
      return;
    }

    handleNavigateBreadcrumb(breadcrumbs.length - 2);
  };

  const handleNavigateBreadcrumb = (index: number) => {
    const crumb = breadcrumbs[index];
    setCurrentFolderId(crumb.id);
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
    setSelectedItems([]);
  };

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    setSelectedItems([]);

    if (nextTab !== "all") {
      setCurrentFolderId(null);
      setBreadcrumbs([{ id: null, name: linkedRecordLabel }]);
    } else {
      setBreadcrumbs([{ id: null, name: linkedRecordLabel }]);
    }
  };

  const handleOpenFile = (file: FileItem) => {
    if (isPreviewable({ extension: file.fileType, fileType: file.fileType })) {
      setPreviewFile(file);
      setShowPreview(true);
    } else {
      handleDownload(file);
    }
  };

  const openRename = (item: FileItem) => {
    setRenameItem(item);
    setRenameValue(item.name);
  };

  const handleRename = async () => {
    if (!renameItem) return;
    const nextName = renameValue.trim();
    if (!nextName || nextName === renameItem.name) {
      setRenameItem(null);
      return;
    }
    setRenaming(true);
    try {
      if (renameItem.type === "folder") {
        await apiRenameFolder(renameItem.id, nextName);
        setFolders((prev) => prev.map((f) => (f.id === renameItem.id ? { ...f, name: nextName } : f)));
      } else {
        await apiRenameFile(renameItem.id, nextName);
        setFiles((prev) => prev.map((f) => (f.id === renameItem.id ? { ...f, name: nextName } : f)));
      }
      toast({ title: "Renamed", description: `"${renameItem.name}" is now "${nextName}".` });
      setRenameItem(null);
    } catch (err) {
      toast({ title: "Error", description: "Failed to rename.", variant: "destructive" });
    } finally {
      setRenaming(false);
    }
  };

  const openMove = async (item: FileItem) => {
    setMoveItem(item);
    setMoveTarget("root");
    setMoveFolders(folders.map((f) => ({ id: f.id, name: f.name })));
    try {
      const tree = await getFolderTree();
      const flat: { id: string; name: string }[] = [];
      const walk = (nodes: any[], depth: number) => {
        (nodes || []).forEach((node) => {
          flat.push({ id: node.id, name: `${depth ? `${"— ".repeat(depth)}` : ""}${node.name}` });
          if (Array.isArray(node.children)) walk(node.children, depth + 1);
        });
      };
      walk(tree as any[], 0);
      if (flat.length) setMoveFolders(flat);
    } catch (err) {
      // Keep the folders already on screen as destinations.
    }
  };

  const handleMove = async () => {
    if (!moveItem) return;
    setMoving(true);
    try {
      const target = moveTarget === "root" ? null : moveTarget;
      await apiMoveFile(moveItem.id, target);
      toast({ title: "File moved", description: `"${moveItem.name}" was moved.` });
      setMoveItem(null);
      loadData();
    } catch (err) {
      toast({ title: "Error", description: "Failed to move the file.", variant: "destructive" });
    } finally {
      setMoving(false);
    }
  };

  const handleBulkDownload = () => {
    files.filter((file) => selectedItems.includes(file.id)).forEach((file) => {
      void handleDownload(file);
    });
  };

  const handleBulkShare = () => {
    const first = [...folders, ...files].find((item) => selectedItems.includes(item.id));
    if (first) void handleShare(first);
  };

  const itemActions = (item: FileItem): ItemActions => ({
    onSelect: () => handleSelectItem(item.id),
    onOpen: () => (item.type === "folder" ? handleOpenFolder(item) : handleOpenFile(item)),
    onStar: () => handleToggleStar(item),
    onShare: () => handleShare(item),
    onRename: () => openRename(item),
    onMove: item.type === "file" ? () => void openMove(item) : undefined,
    onDownload: item.type === "file" ? () => handleDownload(item) : undefined,
    onRestore: () => handleRestore(item),
    onDelete: () => handleDeleteConfirm(item),
  });

  const storageUsed = storage?.totalUsed || 0;
  const storageTotal = storage?.totalLimit || 10737418240;
  const storagePercentage = Math.round((storageUsed / storageTotal) * 100);
  const activeTabLabel = activeTab === "all"
    ? breadcrumbs.length > 1
      ? breadcrumbs[breadcrumbs.length - 1].name
      : hasLinkedRecordFilters
        ? linkedRecordLabel
        : "File Manager"
    : activeTab === "recent"
      ? "Recent Files"
      : activeTab === "starred"
        ? "Starred Files"
        : activeTab === "shared"
          ? "Shared Files"
          : "Trash";


  const visibleItems = [...filteredFolders, ...filteredFiles];
  // Render the list in pages so a workspace with hundreds of job folders
  // does not build one enormous page; "Show more" reveals the next page.
  const [renderLimit, setRenderLimit] = useState(FILE_PAGE_SIZE);
  useEffect(() => {
    setRenderLimit(FILE_PAGE_SIZE);
  }, [currentFolderId, searchTerm, activeTab, categoryFilter, sortBy, sortOrder]);
  const shownFolders = filteredFolders.slice(0, renderLimit);
  const shownFiles = filteredFiles.slice(0, Math.max(0, renderLimit - filteredFolders.length));
  const shownItems = visibleItems.slice(0, renderLimit);
  const hiddenCount = visibleItems.length - shownItems.length;
  const allOn = visibleItems.length > 0 && visibleItems.every((item) => selectedItems.includes(item.id));
  const someOn = selectedItems.length > 0;
  const hasItems = visibleItems.length > 0;
  const emptyArt = isTrashView ? "cards" : searchTerm || categoryFilter !== "all" ? "inspection" : hasLinkedRecordFilters ? "house" : "estimateSheet";
  const navItems = [
    { id: "all", icon: "home", label: "My Storage", count: stats.totalFiles as number | null },
    { id: "recent", icon: "clock", label: "Recent", count: null },
    { id: "starred", icon: "star", label: "Starred", count: stats.starredItems },
    { id: "shared", icon: "share", label: "Shared", count: stats.sharedItems },
    { id: "trash", icon: "trash", label: "Trash", count: null },
  ];
  const breakdown = [
    { label: "Documents", value: storage?.breakdown?.documents || 0, tone: "var(--blue)" },
    { label: "Images", value: storage?.breakdown?.images || 0, tone: "var(--accent)" },
    { label: "Videos", value: storage?.breakdown?.videos || 0, tone: "var(--pink)" },
    { label: "Other", value: storage?.breakdown?.other || 0, tone: "var(--muted)" },
  ];

  return (
    <>
      <div className="fmx-dropzone" onDrop={handleDrop} onDragOver={handleDragOver} onDragLeave={handleDragLeave}>
        <TplPage
          page="/filemanager"
          title={activeTabLabel}
          className="fmx-page"
          sub={
            <span className="fmx-crumbs">
              {breadcrumbs.map((crumb, index) => (
                <React.Fragment key={crumb.id ?? "root"}>
                  {index > 0 && <Icon name="chevRight" size={13} />}
                  <button
                    type="button"
                    className={cx(index === breadcrumbs.length - 1 && "on")}
                    onClick={() => handleNavigateBreadcrumb(index)}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
              {activeTab === "all" && linkedRecordSubtitle ? <span className="fmx-crumb-note">· {linkedRecordSubtitle}</span> : null}
            </span>
          }
          actions={
            <>
              {canNavigateBack ? (
                <button type="button" className="btn outline" onClick={handleGoBack} aria-label="Back to parent folder">
                  <Icon name="arrowLeft" size={17} />
                </button>
              ) : null}
              {canCreateFolders && (
              <button type="button" className="btn outline" onClick={() => setShowCreateFolder(true)}>
                <Icon name="plus" size={17} />
                New Folder
              </button>
              )}
              {canUploadFiles && (
              <button type="button" className="btn accent" onClick={handleUploadClick}>
                <Icon name="upload" size={17} />
                Upload Files
              </button>
              )}
            </>
          }
        >
          <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" multiple />

          <TplKpis
            tiles={[
              { id: "files", label: "Total Files", value: stats.totalFiles, icon: "layers", note: "Files & Folders" },
              { id: "storage", label: "Storage Used", value: stats.totalSize, icon: "upload", tone: "var(--amber)", ring: storagePercentage / 100, note: `${storagePercentage}% of ${formatBytes(storageTotal)}` },
              { id: "shared", label: "Shared Files", value: stats.sharedItems, icon: "users", tone: "var(--blue)", note: "With team members" },
              { id: "starred", label: "Starred Items", value: stats.starredItems, icon: "star", tone: "var(--accent)", note: "Quick access" },
            ]}
          />

          <div className="fmx">
            {/* Views, roofing file types and storage — template Inbox folders card */}
            <Card className="fmx-side ib-folders" d={300}>
              <nav className="ib-fnav fmx-nav" aria-label="File views">
                {navItems.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cx("ib-folder rv", activeTab === item.id && "on")}
                    style={{ "--i": i } as React.CSSProperties}
                    data-active={activeTab === item.id}
                    aria-current={activeTab === item.id ? "page" : undefined}
                    onClick={() => handleTabChange(item.id)}
                  >
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                    {item.count ? <em className={cx(activeTab === item.id && "hot")}>{item.count}</em> : null}
                  </button>
                ))}
              </nav>

              <p className="ib-sec rv" style={{ "--i": 6 } as React.CSSProperties}>
                File types
              </p>
              <div className="ib-labels fmx-labels">
                {FILE_CATEGORIES.map((cat, i) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={cx("ib-label rv", categoryFilter === cat.id && "on")}
                    style={{ "--i": 7 + i, "--lt": cat.tone } as React.CSSProperties}
                    aria-pressed={categoryFilter === cat.id}
                    onClick={() => setCategoryFilter((current) => (current === cat.id ? "all" : cat.id))}
                  >
                    <i />
                    <span>{cat.label}</span>
                    <em>{categoryCounts[cat.id]}</em>
                  </button>
                ))}
              </div>

              <div className="ib-health fmx-storage rv" style={{ "--i": 14 } as React.CSSProperties} aria-label={`${formatBytes(storageUsed)} of ${formatBytes(storageTotal)} used`}>
                <div>
                  <small>Storage</small>
                  <strong>{storagePercentage}%</strong>
                </div>
                <TplProgress value={storagePercentage} color="var(--accent)" />
                <p className="fmx-storage-line">
                  {formatBytes(storageUsed)} used of {formatBytes(storageTotal)}
                </p>
                <ul className="fmx-breakdown">
                  {breakdown.map((item) => (
                    <li key={item.label} style={{ "--lt": item.tone } as React.CSSProperties}>
                      <i />
                      <span>{item.label}</span>
                      <b>{storageUsed > 0 ? Math.round((item.value / storageUsed) * 100) : 0}%</b>
                    </li>
                  ))}
                </ul>
                <button type="button" className="btn soft sm block">
                  <Icon name="bolt" size={14} />
                  Upgrade Storage
                </button>
              </div>

              <div className="fmx-owner">
                <span className="fmx-avatar">{profile.initials}</span>
                <div>
                  <strong title={profile.name}>{profile.name}</strong>
                  <small title={profile.role}>{profile.role}</small>
                </div>
              </div>
            </Card>

            {/* Files — template Contacts table card */}
            <Card className="fmx-main" d={380}>
              <div className="toolbar fmx-toolbar">
                <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Search files and folders..." />
                <span className="grow" />
                <TplSelect
                  value={categoryFilter}
                  onChange={(value: string) => setCategoryFilter(value as "all" | FileCategory)}
                  icon="filter"
                  label="File type"
                  options={[{ value: "all", label: "All file types" }, ...FILE_CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label }))]}
                />
                <TplSelect
                  value={sortBy}
                  onChange={(value: string) => {
                    setSortBy(value);
                    setSortOrder("desc");
                  }}
                  icon="sort"
                  label="Sort by"
                  align="end"
                  options={[
                    { value: "modified", label: "Date Modified" },
                    { value: "name", label: "Name" },
                    { value: "size", label: "Size" },
                  ]}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={sortOrder === "asc" ? "Sort descending" : "Sort ascending"}
                  data-tip={sortOrder === "asc" ? "Ascending" : "Descending"}
                  onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                >
                  <Icon name={sortOrder === "asc" ? "arrowUp" : "arrowDown"} size={17} />
                </button>
                <Segmented
                  iconOnly
                  size="sm"
                  label="File layout"
                  value={viewMode}
                  onChange={(value: string) => setViewMode(value as "grid" | "list")}
                  items={[
                    { value: "grid", label: "Grid view", icon: "grid" },
                    { value: "list", label: "List view", icon: "list" },
                  ]}
                />
              </div>

              {categoryFilter !== "all" ? (
                <div className="fmx-filters">
                  <button type="button" className="filter-chip" onClick={() => setCategoryFilter("all")}>
                    <Icon name="filter" size={14} />
                    {categoryMeta(categoryFilter).label}
                    <Icon name="close" size={13} stroke={2.4} />
                  </button>
                </div>
              ) : null}

              {someOn ? (
                <div className="bulkbar fmx-bulk">
                  <TplCheckbox checked mixed={!allOn} onChange={() => setSelectedItems([])} label="Clear selection" />
                  <span className="grow">{selectedItems.length} selected</span>
                  {!isTrashView ? (
                    <>
                      <button type="button" className="btn sm outline" onClick={handleBulkDownload}>
                        <Icon name="download" size={15} />
                        Download
                      </button>
                      <button type="button" className="btn sm outline" onClick={handleBulkShare}>
                        <Icon name="share" size={15} />
                        Share
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn sm outline" onClick={handleBulkRestore}>
                      <Icon name="replay" size={15} />
                      Restore
                    </button>
                  )}
                  <button type="button" className="btn sm danger" onClick={() => setBulkDeleteOpen(true)}>
                    <Icon name="trash" size={15} />
                    {isTrashView ? "Delete Permanently" : "Delete"}
                  </button>
                </div>
              ) : null}

              <div className="fmx-body">
                {loading && !hasItems ? (
                  <TplLoading label="Loading files…" />
                ) : !hasItems ? (
                  <RoofEmpty
                    art={emptyArt}
                    title="No files found"
                    body={
                      isTrashView
                        ? "Trash is empty. Permanently deleted items disappear from here."
                        : searchTerm
                          ? `No files match "${searchTerm}". Try a different search term.`
                          : categoryFilter !== "all"
                            ? `No ${categoryMeta(categoryFilter).label.toLowerCase()} here yet. Upload site photos, inspection reports, estimates or contracts to keep the job file complete.`
                            : "This folder is empty. Upload files or create a new folder to get started."
                    }
                    action={
                      !isTrashView ? (
                        <div className="fmx-empty-actions">
                          {canUploadFiles && (
                          <button type="button" className="btn accent" onClick={handleUploadClick}>
                            <Icon name="upload" size={16} />
                            Upload Files
                          </button>
                          )}
                          {canCreateFolders && (
                          <button type="button" className="btn outline" onClick={() => setShowCreateFolder(true)}>
                            <Icon name="plus" size={16} />
                            New Folder
                          </button>
                          )}
                        </div>
                      ) : undefined
                    }
                  />
                ) : viewMode === "grid" ? (
                  <>
                    {filteredFolders.length > 0 && (
                      <section className="fmx-section">
                        <header className="fmx-sec">
                          <h2>Folders</h2>
                          <span>{filteredFolders.length} folders</span>
                        </header>
                        <div className="fmx-grid">
                          {shownFolders.map((folder, index) => (
                            <FolderTile
                              key={folder.id}
                              folder={folder}
                              index={index}
                              isSelected={selectedItems.includes(folder.id)}
                              inTrash={isTrashView}
                              actions={itemActions(folder)}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                    {shownFiles.length > 0 && (
                      <section className="fmx-section">
                        <header className="fmx-sec">
                          <h2>Files</h2>
                          <span>{filteredFiles.length} files</span>
                        </header>
                        <div className="fmx-grid">
                          {shownFiles.map((file, index) => (
                            <FileTile
                              key={file.id}
                              file={file}
                              index={index}
                              isSelected={selectedItems.includes(file.id)}
                              inTrash={isTrashView}
                              actions={itemActions(file)}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  <div className="table-wrap">
                    <table className="table ct-table fmx-table">
                      <thead>
                        <tr>
                          <th className="th-check">
                            <TplCheckbox checked={allOn} mixed={!allOn && someOn} onChange={handleSelectAll} label="Select all files" />
                          </th>
                          <th>Name</th>
                          <th className="hide-sm">Type</th>
                          <th className="hide-md">Access</th>
                          <th className="hide-sm">Modified</th>
                          <th className="hide-md">Owner</th>
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {shownItems.map((item, index) => (
                          <ItemRow
                            key={`${item.type}-${item.id}`}
                            item={item}
                            index={index}
                            isSelected={selectedItems.includes(item.id)}
                            inTrash={isTrashView}
                            actions={itemActions(item)}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {hasItems && hiddenCount > 0 ? (
                  <div className="fmx-more">
                    <button type="button" className="btn outline sm" onClick={() => setRenderLimit((limit) => limit + FILE_PAGE_SIZE)}>
                      Show more ({hiddenCount} remaining)
                    </button>
                  </div>
                ) : null}
              </div>
            </Card>
          </div>
        </TplPage>
      </div>

      {/* Drag Overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fmx-drag pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-primary/10 backdrop-blur-sm"
          >
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="fmx-drag-card">
              <span className="fmx-drag-ic">
                <CloudUpload size={36} />
              </span>
              <h2>Drop files here</h2>
              <p>Release to upload site photos, reports and documents</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Progress */}
      <AnimatePresence>
        {uploadingFiles.length > 0 && (
          <UploadProgress
            files={uploadingFiles}
            onCancel={(id) => {
              setUploadingFiles((prev) => prev.filter((f) => f.id !== id));
            }}
            onClose={() => {
              setUploadingFiles([]);
            }}
          />
        )}
      </AnimatePresence>

      {/* Create Folder Dialog */}
      <CreateFolderDialog
        isOpen={showCreateFolder}
        onClose={() => setShowCreateFolder(false)}
        onCreate={handleCreateFolder}
      />

      {/* Share Dialog */}
      <ShareDialog
        isOpen={showShareDialog}
        onClose={() => {
          setShowShareDialog(false);
          setShareItem(null);
        }}
        item={shareItem}
      />

      {/* File Preview Dialog */}
      <FilePreviewDialog
        isOpen={showPreview}
        onClose={() => {
          setShowPreview(false);
          setPreviewFile(null);
        }}
        file={previewFile}
        onDownload={() => {
          if (previewFile) handleDownload(previewFile);
        }}
      />

      {/* Rename Dialog */}
      <Dialog open={!!renameItem} onOpenChange={(open) => { if (!open) setRenameItem(null); }}>
        <DialogContent className="sm:max-w-[440px] rounded-md">
          <DialogHeader>
            <DialogTitle>Rename {renameItem?.type}</DialogTitle>
            <DialogDescription>Give "{renameItem?.name}" a clearer name, such as the job address or document type.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void handleRename();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="file-manager-rename">Name</Label>
              <Input id="file-manager-rename" value={renameValue} autoFocus onChange={(event) => setRenameValue(event.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRenameItem(null)}>Cancel</Button>
              <Button type="submit" disabled={renaming || !renameValue.trim()}>
                <Pencil size={15} className="mr-2" />
                Rename
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Move Dialog */}
      <Dialog open={!!moveItem} onOpenChange={(open) => { if (!open) setMoveItem(null); }}>
        <DialogContent className="sm:max-w-[440px] rounded-md">
          <DialogHeader>
            <DialogTitle>Move file</DialogTitle>
            <DialogDescription>Choose the job or folder for "{moveItem?.name}".</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Destination</Label>
            <Select value={moveTarget} onValueChange={setMoveTarget}>
              <SelectTrigger aria-label="Destination folder"><SelectValue placeholder="Choose a folder" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="root">{linkedRecordLabel} (top level)</SelectItem>
                {moveFolders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>{folder.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setMoveItem(null)}>Cancel</Button>
            <Button type="button" disabled={moving} onClick={() => void handleMove()}>
              <FolderInput size={15} className="mr-2" />
              Move
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">
              {isTrashView ? `Delete ${deleteItem?.type} permanently?` : `Delete ${deleteItem?.type}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isTrashView
                ? `Are you sure you want to permanently delete "${deleteItem?.name}"? This action cannot be undone.`
                : `Are you sure you want to delete "${deleteItem?.name}"? This action can be undone from the trash.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md"
            >
              <Trash2 size={16} className="mr-2" />
              {isTrashView ? "Delete Permanently" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">
              {isTrashView ? `Permanently delete ${selectedItems.length} item(s)?` : `Delete ${selectedItems.length} item(s)?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isTrashView
                ? "The selected items will be permanently deleted. This action cannot be undone."
                : "The selected items will be moved to trash. You can restore them from the trash."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setBulkDeleteOpen(false);
                void handleBulkDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md"
            >
              <Trash2 size={16} className="mr-2" />
              {isTrashView ? "Delete Permanently" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default FileManagerPage;
