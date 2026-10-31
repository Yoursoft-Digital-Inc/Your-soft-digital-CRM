import { openProductTour } from "@/features/guidance/events";
// src/pages/HelpCenter.tsx

import { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { cn } from "@/lib/utils";
import "./help-center-reference.css";
import { useToast } from "@/hooks/use-toast";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { TutorialDialog } from "@/components/help/TutorialDialog";
import {
    Search,
    BookOpen,
    Users,
    Sparkles,
    Plug,
    CreditCard,
    Shield,
    ChevronDown,
    ChevronRight,
    Play,
    MessageSquare,
    Mail,
    Phone,
    CheckCircle2,
    Clock,
    AlertTriangle,
    XCircle,
    Keyboard,
    Megaphone,
    ThumbsUp,
    ThumbsDown,
    Send,
    ExternalLink,
    HelpCircle,
    Zap,
    BarChart3,
    FileText,
    UserCog,
    Receipt,
    Target,
    Calendar,
    FolderKanban,
    Settings,
    ArrowUpRight,
    X,
    Star,
    Gift,
    Bug,
    Lightbulb,
    type LucideIcon,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

interface QuickStartCard {
    id: string;
    title: string;
    description: string;
    icon: LucideIcon;
    color: string;
    bgColor: string;
}

interface KBArticle {
    id: string;
    title: string;
    content: string;
    category: string;
}

interface FAQItem {
    id: string;
    question: string;
    answer: string;
}

interface VideoTutorial {
    id: string;
    title: string;
    duration: string;
    description: string;
    icon: LucideIcon;
    category: string;
}

interface ShortcutItem {
    keys: string[];
    action: string;
}

interface WorkflowEntry {
    id: string;
    title: string;
    description: string;
    route: string;
}

// ============================================
// DATA
// ============================================

const quickStartCards: QuickStartCard[] = [
    { id: "getting-started", title: "Getting Started", description: "Workspace settings and team access", icon: Zap, color: "text-[#0891B2]", bgColor: "bg-[#0891B2]/8" },
    { id: "crm-basics", title: "CRM Basics", description: "Homeowner leads, clients, and pipeline stages", icon: Target, color: "text-[#16A34A]", bgColor: "bg-[#16A34A]/8" },
    { id: "roofing", title: "Roofing Jobs", description: "Inspections, insurance claims, and projects", icon: FolderKanban, color: "text-[#7C3AED]", bgColor: "bg-[#7C3AED]/8" },
    { id: "integrations", title: "Integrations", description: "Mailbox configuration and availability", icon: Plug, color: "text-[#EA580C]", bgColor: "bg-[#EA580C]/8" },
    { id: "billing", title: "Quotes & Invoices", description: "Estimates, invoices, and recorded payments", icon: CreditCard, color: "text-[#D97706]", bgColor: "bg-[#D97706]/8" },
    { id: "security", title: "Account & Access", description: "Passwords, roles, and permissions", icon: Shield, color: "text-[#DC2626]", bgColor: "bg-[#DC2626]/8" },
];

const kbCategories = ["General", "CRM", "Roofing", "Invoicing", "Integrations", "Security"] as const;

const kbArticles: KBArticle[] = [
    { id: "kb1", title: "Getting started with your roofing workspace", content: "Review your organization settings under Settings > General and your business details under Settings > Company. Check your company name, contact details, and branding before preparing customer documents. The Product Tour in this Help Center walks through the workspace.", category: "General" },
    { id: "kb2", title: "Adding team members", content: "Open Employees and choose Add Employee. Enter the team member's details and assign an appropriate role and department. Review the form result and invitation status before assuming the person has access.", category: "General" },
    { id: "kb3", title: "Reading sales and revenue reports", content: "Open Reports and choose Sales or Revenue. Filter by date range and sales representative, then use Export CSV for the selected scope. Revenue is based on completed project contract values, not cash collected. The reports do not currently provide a previous-period growth comparison.", category: "General" },
    { id: "kb4", title: "Using the AI assistant carefully", content: "Open Zodo AI from the workspace to ask a focused question about your roofing work. Check any suggested customer details, amounts, or next steps against the original CRM records. Do not enter passwords or provider keys. A workspace-managed OpenAI connection is not currently available in the integrations catalog.", category: "General" },
    { id: "kb5", title: "Creating homeowner leads", content: "Open Leads and choose Add Lead. Record the homeowner's contact details, property information, lead source, and assigned team member. Review and save the form, then open the lead to plan the next follow-up.", category: "CRM" },
    { id: "kb6", title: "Updating the lead pipeline", content: "Open Leads > Pipeline to review lead stages. Move a lead to the appropriate stage and check the save result. Reopen the lead to confirm its status. Stage changes do not mean an external email, message, or payment was completed.", category: "CRM" },
    { id: "kb7", title: "Reviewing a client record", content: "Open Client List and select a client to review their details and related projects, quotes, invoices, and payments. Check that each record belongs to the correct customer before making changes.", category: "CRM" },
    { id: "kb8", title: "Recording a roof inspection", content: "Open a lead and select Inspections. Create or edit an inspection with the property and roof assessment, damage observations, materials, estimate, and scheduling details. Save the inspection and review the saved record before using its report.", category: "Roofing" },
    { id: "kb9", title: "Tracking an insurance claim", content: "Open a lead's Insurance Claims section to record the claim details and estimates. Keep these records aligned with the insurer's actual information. Saving a CRM claim record does not submit a claim to an insurer.", category: "Roofing" },
    { id: "kb10", title: "Managing roofing projects", content: "Open Projects to review jobs, their customer, assigned team, dates, and status. Open a project before editing its details. Mark work completed only when it is actually complete, since project status affects sales and revenue reports.", category: "Roofing" },
    { id: "kb11", title: "Preparing a roofing quote", content: "Open Quotes and create a quote for the correct customer. Review the scope, line items, quantities, rates, taxes, discounts, and total before saving or sending. Confirm the resulting quote status rather than assuming the customer accepted it.", category: "Invoicing" },
    { id: "kb12", title: "Creating an invoice", content: "Open Finance > Invoices and choose New Invoice. Select the customer, enter line items, and check taxes, discounts, currency, and due date. Save and review the invoice before sending it or downloading a PDF.", category: "Invoicing" },
    { id: "kb13", title: "Recording a payment", content: "Open Payments to record a payment actually received against the correct invoice. Check the amount and payment method, then verify the remaining invoice balance. Recording a payment does not charge a customer's card or connect a payment provider.", category: "Invoicing" },
    { id: "kb14", title: "Configuring your mailbox", content: "Open Settings > Email to review the SMTP settings for outgoing mail and IMAP settings for incoming mail. These settings belong to your signed-in mailbox. A Configured label means settings are saved; it is not proof of successful delivery or synchronization.", category: "Integrations" },
    { id: "kb15", title: "Checking integration availability", content: "The integrations catalog shows server-reported mailbox configuration. Providers marked Coming soon cannot be connected there. Outbound webhook management, workspace API keys, and the integration activity log are unavailable. Do not treat browser-local provider records as verified connections.", category: "Integrations" },
    { id: "kb16", title: "Resetting your password", content: "Use Forgot Password on the login page and enter your registered email. Follow the reset instructions you receive. Never share a reset link, verification code, or password with another person.", category: "Security" },
    { id: "kb17", title: "Understanding roles and permissions", content: "Access to leads, projects, financial records, and settings depends on your assigned role. Administrators can review Roles & Permissions. Ask your administrator about missing actions rather than using a shared account.", category: "Security" },
];

const faqItems: FAQItem[] = [
    { id: "faq1", question: "How do I reset my password?", answer: "Use Forgot Password on the login page with your registered email, then follow the reset instructions. Keep your reset link and verification codes private." },
    { id: "faq2", question: "Where do I record roof damage and inspection details?", answer: "Open the homeowner's lead and select Inspections. Save the roof assessment and damage observations, then review the saved inspection before sharing its report." },
    { id: "faq3", question: "Does saving an insurance claim submit it to the insurer?", answer: "No. The Insurance Claims section records claim details in the CRM. Confirm submission and claim decisions directly through your insurer's process." },
    { id: "faq4", question: "Why does report revenue differ from payments?", answer: "Sales and revenue reports use completed project contract values. Payments represent money recorded as received against invoices. Check the selected dates, representative, project status, and payment records when comparing them." },
    { id: "faq5", question: "How do I export a report?", answer: "Open Sales or Revenue Reports, select the date range and representative, then choose Export CSV. Review the scope before sharing customer or financial data." },
    { id: "faq6", question: "Why is an integration marked Coming soon?", answer: "That provider has no supported connection setup in this catalog. The page cannot authorize it, generate a provider key, or confirm a sync. SMTP and IMAP configuration is managed separately under Settings > Email." },
    { id: "faq7", question: "How do I add team members?", answer: "Use Employees > Add Employee and assign the appropriate role and department. Check the saved employee record and invitation result. Contact an administrator if you lack access." },
    { id: "faq8", question: "Where can I get help with my workspace?", answer: "Use Product Tour above for the guided walkthrough, browse the tutorials below, or open Contact Support to start a support request." },
];

const videoTutorials: VideoTutorial[] = [
    { id: "vid1", title: "Getting Started with ZODO CRM", duration: "4 steps", description: "Workspace setup, team access, and first lead", icon: Zap, category: "Basics" },
    { id: "vid2", title: "Mastering Pipeline Management", duration: "4 steps", description: "Review homeowner leads and update their stages", icon: Target, category: "CRM" },
    { id: "vid3", title: "Using the AI Assistant", duration: "4 steps", description: "Ask a focused question and verify the answer", icon: Sparkles, category: "AI" },
    { id: "vid4", title: "Professional Invoicing", duration: "4 steps", description: "Create, send, and track invoices", icon: Receipt, category: "Finance" },
    { id: "vid5", title: "Employee Management", duration: "4 steps", description: "Team records, roles, and invitations", icon: UserCog, category: "Team" },
    { id: "vid6", title: "Reports & Analytics", duration: "4 steps", description: "Review reports, filters, and CSV exports", icon: BarChart3, category: "Analytics" },
];

const keyboardShortcuts: ShortcutItem[] = [
    { keys: ["Ctrl / Cmd", "K"], action: "Open command palette" },
    { keys: ["Ctrl / Cmd", "Shift", "P"], action: "Open command palette" },
    { keys: ["Ctrl / Cmd", "B"], action: "Toggle sidebar" },
    { keys: ["Ctrl / Cmd", "/"], action: "Open Help Center" },
    { keys: ["Esc"], action: "Close palette, AI panel, or mobile menu" },
];

const roofingWorkflows: WorkflowEntry[] = [
    { id: "inspections", title: "Roof inspections and insurance claims", description: "Review a homeowner lead, document the roof assessment, and track claim details.", route: "/leads" },
    { id: "quotes", title: "Roofing quotes", description: "Review job scope, materials, and pricing before sending a customer quote.", route: "/quotes" },
    { id: "jobs", title: "Project delivery", description: "Review scheduled roofing work and keep project dates, assignments, and status current.", route: "/projects" },
    { id: "reports", title: "Sales and revenue reports", description: "Inspect completed project values and representative performance for the selected scope.", route: "/reports" },
];

// ============================================
// HELPER COMPONENTS
// ============================================

function HelpHeroArt() {
    return (
        <svg viewBox="0 0 360 190" role="img" aria-label="ZODO help and support illustration">
            <path d="M58 155c4-30 18-52 39-64 18 18 22 42 14 67m7-2c2-25 15-44 35-52 8 24 1 43-20 59" fill="#65c58f" />
            <path d="M54 154h92l-12 35H66Z" fill="#6f60e8" />
            <rect x="134" y="39" width="139" height="105" rx="10" fill="#4d428f" />
            <rect x="142" y="48" width="123" height="84" rx="5" fill="#fff" />
            <rect x="142" y="48" width="123" height="14" rx="5" fill="#7766eb" />
            <circle cx="151" cy="55" r="2" fill="#fff" /><circle cx="158" cy="55" r="2" fill="#fff" /><circle cx="165" cy="55" r="2" fill="#fff" />
            <rect x="182" y="75" width="43" height="40" rx="8" fill="#f0edff" />
            <text x="204" y="103" textAnchor="middle" fill="#6c5ce7" fontSize="25" fontWeight="800">Z</text>
            <path d="M177 144h54l13 17h-80Z" fill="#8f83ef" />
            <path d="M235 92c0-28 14-47 37-47 24 0 38 19 38 47" fill="none" stroke="#6c5ce7" strokeWidth="9" strokeLinecap="round" />
            <rect x="229" y="86" width="16" height="33" rx="8" fill="#6c5ce7" />
            <rect x="301" y="86" width="16" height="33" rx="8" fill="#6c5ce7" />
            <path d="M310 115c0 15-8 23-23 23" fill="none" stroke="#6c5ce7" strokeWidth="4" strokeLinecap="round" />
            <circle cx="286" cy="138" r="5" fill="#6c5ce7" />
            <path d="M280 66c17 0 29 12 29 28 0 12-6 20-15 26l-2 12-8-8h-4c-17 0-29-12-29-29 0-16 12-29 29-29Z" fill="#6c5ce7" />
            <text x="280" y="103" textAnchor="middle" fill="#fff" fontSize="25" fontWeight="800">?</text>
            <path d="M296 151h37l8 25h-50Z" fill="#a99ef5" />
            <path d="M295 151h40" stroke="#6154d8" strokeWidth="4" />
            <g fill="#efc34e"><path d="m79 48 4 11 11 4-11 4-4 11-4-11-11-4 11-4Z"/><path d="m321 43 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/></g>
            <path d="M24 50c27-10 48-6 64 13" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" opacity=".75" />
        </svg>
    );
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function HelpCenterPage() {
    
    const [searchQuery, setSearchQuery] = useState("");
    const [activeKBCategory, setActiveKBCategory] = useState<typeof kbCategories[number]>("General");
    const [expandedFAQ, setExpandedFAQ] = useState<string | null>(null);
    const [expandedKB, setExpandedKB] = useState<string | null>(null);
    const [showVideoModal, setShowVideoModal] = useState<string | null>(null);
    const [feedbackRating, setFeedbackRating] = useState<"up" | "down" | null>(null);
    const [feedbackText, setFeedbackText] = useState("");
const feedbackSubmitted = false;
    const { toast } = useToast();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const supportRoute = pathname.startsWith("/demo/") ? "/demo/support/tickets" : "/support/tickets";

    // Refs for scrolling
    const kbRef = useRef<HTMLDivElement>(null);
    const faqRef = useRef<HTMLDivElement>(null);
    const videosRef = useRef<HTMLDivElement>(null);
    const contactRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const shortcutsRef = useRef<HTMLDivElement>(null);
    const changelogRef = useRef<HTMLDivElement>(null);

    // ============================================
    // SEARCH FILTERING
    // ============================================

    const searchResults = useMemo(() => {
        if (!searchQuery.trim()) return null;
        const q = searchQuery.toLowerCase();

        const matchedKB = kbArticles.filter(
            (a) => a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
        );
        const matchedFAQ = faqItems.filter(
            (f) => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q)
        );
        const matchedVideos = videoTutorials.filter(
            (v) => v.title.toLowerCase().includes(q) || v.description.toLowerCase().includes(q) || v.category.toLowerCase().includes(q)
        );

        return { kb: matchedKB, faq: matchedFAQ, videos: matchedVideos, total: matchedKB.length + matchedFAQ.length + matchedVideos.length };
    }, [searchQuery]);

    // ============================================
    // HANDLERS
    // ============================================

    const scrollToSection = (
        ref: React.RefObject<HTMLDivElement | null>,
        kbCategory?: typeof kbCategories[number]
    ) => {
        if (kbCategory) setActiveKBCategory(kbCategory);
        ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const handleContactAction = (method: string) => {
        if (method === "email") {
            window.location.href = "mailto:support@zodo.ca";
            return;
        }
        navigate(`${supportRoute}?contact=${method === "phone" ? "callback" : "message"}`);
    };

    const handleFeedbackSubmit = () => {
        if (!feedbackRating) {
            toast({ title: "Please rate first", description: "Click thumbs up or thumbs down before submitting." });
            return;
        }
        const feedback = `Help Center rating: ${feedbackRating === "up" ? "Helpful" : "Needs improvement"}\n\n${feedbackText.trim()}`;
        navigate(`${supportRoute}?contact=feedback&feedback=${encodeURIComponent(feedback)}`);
    };

    const handleVideoPlay = (videoId: string) => {
        setShowVideoModal(videoId);
    };

    const quickStartSectionMap: Record<string, { ref: React.RefObject<HTMLDivElement | null>; category?: typeof kbCategories[number] }> = {
        "getting-started": { ref: kbRef, category: "General" },
        "crm-basics": { ref: kbRef, category: "CRM" },
        "roofing": { ref: kbRef, category: "Roofing" },
        "integrations": { ref: kbRef, category: "Integrations" },
        "billing": { ref: kbRef, category: "Invoicing" },
        "security": { ref: kbRef, category: "Security" },
    };

    // Filtered KB articles
    const filteredKBArticles = kbArticles.filter((a) => a.category === activeKBCategory);

    useEffect(() => {
        const openContact = () => scrollToSection(contactRef);
        window.addEventListener("zodo:help-contact", openContact);
        return () => window.removeEventListener("zodo:help-contact", openContact);
    }, []);

    return (
        <div className="help-reference-page flex bg-[#F8FAFC]">

            <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
                {/* Header */}
                <header className="crm-module-header bg-white border-b border-[rgba(15,23,42,0.06)] px-6 py-4 flex-shrink-0">
                    <div className="crm-toolbar-row">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-[#0891B2]/10 flex items-center justify-center">
                                <HelpCircle size={20} className="text-[#0891B2]" />
                            </div>
                            <div className="crm-toolbar-meta">
                                <h1 className="crm-toolbar-title">Help Center</h1>
                                <p className="crm-toolbar-copy">Help for your ZODO Roofing CRM workspace</p>
                            </div>
                        </div>
                        <div className="crm-toolbar-actions">
                            <button
                                onClick={() => scrollToSection(contactRef)}
                                className="crm-toolbar-button crm-toolbar-button-primary"
                            >
                                <MessageSquare size={16} />
                                Contact Support
                            </button>
                        </div>
                    </div>
                </header>

                {/* Main Content */}
                <main className="flex-1 p-6 overflow-auto">
                    <div className="max-w-6xl mx-auto space-y-8 page-enter">
                        {/* ============================================ */}
                        {/* HERO SEARCH */}
                        {/* ============================================ */}
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="help-reference-hero relative rounded-xl p-8 overflow-hidden"
                        >
                            <div className="help-reference-hero-art"><HelpHeroArt /></div>

                            <div className="relative">
                                <h2 className="text-xl sm:text-2xl font-bold mb-2">How can we <span>help you?</span></h2>
                                <p className="text-sm mb-6">Search our knowledge base, FAQs, and tutorials</p>

                                <div className="help-reference-search relative max-w-2xl">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#475569]" />
                                    <input
                                        type="text"
                                        placeholder="Search for articles, FAQs, tutorials..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full h-12 pl-12 pr-28 rounded-lg bg-white text-[#0F172A] text-sm placeholder:text-[#94A3B8] focus:outline-none shadow-lg"
                                    />
                                    {searchQuery && (
                                        <button
                                            onClick={() => setSearchQuery("")}
                                            className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                                        >
                                            <X size={16} />
                                        </button>
                                    )}
                                    <button type="button" className="help-reference-search-button" aria-label="Search help center">
                                        <Search size={16} /> Search
                                    </button>
                                </div>

                                {/* Live Search Results */}
                                <AnimatePresence>
                                    {searchResults && (
                                        <motion.div
                                            initial={{ opacity: 0, y: -10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -10 }}
                                            className="absolute left-0 right-0 mt-2 max-w-2xl bg-white rounded-lg shadow-xl border border-[rgba(15,23,42,0.06)] max-h-80 overflow-auto z-20"
                                        >
                                            {searchResults.total === 0 ? (
                                                <div className="p-6 text-center">
                                                    <HelpCircle size={32} className="text-[#94A3B8] mx-auto mb-2" />
                                                    <p className="text-sm text-[#475569]">No results found for "{searchQuery}"</p>
                                                    <p className="text-xs text-[#94A3B8] mt-1">Try different keywords or browse categories below</p>
                                                </div>
                                            ) : (
                                                <div className="p-2">
                                                    <p className="px-3 py-2 text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider">
                                                        {searchResults.total} result{searchResults.total !== 1 ? "s" : ""} found
                                                    </p>

                                                    {searchResults.kb.length > 0 && (
                                                        <>
                                                            <p className="px-3 py-1.5 text-[10px] font-semibold text-[#0891B2] uppercase tracking-wider">Knowledge Base</p>
                                                            {searchResults.kb.slice(0, 3).map((article) => (
                                                                <button
                                                                    key={article.id}
                                                                    onClick={() => {
                                                                        setSearchQuery("");
                                                                        setActiveKBCategory(article.category as typeof kbCategories[number]);
                                                                        setExpandedKB(article.id);
                                                                        scrollToSection(kbRef);
                                                                    }}
                                                                    className="w-full px-3 py-2.5 text-left hover:bg-[#F8FAFC] rounded-md transition-colors"
                                                                >
                                                                    <p className="text-sm font-medium text-[#0F172A]">{article.title}</p>
                                                                    <p className="text-xs text-[#94A3B8] truncate">{article.content.slice(0, 80)}...</p>
                                                                </button>
                                                            ))}
                                                        </>
                                                    )}

                                                    {searchResults.faq.length > 0 && (
                                                        <>
                                                            <p className="px-3 py-1.5 text-[10px] font-semibold text-[#0891B2] uppercase tracking-wider mt-1">FAQ</p>
                                                            {searchResults.faq.slice(0, 3).map((faq) => (
                                                                <button
                                                                    key={faq.id}
                                                                    onClick={() => {
                                                                        setSearchQuery("");
                                                                        setExpandedFAQ(faq.id);
                                                                        scrollToSection(faqRef);
                                                                    }}
                                                                    className="w-full px-3 py-2.5 text-left hover:bg-[#F8FAFC] rounded-md transition-colors"
                                                                >
                                                                    <p className="text-sm font-medium text-[#0F172A]">{faq.question}</p>
                                                                </button>
                                                            ))}
                                                        </>
                                                    )}

                                                    {searchResults.videos.length > 0 && (
                                                        <>
                                                            <p className="px-3 py-1.5 text-[10px] font-semibold text-[#0891B2] uppercase tracking-wider mt-1">Tutorials</p>
                                                            {searchResults.videos.slice(0, 2).map((video) => (
                                                                <button
                                                                    key={video.id}
                                                                    onClick={() => {
                                                                        setSearchQuery("");
                                                                        handleVideoPlay(video.id);
                                                                    }}
                                                                    className="w-full px-3 py-2.5 text-left hover:bg-[#F8FAFC] rounded-md transition-colors flex items-center gap-3"
                                                                >
                                                                    <Play size={14} className="text-[#0891B2]" />
                                                                    <div>
                                                                        <p className="text-sm font-medium text-[#0F172A]">{video.title}</p>
                                                                        <p className="text-xs text-[#94A3B8]">Step-by-step guide</p>
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            {/* Quick links */}
                            <div className="help-reference-popular relative flex flex-wrap gap-2 mt-5">
                                <strong>Popular Searches:</strong>
                                {["Getting Started", "Pipeline", "Roof Inspection", "Invoicing", "Team Members"].map((tag) => (
                                    <button
                                        key={tag}
                                        onClick={() => setSearchQuery(tag)}
                                        className="px-3 py-1.5 rounded-full bg-white/15 text-white/90 text-xs font-medium hover:bg-white/25 transition-colors"
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>
                        </motion.div>

                        {/* ============================================ */}
                        {/* QUICK START CARDS */}
                        {/* ============================================ */}
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <BookOpen size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Browse by Category</h3>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {quickStartCards.map((card, index) => (
                                    <motion.button
                                        key={card.id}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.05 * index }}
                                        whileHover={{ scale: 1.01, y: -2 }}
                                        whileTap={{ scale: 0.99 }}
                                        onClick={() => {
                                            const mapping = quickStartSectionMap[card.id];
                                            if (mapping) scrollToSection(mapping.ref, mapping.category);
                                        }}
                                        className="flex items-start gap-4 p-5 bg-white rounded-lg card-shadow hover:shadow-md transition-all text-left group"
                                    >
                                        <div className={cn("w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0", card.bgColor)}>
                                            <card.icon size={20} className={card.color} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className="font-semibold text-[#0F172A] group-hover:text-[#0891B2] transition-colors">{card.title}</h4>
                                                <ArrowUpRight size={14} className="text-[#94A3B8] group-hover:text-[#0891B2] transition-colors" />
                                            </div>
                                            <p className="text-xs text-[#475569] mt-1">{card.description}</p>
                                            <p className="text-[10px] text-[#94A3B8] mt-2 font-medium">{kbArticles.filter((article) => article.category === quickStartSectionMap[card.id]?.category).length} articles</p>
                                        </div>
                                    </motion.button>
                                ))}
                            </div>
                        </div>

                        <section className="help-reference-workspace-tools">
                            <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Learn in your workspace</h2><button data-guidance="help-tour" onClick={openProductTour} className="crm-toolbar-button crm-toolbar-button-primary"><HelpCircle size={16} />Product Tour</button></div>
                            <div data-guidance="checklist-slot" />
                        </section>

                        {/* ============================================ */}
                        {/* KNOWLEDGE BASE */}
                        {/* ============================================ */}
                        <div ref={kbRef} className="scroll-mt-6">
                            <div className="flex items-center gap-2 mb-4">
                                <FileText size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Knowledge Base</h3>
                            </div>

                            <div className="bg-white rounded-lg card-shadow overflow-hidden">
                                {/* Category Tabs */}
                                <div className="flex items-center gap-1 px-4 pt-4 pb-0 overflow-x-auto scrollbar-thin">
                                    {kbCategories.map((cat) => (
                                        <button
                                            key={cat}
                                            onClick={() => { setActiveKBCategory(cat); setExpandedKB(null); }}
                                            className={cn(
                                                "px-4 py-2 text-sm font-medium rounded-t-lg transition-all whitespace-nowrap",
                                                activeKBCategory === cat
                                                    ? "bg-[#0891B2]/10 text-[#0891B2] border-b-2 border-[#0891B2]"
                                                    : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                                            )}
                                        >
                                            {cat}
                                        </button>
                                    ))}
                                </div>

                                {/* Articles */}
                                <div className="p-4 divide-y divide-[rgba(15,23,42,0.06)]">
                                    {filteredKBArticles.map((article) => (
                                        <div key={article.id} className="py-1">
                                            <button
                                                onClick={() => setExpandedKB(expandedKB === article.id ? null : article.id)}
                                                className="flex items-center justify-between w-full py-3 text-left group"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <FileText size={16} className="text-[#94A3B8] group-hover:text-[#0891B2] transition-colors flex-shrink-0" />
                                                    <span className="font-medium text-sm text-[#0F172A] group-hover:text-[#0891B2] transition-colors">{article.title}</span>
                                                </div>
                                                <motion.div
                                                    animate={{ rotate: expandedKB === article.id ? 180 : 0 }}
                                                    transition={{ duration: 0.2 }}
                                                >
                                                    <ChevronDown size={16} className="text-[#94A3B8]" />
                                                </motion.div>
                                            </button>

                                            <AnimatePresence>
                                                {expandedKB === article.id && (
                                                    <motion.div
                                                        initial={{ opacity: 0, height: 0 }}
                                                        animate={{ opacity: 1, height: "auto" }}
                                                        exit={{ opacity: 0, height: 0 }}
                                                        transition={{ duration: 0.2 }}
                                                        className="overflow-hidden"
                                                    >
                                                        <div className="pl-9 pb-4 pr-4">
                                                            <p className="text-sm text-[#475569] leading-relaxed">{article.content}</p>
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* FAQ */}
                        {/* ============================================ */}
                        <div ref={faqRef} className="scroll-mt-6">
                            <div className="flex items-center gap-2 mb-4">
                                <HelpCircle size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Frequently Asked Questions</h3>
                            </div>

                            <div className="bg-white rounded-lg card-shadow divide-y divide-[rgba(15,23,42,0.06)] overflow-hidden">
                                {faqItems.map((faq) => (
                                    <div key={faq.id}>
                                        <button
                                            onClick={() => setExpandedFAQ(expandedFAQ === faq.id ? null : faq.id)}
                                            className="flex items-center justify-between w-full px-5 py-4 text-left group"
                                        >
                                            <span className="font-medium text-sm text-[#0F172A] group-hover:text-[#0891B2] transition-colors pr-4">
                                                {faq.question}
                                            </span>
                                            <motion.div
                                                animate={{ rotate: expandedFAQ === faq.id ? 180 : 0 }}
                                                transition={{ duration: 0.2 }}
                                                className="flex-shrink-0"
                                            >
                                                <ChevronDown size={16} className="text-[#94A3B8]" />
                                            </motion.div>
                                        </button>

                                        <AnimatePresence>
                                            {expandedFAQ === faq.id && (
                                                <motion.div
                                                    initial={{ opacity: 0, height: 0 }}
                                                    animate={{ opacity: 1, height: "auto" }}
                                                    exit={{ opacity: 0, height: 0 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="overflow-hidden"
                                                >
                                                    <div className="px-5 pb-4">
                                                        <p className="text-sm text-[#475569] leading-relaxed">{faq.answer}</p>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* VIDEO TUTORIALS */}
                        {/* ============================================ */}
                        <div ref={videosRef} className="scroll-mt-6">
                            <div className="flex items-center gap-2 mb-4">
                                <Play size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Tutorials</h3>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {videoTutorials.map((video, index) => (
                                    <motion.div
                                        key={video.id}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.05 * index }}
                                        className="bg-white rounded-lg card-shadow overflow-hidden group"
                                    >
                                        {/* Video Thumbnail */}
                                        <button
                                            type="button"
                                            aria-label={`Open tutorial: ${video.title}`}
                                            className="relative w-full h-36 bg-gradient-to-br from-[#0F172A] to-[#1E293B] flex items-center justify-center cursor-pointer"
                                            onClick={() => handleVideoPlay(video.id)}
                                        >
                                            <div className="absolute inset-0 bg-[#0891B2]/5" />
                                            <video.icon size={32} className="text-[#0891B2]/40 absolute top-4 right-4" />
                                            <motion.div
                                                whileHover={{ scale: 1.1 }}
                                                className="w-14 h-14 rounded-full bg-[#0891B2]/90 flex items-center justify-center cursor-pointer shadow-lg"
                                            >
                                                <Play size={24} className="text-white ml-1" />
                                            </motion.div>
                                            <span className="absolute bottom-3 right-3 px-2 py-1 rounded-md bg-black/60 text-white text-xs font-mono">
                                                Step-by-step guide
                                            </span>
                                        </button>

                                        {/* Video Info */}
                                        <div className="p-4">
                                            <span className="text-[10px] font-semibold text-[#0891B2] uppercase tracking-wider">{video.category}</span>
                                            <h4 className="font-semibold text-sm text-[#0F172A] mt-1 group-hover:text-[#0891B2] transition-colors">{video.title}</h4>
                                            <p className="text-xs text-[#475569] mt-1">{video.description}</p>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* CONTACT SUPPORT */}
                        {/* ============================================ */}
                        <div ref={contactRef} className="scroll-mt-6">
                            <div className="flex items-center gap-2 mb-4">
                                <MessageSquare size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Contact Support</h3>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {/* Live Chat */}
                                <motion.div
                                    whileHover={{ y: -2 }}
                                    className="bg-white rounded-lg card-shadow p-6 text-center"
                                >
                                    <div className="w-14 h-14 rounded-xl bg-[#0891B2]/10 flex items-center justify-center mx-auto mb-4">
                                        <MessageSquare size={24} className="text-[#0891B2]" />
                                    </div>
                                    <h4 className="font-semibold text-[#0F172A] mb-1">Support Conversation</h4>
                                    <p className="text-xs text-[#475569] mb-4">Follow replies in your support inbox</p>
                                    <button
                                        onClick={() => handleContactAction("chat")}
                                        className="w-full px-4 py-2.5 bg-[#0891B2] text-white rounded-lg text-sm font-medium hover:bg-[#0891B2]/90 transition-colors"
                                    >
                                        Message Support
                                    </button>
                                </motion.div>

                                {/* Email Support */}
                                <motion.div
                                    whileHover={{ y: -2 }}
                                    className="bg-white rounded-lg card-shadow p-6 text-center"
                                >
                                    <div className="w-14 h-14 rounded-xl bg-[#16A34A]/10 flex items-center justify-center mx-auto mb-4">
                                        <Mail size={24} className="text-[#16A34A]" />
                                    </div>
                                    <h4 className="font-semibold text-[#0F172A] mb-1">Email Support</h4>
                                    <p className="text-xs text-[#475569] mb-4">support@zodo.ca</p>
                                    <a
                                        href="mailto:support@zodo.ca"
                                        className="block w-full px-4 py-2.5 bg-white border border-[rgba(15,23,42,0.12)] text-[#0F172A] rounded-lg text-sm font-medium hover:bg-[#F8FAFC] transition-colors"
                                    >
                                        Send Email
                                    </a>
                                </motion.div>

                                {/* Phone Support */}
                                <motion.div
                                    whileHover={{ y: -2 }}
                                    className="bg-white rounded-lg card-shadow p-6 text-center"
                                >
                                    <div className="w-14 h-14 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center mx-auto mb-4">
                                        <Phone size={24} className="text-[#7C3AED]" />
                                    </div>
                                    <h4 className="font-semibold text-[#0F172A] mb-1">Phone Support</h4>
                                    <p className="text-xs text-[#475569] mb-4">Include your number and a suitable time</p>
                                    <button
                                        onClick={() => handleContactAction("phone")}
                                        className="w-full px-4 py-2.5 bg-white border border-[rgba(15,23,42,0.12)] text-[#0F172A] rounded-lg text-sm font-medium hover:bg-[#F8FAFC] transition-colors"
                                    >
                                        Request a Callback
                                    </button>
                                </motion.div>
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* TWO-COLUMN: SYSTEM STATUS + SHORTCUTS */}
                        {/* ============================================ */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* System Status */}
                            <div ref={statusRef} className="scroll-mt-6">
                                <div className="flex items-center gap-2 mb-4">
                                    <HelpCircle size={18} className="text-[#64748B]" />
                                    <h3 className="text-lg font-semibold text-[#0F172A]">System Status</h3>
                                </div>
                                <p className="border-y border-[#E2E8F0] py-5 text-sm text-[#475569]">
                                    Live service status and uptime are not available in this workspace. Contact Support if you encounter a problem.
                                </p>
                            </div>

                            {/* Keyboard Shortcuts */}
                            <div ref={shortcutsRef} className="scroll-mt-6">
                                <div className="flex items-center gap-2 mb-4">
                                    <Keyboard size={18} className="text-[#0891B2]" />
                                    <h3 className="text-lg font-semibold text-[#0F172A]">Keyboard Shortcuts</h3>
                                </div>

                                <div className="bg-white rounded-lg card-shadow divide-y divide-[rgba(15,23,42,0.06)]">
                                    {keyboardShortcuts.map((shortcut, index) => (
                                        <div key={index} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                                            <span className="text-sm text-[#475569]">{shortcut.action}</span>
                                            <div className="flex items-center gap-1">
                                                {shortcut.keys.map((key, ki) => (
                                                    <kbd
                                                        key={ki}
                                                        className="px-2 py-1 rounded-md bg-[#F1F5F9] text-[11px] text-[#0F172A] border border-[rgba(15,23,42,0.08)] font-mono min-w-[28px] text-center shadow-sm"
                                                    >
                                                        {key}
                                                    </kbd>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* ROOFING WORKFLOWS */}
                        {/* ============================================ */}
                        <div ref={changelogRef} className="scroll-mt-6">
                            <div className="flex items-center gap-2 mb-4">
                                <FolderKanban size={18} className="text-[#0891B2]" />
                                <h3 className="text-lg font-semibold text-[#0F172A]">Roofing Workflows</h3>
                            </div>
                            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                                {roofingWorkflows.map((workflow) => (
                                    <div key={workflow.id} className="py-4">
                                        <Link to={pathname.startsWith("/demo/") ? `/demo${workflow.route}` : workflow.route} className="inline-flex items-center gap-2 text-sm font-semibold text-[#0891B2]">
                                            {workflow.title}<ArrowUpRight size={14} />
                                        </Link>
                                        <p className="mt-1 text-sm text-[#475569]">{workflow.description}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* ============================================ */}
                        {/* FEEDBACK WIDGET */}
                        {/* ============================================ */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.3 }}
                            className="bg-white rounded-lg card-shadow p-6"
                        >
                            {feedbackSubmitted ? (
                                <div className="text-center py-4">
                                    <div className="w-14 h-14 rounded-full bg-[#16A34A]/10 flex items-center justify-center mx-auto mb-3">
                                        <CheckCircle2 size={28} className="text-[#16A34A]" />
                                    </div>
                                    <h4 className="font-semibold text-[#0F172A] mb-1">Thank you for your feedback!</h4>
                                    <p className="text-sm text-[#475569]">Your input helps us improve ZODO CRM for everyone.</p>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center gap-2 mb-4">
                                        <Star size={18} className="text-[#D97706]" />
                                        <h3 className="text-lg font-semibold text-[#0F172A]">Was this helpful?</h3>
                                    </div>

                                    <div className="flex items-center gap-3 mb-4">
                                        <button
                                            onClick={() => setFeedbackRating("up")}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all",
                                                feedbackRating === "up"
                                                    ? "border-[#16A34A] bg-[#16A34A]/10 text-[#16A34A]"
                                                    : "border-[rgba(15,23,42,0.12)] text-[#475569] hover:bg-[#F8FAFC]"
                                            )}
                                        >
                                            <ThumbsUp size={16} />
                                            Yes, helpful
                                        </button>
                                        <button
                                            onClick={() => setFeedbackRating("down")}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all",
                                                feedbackRating === "down"
                                                    ? "border-[#EA580C] bg-[#EA580C]/10 text-[#EA580C]"
                                                    : "border-[rgba(15,23,42,0.12)] text-[#475569] hover:bg-[#F8FAFC]"
                                            )}
                                        >
                                            <ThumbsDown size={16} />
                                            Not really
                                        </button>
                                    </div>

                                    <textarea
                                        value={feedbackText}
                                        onChange={(e) => setFeedbackText(e.target.value)}
                                        placeholder="Tell us how we can improve (optional)..."
                                        rows={3}
                                        className="w-full px-4 py-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0891B2]/20 focus:border-[#0891B2]/30 resize-none transition-all"
                                    />

                                    <div className="flex justify-end mt-3">
                                        <button
                                            onClick={handleFeedbackSubmit}
                                            className="flex items-center gap-2 px-5 py-2.5 bg-[#0891B2] text-white rounded-lg text-sm font-medium hover:bg-[#0891B2]/90 transition-colors"
                                        >
                                            <Send size={14} />
                                            Submit Feedback
                                        </button>
                                    </div>
                                </>
                            )}
                        </motion.div>

                        {/* Bottom spacer */}
                        <div className="h-4" />
                    </div>
                </main>
            </div>

            {/* ============================================ */}
            {/* VIDEO MODAL */}
            {/* ============================================ */}
            {showVideoModal && <TutorialDialog key={showVideoModal} id={showVideoModal} onClose={() => setShowVideoModal(null)} />}
        </div>
    );
}
