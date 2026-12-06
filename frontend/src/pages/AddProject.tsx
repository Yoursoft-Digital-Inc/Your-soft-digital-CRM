// src/pages/AddProject.tsx
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { createProject, updateProject, getProjectById } from "@/features/projects";
import { getClients } from "@/features/clients/services/clients-service";
import { getEmployees } from "@/features/users/services/users-service";

// ============================================
// TYPES
// ============================================

interface TeamMember {
  id: string | number;
  name: string;
  role: string;
  avatar?: string;
}

interface Milestone {
  id: number;
  title: string;
  dueDate: string;
  completed: boolean;
}

interface User {
  firstName: string;
  lastName: string;
}

const toIdString = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const candidate = record.id ?? record.value ?? record.uuid;
    if (typeof candidate === "string" || typeof candidate === "number") {
      return String(candidate);
    }
  }
  return "";
};

const toDisplayString = (value: unknown, fallback = ""): string => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim() || fallback;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const direct =
      (typeof record.name === "string" && record.name)
      || (typeof record.clientName === "string" && record.clientName)
      || (typeof record.companyName === "string" && record.companyName)
      || (typeof record.label === "string" && record.label);
    if (direct && direct.trim()) return direct.trim();

    const firstName = typeof record.firstName === "string" ? record.firstName : "";
    const lastName = typeof record.lastName === "string" ? record.lastName : "";
    const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();
    if (fullName) return fullName;
  }
  return fallback;
};

// ============================================
// CONSTANTS
// ============================================

const statusOptions = [
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "WARRANTY_WORK", label: "Warranty Work" },
];

const priorityOptions = [
  { value: "LOW", label: "Low", selected: "border-line-2 bg-soft text-ink-2" },
  { value: "NORMAL", label: "Normal", selected: "border-primary bg-primary-soft text-primary" },
  { value: "HIGH", label: "High", selected: "border-[#ff9f43] bg-warning-soft text-[#e08b28]" },
  { value: "URGENT", label: "Urgent", selected: "border-[#ff1e20] bg-destructive-soft text-[#e02020]" },
  { value: "EMERGENCY", label: "Emergency", selected: "border-[#c9184a] bg-pink-soft text-[#c9184a]" },
];

const categoryOptions = [
  "Web Development",
  "Mobile App",
  "UI/UX Design",
  "Marketing",
  "Consulting",
  "Integration",
  "Maintenance",
  "Other",
];

// ============================================
// UTILITY FUNCTIONS
// ============================================

const getInitials = (name: string) => {
  if (!name) return "??";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const chipBase =
  "inline-flex items-center gap-2 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors";
const tile = "rounded-[12px] border border-border bg-card p-3 shadow-[0_1px_3px_rgba(30,20,90,0.04)]";

// ============================================
// SECTION CARD COMPONENT
// ============================================

const SectionCard = ({
  title,
  description,
  icon,
  children,
  badge,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string;
  description: string;
  icon: string;
  children: React.ReactNode;
  badge?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <article className="ci-details-card">
      <div
        className={cn("ci-card-head", collapsible && "cursor-pointer select-none")}
        onClick={() => collapsible && setIsOpen((current) => !current)}
      >
        <div className="ci-card-icon">
          <i className={icon} aria-hidden="true" />
        </div>
        <div className="ci-card-titles">
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {badge ? <span className="rp-tag purple">{badge}</span> : null}
          {collapsible ? (
            <span className="text-xs text-muted-foreground">
              <i className={isOpen ? "fa-solid fa-chevron-up" : "fa-solid fa-chevron-down"} aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};

// ============================================
// TEAM MEMBER SELECTOR COMPONENT
// ============================================

const TeamMemberSelector = ({
  selectedMembers,
  onToggle,
  members,
}: {
  selectedMembers: (string | number)[];
  onToggle: (id: string | number) => void;
  members: TeamMember[];
}) => {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {members.map((member, index) => {
        const isSelected = selectedMembers.includes(member.id);
        return (
          <motion.div
            key={String(member.id)}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.03 }}
            role="button"
            tabIndex={0}
            onClick={() => onToggle(member.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onToggle(member.id); }}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-[10px] border p-3 transition-colors select-none",
              isSelected
                ? "border-primary bg-primary-soft shadow-[0_0_0_3px_rgba(108,92,231,0.10)]"
                : "border-border bg-card hover:border-line-2"
            )}
          >
            <div className="relative">
              <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-primary-soft text-xs font-bold text-primary">
                {getInitials(member.name)}
              </div>
              {isSelected && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[8px] text-white">
                  <i className="fa-solid fa-check" aria-hidden="true" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-foreground">{member.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{member.role}</p>
            </div>
            <span
              className={cn(
                "flex h-4 w-4 flex-none items-center justify-center rounded border-2 text-[8px] transition-colors",
                isSelected ? "border-primary bg-primary text-white" : "border-border bg-card"
              )}
            >
              {isSelected ? <i className="fa-solid fa-check" aria-hidden="true" /> : null}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
};

// ============================================
// MILESTONE EDITOR COMPONENT
// ============================================

const MilestoneEditor = ({
  milestones,
  onAdd,
  onRemove,
  onUpdate,
}: {
  milestones: Milestone[];
  onAdd: () => void;
  onRemove: (id: number) => void;
  onUpdate: (id: number, field: string, value: any) => void;
}) => {
  return (
    <div className="space-y-3">
      <AnimatePresence>
        {milestones.map((milestone, index) => (
          <motion.div
            key={milestone.id}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: -16 }}
            className="group flex items-center gap-3 rounded-[12px] border border-border bg-primary-soft p-3"
          >
            <span className="ir-step flex-none">{index + 1}</span>
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="ci-field">
                <label>Milestone title</label>
                <input
                  className="ci-input"
                  style={{ paddingLeft: 14 }}
                  value={milestone.title}
                  onChange={(e) => onUpdate(milestone.id, "title", e.target.value)}
                  placeholder="Milestone title"
                />
              </div>
              <div className="ci-field">
                <label>Due date</label>
                <input
                  type="date"
                  className="ci-input"
                  style={{ paddingLeft: 14 }}
                  value={milestone.dueDate}
                  onChange={(e) => onUpdate(milestone.id, "dueDate", e.target.value)}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onRemove(milestone.id)}
              className="rounded-[8px] p-2 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-[#ff1e20]"
              aria-label="Remove milestone"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>

      <button type="button" onClick={onAdd} className="rp-column-footer-add-btn">
        <i className="fa-solid fa-plus" aria-hidden="true" />
        Add Milestone
      </button>
    </div>
  );
};

// ============================================
// TAG INPUT COMPONENT
// ============================================

const TagInput = ({
  tags,
  onAdd,
  onRemove,
}: {
  tags: string[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}) => {
  const [input, setInput] = useState("");

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && input.trim()) {
      e.preventDefault();
      if (!tags.includes(input.trim())) {
        onAdd(input.trim());
      }
      setInput("");
    }
  };

  return (
    <div className="space-y-3">
      <div className="ci-field">
        <label htmlFor="project-tags">Add tag</label>
        <div className="ci-control">
          <i className="fa-solid fa-hashtag ci-lead" aria-hidden="true" />
          <input
            id="project-tags"
            className="ci-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type and press Enter to add tags"
          />
        </div>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <AnimatePresence>
            {tags.map((tag) => (
              <motion.span
                key={tag}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="rp-tag purple"
              >
                <i className="fa-solid fa-hashtag" aria-hidden="true" />
                {tag}
                <button
                  type="button"
                  onClick={() => onRemove(tag)}
                  className="ml-1 rounded p-0.5 transition-colors hover:bg-primary/20"
                  aria-label={`Remove ${tag}`}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

// ============================================
// FILE UPLOAD COMPONENT
// ============================================

const FileUploadZone = ({
  files,
  onAdd,
  onRemove,
}: {
  files: File[];
  onAdd: (files: FileList) => void;
  onRemove: (index: number) => void;
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length) {
      onAdd(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  return (
    <div className="space-y-3">
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className="ir-upload"
        style={isDragging ? { borderColor: "#4413f6", background: "#f3f0ff" } : undefined}
      >
        <input
          type="file"
          multiple
          onChange={(e) => e.target.files && onAdd(e.target.files)}
          className="hidden"
          id="file-upload"
        />
        <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
        <h3>Upload Project Files</h3>
        <p>Drag &amp; drop files here or</p>
        <label htmlFor="file-upload" className="ir-browse">
          Browse Files
        </label>
        <small>PDF, DOC, spreadsheets and images</small>
      </div>

      {files.length > 0 && (
        <div className="space-y-2">
          <AnimatePresence>
            {files.map((file, index) => (
              <motion.div
                key={`${file.name}-${index}`}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                className={cn(tile, "flex items-center gap-3")}
              >
                <div className="flex h-9 w-9 flex-none items-center justify-center rounded-[8px] bg-primary-soft text-primary">
                  <i
                    className={
                      file.type.includes("image")
                        ? "fa-regular fa-image"
                        : file.type.includes("spreadsheet") || file.name.endsWith(".xlsx")
                          ? "fa-regular fa-file-excel"
                          : "fa-regular fa-file-lines"
                    }
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">{file.name}</p>
                  <p className="text-[11px] text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  className="rounded-[8px] p-2 text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-[#ff1e20]"
                  aria-label={`Remove ${file.name}`}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

// ============================================
// PROGRESS INDICATOR COMPONENT
// ============================================

const ProgressIndicator = ({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">Project Progress</span>
        <span className="text-sm font-bold text-primary">{value}%</span>
      </div>
      <div className="relative">
        <div className="ir-progress-track">
          <motion.span
            initial={{ width: 0 }}
            animate={{ width: `${value}%` }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </div>
        <Slider
          value={[value]}
          onValueChange={(v) => onChange(v[0])}
          max={100}
          step={5}
          className="absolute inset-0 opacity-0"
        />
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>Not Started</span>
        <span>In Progress</span>
        <span>Completed</span>
      </div>
    </div>
  );
};

// ============================================
// MAIN COMPONENT
// ============================================

const AddProjectPage = () => {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id: string }>();
  const isEditMode = Boolean(editId);
  const { toast } = useToast();

  // Edit loading
  const [editLoading, setEditLoading] = useState(false);

  // Sidebar
  const [user, setUser] = useState<User | null>(null);

  // Form State
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [clientId, setClientId] = useState("");
  const [projectManager, setProjectManager] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [priority, setPriority] = useState("NORMAL");
  const [progress, setProgress] = useState(0);
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [budget, setBudget] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [selectedTeamMembers, setSelectedTeamMembers] = useState<(string | number)[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [sendNotification, setSendNotification] = useState(true);

  // UI State
  const [submitting, setSubmitting] = useState(false);
  const [saveAsDraft, setSaveAsDraft] = useState(false);

  // ============================================
  // EFFECTS
  // ============================================

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error("Failed to parse user data");
      }
    }
  }, []);

  // Data from API
  const [apiClients, setApiClients] = useState<{ id: string; name: string }[]>([]);
  const [apiTeamMembers, setApiTeamMembers] = useState<TeamMember[]>([]);

  useEffect(() => {
    const fetchDropdownData = async () => {
      try {
        const clientsData = await getClients();
        setApiClients(
          (clientsData || [])
            .map((c: any) => ({
              id: toIdString(c?.id ?? c?.Id),
              name: toDisplayString(c?.clientName ?? c?.companyName ?? c?.name ?? c?.Name, "Unnamed Client"),
            }))
            .filter((c) => c.id.length > 0)
        );
      } catch {
        console.error("Failed to load clients");
      }
      try {
        const employeesData = await getEmployees();
        setApiTeamMembers(
          (employeesData || [])
            .map((emp: any) => {
              const firstName = toDisplayString(emp?.user?.firstName ?? emp?.firstName);
              const lastName = toDisplayString(emp?.user?.lastName ?? emp?.lastName);
              const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();

              return {
                id: toIdString(emp?.id ?? emp?.Id),
                name: fullName || toDisplayString(emp?.email, "Employee"),
                role: toDisplayString(emp?.position ?? emp?.jobTitle ?? emp?.role, "Team Member"),
              };
            })
            .filter((member) => member.id.length > 0)
        );
      } catch {
        console.error("Failed to load team members");
      }
    };
    fetchDropdownData();
  }, []);

  // ============================================
  // EDIT: FETCH EXISTING PROJECT DATA
  // ============================================

  useEffect(() => {
    if (!editId) return;
    const fetchProject = async () => {
      setEditLoading(true);
      try {
        const p = await getProjectById(editId);
        if (p) {
          setName(p.name || "");
          setDescription(p.description || "");
          setClientId(p.client?.id || "");
          setStatus((p.status as string) || "PENDING");
          setPriority((p.priority as string) || "NORMAL");
          setProgress(p.completionPercentage || p.progress || 0);
          if (p.estimatedStartDate || p.startDate || p.actualStartDate) {
            const d = p.estimatedStartDate || p.startDate || p.actualStartDate;
            setStartDate(d ? d.split("T")[0] : "");
          }
          if (p.estimatedEndDate || p.dueDate || p.endDate) {
            const d = p.estimatedEndDate || p.dueDate || p.endDate;
            setDueDate(d ? d.split("T")[0] : "");
          }
          if (p.budget) setBudget(String(p.budget));
          if (p.projectType) setCategory(p.projectType);
        }
      } catch (err) {
        console.error("Failed to load project for editing", err);
        toast({ title: "Error", description: "Could not load project data", variant: "destructive" });
      } finally {
        setEditLoading(false);
      }
    };
    fetchProject();
  }, [editId, toast]);

  // ============================================
  // HANDLERS
  // ============================================

  const handleTeamMemberToggle = (id: string | number) => {
    setSelectedTeamMembers((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleAddMilestone = () => {
    setMilestones((prev) => [
      ...prev,
      { id: Date.now(), title: "", dueDate: "", completed: false },
    ]);
  };

  const handleRemoveMilestone = (id: number) => {
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const handleUpdateMilestone = (id: number, field: string, value: any) => {
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const handleAddTag = (tag: string) => {
    setTags((prev) => [...prev, tag]);
  };

  const handleRemoveTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleAddFiles = (fileList: FileList) => {
    setFiles((prev) => [...prev, ...Array.from(fileList)]);
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const validateForm = () => {
    if (!name.trim()) {
      toast({
        title: "Validation Error",
        description: "Please enter a project title",
        variant: "destructive",
      });
      return false;
    }
    if (!clientId) {
      toast({
        title: "Validation Error",
        description: "Please select a client",
        variant: "destructive",
      });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent, isDraft = false) => {
    e.preventDefault();

    if (!isDraft && !validateForm()) return;

    setSubmitting(true);
    setSaveAsDraft(isDraft);

    try {
      const projectData = {
        projectTitle: name,
        description: description || null,
        clientId: clientId || null,
        projectManagerId: projectManager || null,
        status: isDraft ? "DRAFT" : status,
        priority,
        progressPercentage: Number(progress),
        startDate: startDate ? new Date(startDate).toISOString() : null,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        budget: budget ? parseFloat(budget) : null,
        estimatedHours: estimatedHours ? parseInt(estimatedHours) : null,
        category: category || null,
        tags,
        teamMembers: selectedTeamMembers.map(String),
        milestones: milestones
          .filter(m => m.title && m.title.trim().length > 0)
          .map(m => ({
            title: m.title.trim(),
            dueDate: m.dueDate ? new Date(m.dueDate).toISOString() : null,
            isCompleted: m.completed || false,
          })),
        notifyTeamMembers: sendNotification,
      };

      if (isEditMode && editId) {
        await updateProject(editId, projectData as Record<string, unknown>);
      } else {
        await createProject(projectData as Record<string, unknown>);
      }

      toast({
        title: isEditMode ? "Project Updated" : isDraft ? "Draft Saved" : "Project Created",
        description: isEditMode
          ? "Your project has been updated successfully"
          : isDraft
            ? "Your project has been saved as a draft"
            : "Your project has been created successfully",
      });

      navigate("/projects");
    } catch (err: any) {
      console.error("Failed to save project", err);
      toast({
        title: "Error",
        description: `Failed to ${isEditMode ? "update" : "create"} project: ` + (err?.message || err),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
      setSaveAsDraft(false);
    }
  };

  // ============================================
  // RENDER
  // ============================================

  const selectedClientName = apiClients.find((client) => client.id === clientId)?.name || "Not selected";
  const selectedStatusLabel = statusOptions.find((option) => option.value === status)?.label || "Pending";
  const ownerName = user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Workspace user" : "Workspace user";

  return (
    <div className="content-area ap-page">
      <form onSubmit={(e) => handleSubmit(e, false)}>
        {/* ===== HERO ===== */}
        <section className="ir-hero">
          <div className="ir-hero-copy">
            <div className="ir-hero-art" aria-hidden="true">
              <img
                src="/assets/zodo-reference/purple-roof-house.svg"
                alt=""
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="ir-title">
                {isEditMode ? "Edit" : "Create"} <span>{isEditMode ? "Project" : "New Project"}</span>
              </h1>
              <p className="ir-subtitle">
                {isEditMode
                  ? "Update the scope, schedule, crew, and budget for this project."
                  : "Fill in the details to start a new project."}
              </p>
            </div>
          </div>
          <div className="ir-hero-actions">
            <button type="button" className="ir-btn-ghost" onClick={() => navigate("/projects")}>
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              className="ir-btn-ghost"
              disabled={submitting && saveAsDraft}
              onClick={(e) => handleSubmit(e, true)}
            >
              {submitting && saveAsDraft ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <i className="fa-regular fa-floppy-disk" aria-hidden="true" />
                  Save Draft
                </>
              )}
            </button>
            <button type="submit" className="ir-btn-primary" disabled={submitting || editLoading}>
              {submitting && !saveAsDraft ? (
                <>
                  <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check" aria-hidden="true" />
                  {isEditMode ? "Update Project" : "Create Project"}
                </>
              )}
            </button>
          </div>
        </section>

        <div className="ir-workspace">
          {/* ===== MAIN COLUMN ===== */}
          <div className="ir-form-col">
            <SectionCard
              title="Basic Information"
              description="Name, client, and ownership for this project."
              icon="fa-regular fa-file-lines"
            >
              <div className="ci-form-grid">
                <div className="ci-field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="project-title">
                    Project Title <span className="ci-req">*</span>
                  </label>
                  <div className="ci-control">
                    <i className="fa-solid fa-briefcase ci-lead" aria-hidden="true" />
                    <input
                      id="project-title"
                      className="ci-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter project title"
                      required
                    />
                  </div>
                </div>

                <div className="ci-field">
                  <label htmlFor="project-client">
                    Client <span className="ci-req">*</span>
                  </label>
                  <select
                    id="project-client"
                    className="ci-select"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                  >
                    <option value="">Select client</option>
                    {apiClients.map((client) => (
                      <option key={client.id} value={String(client.id)}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ci-field">
                  <label htmlFor="project-category">Category</label>
                  <select
                    id="project-category"
                    className="ci-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ci-field" style={{ gridColumn: "span 2" }}>
                  <label htmlFor="project-manager">Project Manager</label>
                  <select
                    id="project-manager"
                    className="ci-select"
                    value={projectManager}
                    onChange={(e) => setProjectManager(e.target.value)}
                  >
                    <option value="">Assign project manager</option>
                    {apiTeamMembers.map((member) => (
                      <option key={member.id} value={String(member.id)}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ci-field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="project-description">Description</label>
                  <textarea
                    id="project-description"
                    className="ci-textarea"
                    style={{ paddingLeft: 14 }}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the project scope, objectives, and key deliverables..."
                    rows={4}
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Timeline & Progress"
              description="Start date, due date, and how far along the job is."
              icon="fa-regular fa-calendar"
            >
              <div className="ci-form-grid">
                <div className="ci-field" style={{ gridColumn: "span 2" }}>
                  <label htmlFor="project-start">Start Date</label>
                  <div className="ci-control">
                    <i className="fa-regular fa-calendar-days ci-lead" aria-hidden="true" />
                    <input
                      id="project-start"
                      type="date"
                      className="ci-input"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="ci-field" style={{ gridColumn: "span 2" }}>
                  <label htmlFor="project-due">Due Date</label>
                  <div className="ci-control">
                    <i className="fa-regular fa-calendar-check ci-lead" aria-hidden="true" />
                    <input
                      id="project-due"
                      type="date"
                      className="ci-input"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ gridColumn: "1 / -1" }} className="rounded-[12px] border border-border bg-primary-soft p-4">
                  <ProgressIndicator value={progress} onChange={setProgress} />
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Milestones"
              description="Key checkpoints the client and crew track together."
              icon="fa-solid fa-flag-checkered"
              collapsible
              badge={`${milestones.length} milestones`}
            >
              <MilestoneEditor
                milestones={milestones}
                onAdd={handleAddMilestone}
                onRemove={handleRemoveMilestone}
                onUpdate={handleUpdateMilestone}
              />
            </SectionCard>

            <SectionCard
              title="Team Members"
              description="Assign the crew and office staff working this project."
              icon="fa-solid fa-user-group"
              collapsible
              badge={`${selectedTeamMembers.length} selected`}
            >
              <TeamMemberSelector
                selectedMembers={selectedTeamMembers}
                onToggle={handleTeamMemberToggle}
                members={apiTeamMembers}
              />
            </SectionCard>

            <SectionCard
              title="Attachments"
              description="Contracts, permits, photos, and supporting documents."
              icon="fa-regular fa-paperclip"
              collapsible
              defaultOpen={false}
              badge={files.length > 0 ? `${files.length} files` : undefined}
            >
              <FileUploadZone files={files} onAdd={handleAddFiles} onRemove={handleRemoveFile} />
            </SectionCard>
          </div>

          {/* ===== ASIDE ===== */}
          <aside className="ir-aside">
            <SectionCard
              title="Status & Priority"
              description="Where this project sits right now."
              icon="fa-solid fa-flag"
            >
              <div className="space-y-4">
                <div className="ci-field">
                  <label htmlFor="project-status">Status</label>
                  <select
                    id="project-status"
                    className="ci-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ci-field">
                  <label>Priority</label>
                  <div className="grid grid-cols-2 gap-2">
                    {priorityOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPriority(opt.value)}
                        className={cn(
                          chipBase,
                          "justify-center",
                          priority === opt.value
                            ? opt.selected
                            : "border-border bg-card text-muted-foreground hover:border-line-2"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Budget & Time"
              description="Planned spend and estimated effort."
              icon="fa-solid fa-dollar-sign"
            >
              <div className="space-y-4">
                <div className="ci-field">
                  <label htmlFor="project-budget">Budget</label>
                  <div className="ci-control">
                    <i className="fa-solid fa-dollar-sign ci-lead" aria-hidden="true" />
                    <input
                      id="project-budget"
                      type="number"
                      className="ci-input"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="ci-field">
                  <label htmlFor="project-hours">Estimated Hours</label>
                  <div className="ci-control">
                    <i className="fa-regular fa-clock ci-lead" aria-hidden="true" />
                    <input
                      id="project-hours"
                      type="number"
                      className="ci-input"
                      value={estimatedHours}
                      onChange={(e) => setEstimatedHours(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Tags" description="Internal labels for reporting and filters." icon="fa-solid fa-tag">
              <TagInput tags={tags} onAdd={handleAddTag} onRemove={handleRemoveTag} />
            </SectionCard>

            <SectionCard
              title="Notifications"
              description="Email the team when this project changes."
              icon="fa-regular fa-bell"
            >
              <div className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-primary-soft p-3">
                <div>
                  <p className="text-xs font-bold text-foreground">Notify Team Members</p>
                  <p className="text-[11px] text-muted-foreground">
                    {isEditMode ? "Send email notifications when updated" : "Send email notifications when created"}
                  </p>
                </div>
                <label className="ci-toggle">
                  <input
                    type="checkbox"
                    checked={sendNotification}
                    onChange={(e) => setSendNotification(e.target.checked)}
                    aria-label="Notify team members"
                  />
                  <span className="ci-knob" />
                </label>
              </div>
            </SectionCard>

            <article className="ir-summary-card">
              <h3>Project Snapshot</h3>
              <dl className="ir-summary-list">
                <div>
                  <dt>Title</dt>
                  <dd>{name.trim() || "Untitled project"}</dd>
                </div>
                <div>
                  <dt>Client</dt>
                  <dd>{selectedClientName}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{selectedStatusLabel}</dd>
                </div>
                <div>
                  <dt>Priority</dt>
                  <dd>{priorityOptions.find((option) => option.value === priority)?.label || "Normal"}</dd>
                </div>
                <div>
                  <dt>Progress</dt>
                  <dd>{progress}%</dd>
                </div>
                <div>
                  <dt>Team</dt>
                  <dd>{selectedTeamMembers.length} members</dd>
                </div>
                <div>
                  <dt>Prepared By</dt>
                  <dd>{ownerName}</dd>
                </div>
              </dl>
              <div className="ir-progress-row mt-4">{progress}% Complete</div>
              <div className="ir-progress-track">
                <span style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }} />
              </div>
            </article>

            <article className="ir-status-card">
              <div className="ir-status-icon">
                <i className="fa-solid fa-circle-info" aria-hidden="true" />
              </div>
              <div>
                <h3>{isEditMode ? "Editing an existing project" : "Draft-friendly form"}</h3>
                <p>
                  {isEditMode
                    ? "Changes apply immediately after you update the project."
                    : "Save as a draft any time — required fields are only enforced when you create the project."}
                </p>
              </div>
            </article>

            <article className="ir-summary-card">
              <div className="ir-quick-actions">
                <button type="button" className="ir-quick purple" onClick={() => navigate("/projects")}>
                  <i className="fa-solid fa-briefcase" aria-hidden="true" /> Back to Projects
                </button>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                Tip: use a specific title such as client/property plus scope, for example “Smith Residence - Roof Replacement”.
              </p>
            </article>
          </aside>
        </div>
      </form>
    </div>
  );
};

export default AddProjectPage;
