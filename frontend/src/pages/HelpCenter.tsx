import { openProductTour } from "@/features/guidance/events";
// src/pages/HelpCenter.tsx

import { useState, useMemo, useRef, useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./help-center-reference.css";
import { useToast } from "@/hooks/use-toast";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { TutorialDialog } from "@/components/help/TutorialDialog";

// ============================================
// TYPES
// ============================================

interface BrowseCategory {
    id: string;
    title: string;
    description: string;
    category: typeof kbCategories[number];
    tone: string;
    art: ReactNode;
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
    { id: "faq8", question: "Where can I get help with my workspace?", answer: "Use Product Tour for the guided walkthrough, browse the knowledge base and tutorials, or open Contact Support to start a support request." },
];

const videoTutorials: VideoTutorial[] = [
    { id: "vid1", title: "Getting Started with ZODO CRM", duration: "4 steps", description: "Workspace setup, team access, and first lead", category: "Basics" },
    { id: "vid2", title: "Mastering Pipeline Management", duration: "4 steps", description: "Review homeowner leads and update their stages", category: "CRM" },
    { id: "vid3", title: "Using the AI Assistant", duration: "4 steps", description: "Ask a focused question and verify the answer", category: "AI" },
    { id: "vid4", title: "Professional Invoicing", duration: "4 steps", description: "Create, send, and track invoices", category: "Finance" },
    { id: "vid5", title: "Employee Management", duration: "4 steps", description: "Team records, roles, and invitations", category: "Team" },
    { id: "vid6", title: "Reports & Analytics", duration: "4 steps", description: "Review reports, filters, and CSV exports", category: "Analytics" },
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

const browseCategories: BrowseCategory[] = [
    {
        id: "getting-started",
        title: "Getting Started",
        description: "Quick setup guide for new users",
        category: "General",
        tone: "yellow",
        art: <svg viewBox="0 0 40 40" fill="none"><path d="M22 4 L10 24 h8 L16 36 L30 15 h-9 Z" fill="#f5a623" /><path d="M22 4 L10 24 h8 L16 36" stroke="#f7b955" strokeWidth="2" /></svg>,
    },
    {
        id: "crm-basics",
        title: "CRM Basics",
        description: "Leads, contacts, and pipeline management",
        category: "CRM",
        tone: "red",
        art: <svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="15" stroke="#ef4444" strokeWidth="4" /><circle cx="20" cy="20" r="8" stroke="#ef4444" strokeWidth="4" /><circle cx="20" cy="20" r="2.5" fill="#ef4444" /><path d="M20 2 v6 M20 32 v6 M2 20 h6 M32 20 h6" stroke="#f87171" strokeWidth="3" strokeLinecap="round" /></svg>,
    },
    {
        id: "roofing",
        title: "Roofing Jobs",
        description: "Inspections, insurance claims, and projects",
        category: "Roofing",
        tone: "purple",
        art: <svg viewBox="0 0 40 40" fill="none"><path d="M20 5 L36 20 H32 V34 H8 V20 H4 Z" fill="#7c5cf0" /><rect x="16" y="25" width="8" height="9" rx="1.5" fill="#efeaff" /><path d="M6 21 L20 8 L34 21" stroke="#b3a0fc" strokeWidth="2.5" strokeLinecap="round" /></svg>,
    },
    {
        id: "integrations",
        title: "Integrations",
        description: "Connect with third-party tools and APIs",
        category: "Integrations",
        tone: "orange",
        art: <svg viewBox="0 0 40 40" fill="none"><path d="M14 6 v8 M26 6 v8" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" /><path d="M10 14 h20 v6 q 0 8 -10 8 q -10 0 -10 -8 Z" fill="#f59e0b" /><path d="M20 28 v4 q 0 4 -6 4" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" fill="none" /></svg>,
    },
    {
        id: "billing",
        title: "Quotes & Invoices",
        description: "Estimates, invoices, and recorded payments",
        category: "Invoicing",
        tone: "amber",
        art: <svg viewBox="0 0 40 40" fill="none"><rect x="6" y="8" width="28" height="24" rx="5" fill="#f59e0b" /><rect x="6" y="13" width="28" height="5" fill="#d97706" /><rect x="11" y="23" width="10" height="4" rx="2" fill="#fff7e6" /><circle cx="27" cy="25" r="3" fill="#fff7e6" /></svg>,
    },
    {
        id: "security",
        title: "Security & Privacy",
        description: "Passwords, roles, and permissions",
        category: "Security",
        tone: "green",
        art: <svg viewBox="0 0 40 40" fill="none"><path d="M20 4 l14 5 v10 q 0 12 -14 17 q -14 -5 -14 -17 v-10 Z" fill="#22c55e" /><rect x="15" y="17" width="10" height="9" rx="2.5" fill="#ffffff" /><path d="M17 17 v-3 q 0 -3 3 -3 q 3 0 3 3 v3" stroke="#ffffff" strokeWidth="2.5" fill="none" /></svg>,
    },
];

// ============================================
// ARTWORK
// ============================================

function HelpHeroArt() {
    return (
        <svg viewBox="0 0 420 240" fill="none" role="img" aria-label="ZODO help and support illustration">
            <g fill="#ffffff" opacity="0.75"><ellipse cx="70" cy="36" rx="40" ry="12" /><ellipse cx="100" cy="27" rx="22" ry="8" /><ellipse cx="360" cy="50" rx="34" ry="10" /><ellipse cx="386" cy="42" rx="16" ry="6" /></g>
            <path d="M28 96 l4 11 l11 4 l-11 4 l-4 11 l-4 -11 l-11 -4 l11 -4 Z" fill="#f5c542" />
            <circle cx="398" cy="120" r="4" fill="#c3b4f9" /><circle cx="20" cy="170" r="3" fill="#c3b4f9" />
            <g><circle cx="368" cy="86" r="24" fill="#7c5cf0" /><path d="M358 106 l-4 14 l14 -8 Z" fill="#7c5cf0" /><text x="368" y="95" textAnchor="middle" fontSize="26" fontWeight="800" fill="#ffffff" fontFamily="Inter, sans-serif">?</text></g>
            <g>
                <rect x="150" y="34" width="170" height="118" rx="10" fill="#4a3f8f" />
                <rect x="158" y="42" width="154" height="102" rx="6" fill="#ffffff" />
                <rect x="158" y="42" width="154" height="16" rx="6" fill="#8a6cf6" />
                <circle cx="168" cy="50" r="2.5" fill="#ffffff" /><circle cx="177" cy="50" r="2.5" fill="#e4def9" /><circle cx="186" cy="50" r="2.5" fill="#e4def9" />
                <rect x="212" y="72" width="46" height="46" rx="10" fill="#efeaff" />
                <text x="235" y="104" textAnchor="middle" fontSize="26" fontWeight="800" fill="#6c5ce7" fontFamily="Inter, sans-serif">Z</text>
                <g fill="#d9d2f6"><rect x="176" y="126" width="118" height="5" rx="2.5" /><rect x="196" y="135" width="78" height="5" rx="2.5" /></g>
                <path d="M132 152 h206 l14 18 q 3 6 -6 6 h-222 q -9 0 -6 -6 Z" fill="#d9d2f6" />
                <rect x="216" y="156" width="38" height="7" rx="3.5" fill="#b3a0fc" />
            </g>
            <g>
                <path d="M282 96 q 0 -52 52 -52 q 52 0 52 52" stroke="#6c5ce7" strokeWidth="10" fill="none" strokeLinecap="round" />
                <rect x="272" y="92" width="20" height="42" rx="10" fill="#7c5cf0" />
                <rect x="376" y="92" width="20" height="42" rx="10" fill="#7c5cf0" />
            </g>
            <g>
                <path d="M112 148 q -4 -34 14 -52 q 6 30 -14 52 Z" fill="#4ecb8d" />
                <path d="M118 148 q 12 -26 30 -28 q -4 26 -30 28 Z" fill="#2eb877" />
                <path d="M104 148 h30 l-5 26 h-20 Z" fill="#8a6cf6" />
            </g>
            <g><rect x="352" y="168" width="30" height="26" rx="6" fill="#b3a0fc" /><path d="M382 174 q 12 2 10 11 q -2 8 -12 7" stroke="#b3a0fc" strokeWidth="5" fill="none" /><path d="M360 160 q 3 -6 0 -10 M370 160 q 3 -6 0 -10" stroke="#d9d2f6" strokeWidth="3" strokeLinecap="round" /></g>
            <g fill="#efeaff"><ellipse cx="90" cy="212" rx="60" ry="12" /><ellipse cx="330" cy="216" rx="70" ry="12" /></g>
        </svg>
    );
}

const catIllustration = (
    <svg viewBox="0 0 160 90" fill="none">
        <g><rect x="18" y="14" width="34" height="22" rx="11" fill="#7c5cf0" /><g fill="#fff"><circle cx="28" cy="25" r="2.5" /><circle cx="35" cy="25" r="2.5" /><circle cx="42" cy="25" r="2.5" /></g><path d="M30 36 l-4 8 l10 -4 Z" fill="#7c5cf0" /></g>
        <g><rect x="44" y="4" width="26" height="17" rx="8.5" fill="#b3a0fc" /><g fill="#fff"><circle cx="52" cy="12.5" r="2" /><circle cx="57" cy="12.5" r="2" /><circle cx="62" cy="12.5" r="2" /></g></g>
        <circle cx="104" cy="26" r="10" fill="#f7c9a3" /><path d="M94 24 q 2 -12 10 -12 q 10 0 10 12 q -5 -5 -10 -5 q -5 0 -10 5 Z" fill="#3b2f66" />
        <path d="M90 62 q 2 -22 14 -22 q 12 0 14 22 Z" fill="#6c5ce7" />
        <rect x="76" y="52" width="30" height="18" rx="3" fill="#4a3f8f" /><rect x="79" y="55" width="24" height="12" rx="2" fill="#b3a0fc" />
        <rect x="72" y="70" width="40" height="4" rx="2" fill="#3b2f66" />
        <g fill="#efeaff"><ellipse cx="80" cy="84" rx="66" ry="6" /></g>
    </svg>
);

const mailIllustration = (
    <svg viewBox="0 0 160 90" fill="none">
        <g><rect x="22" y="10" width="52" height="34" rx="6" fill="#4ecb8d" /><path d="M22 16 l26 16 l26 -16" stroke="#ffffff" strokeWidth="3" fill="none" /><rect x="34" y="2" width="28" height="18" rx="3" fill="#ffffff" transform="rotate(-8 48 11)" /><g fill="#b9f3d2"><rect x="38" y="6" width="20" height="3" rx="1.5" transform="rotate(-8 48 11)" /><rect x="38" y="11" width="14" height="3" rx="1.5" transform="rotate(-8 48 11)" /></g></g>
        <circle cx="106" cy="26" r="10" fill="#f7c9a3" /><path d="M96 26 q 0 -14 10 -14 q 12 0 10 16 q -2 -4 -4 -4 q 0 -6 -6 -6 q -8 0 -10 8 Z" fill="#3b2f66" />
        <path d="M92 62 q 2 -22 14 -22 q 12 0 14 22 Z" fill="#8a6cf6" />
        <rect x="78" y="52" width="30" height="18" rx="3" fill="#4a3f8f" /><rect x="81" y="55" width="24" height="12" rx="2" fill="#b3a0fc" />
        <rect x="74" y="70" width="40" height="4" rx="2" fill="#3b2f66" />
        <g fill="#efeaff"><ellipse cx="80" cy="84" rx="66" ry="6" /></g>
    </svg>
);

const phoneIllustration = (
    <svg viewBox="0 0 160 90" fill="none">
        <g><path d="M28 12 q -8 20 8 34 q 14 12 30 8" stroke="#7c5cf0" strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M34 20 q -4 12 6 22" stroke="#b3a0fc" strokeWidth="5" fill="none" strokeLinecap="round" /><rect x="20" y="6" width="14" height="14" rx="4" fill="#6c5ce7" transform="rotate(-20 27 13)" /></g>
        <circle cx="104" cy="24" r="10" fill="#f7c9a3" /><path d="M94 22 q 2 -12 10 -12 q 10 0 10 12 q -5 -5 -10 -5 q -5 0 -10 5 Z" fill="#3b2f66" />
        <path d="M90 62 q 2 -22 14 -22 q 12 0 14 22 Z" fill="#6c5ce7" />
        <rect x="96" y="34" width="8" height="14" rx="3" fill="#3b2f66" />
        <rect x="76" y="70" width="44" height="4" rx="2" fill="#3b2f66" />
        <g fill="#efeaff"><ellipse cx="80" cy="84" rx="66" ry="6" /></g>
    </svg>
);

const feedbackIllustration = (
    <svg viewBox="0 0 180 130" fill="none">
        <g fill="#ffffff" opacity="0.7"><ellipse cx="30" cy="24" rx="24" ry="8" /><ellipse cx="150" cy="20" rx="20" ry="7" /></g>
        <path d="M20 66 q 20 10 34 -2" stroke="#b3a0fc" strokeWidth="2" strokeDasharray="4 6" fill="none" />
        <path d="M44 60 l16 -7 l-9 11 l-3 -3 Z" fill="#8a6cf6" />
        <g><rect x="66" y="18" width="52" height="76" rx="8" fill="#ffffff" stroke="#d9d2f6" strokeWidth="2" /><rect x="80" y="10" width="24" height="14" rx="5" fill="#8a6cf6" /><circle cx="92" cy="46" r="14" fill="#efeaff" /><path d="M86 46 q 3 4 6 4 q 3 0 6 -4" stroke="#6c5ce7" strokeWidth="2.5" fill="none" strokeLinecap="round" /><circle cx="87" cy="42" r="1.8" fill="#6c5ce7" /><circle cx="97" cy="42" r="1.8" fill="#6c5ce7" /><g fill="#d9d2f6"><rect x="76" y="68" width="32" height="4" rx="2" /><rect x="76" y="77" width="32" height="4" rx="2" /><rect x="76" y="86" width="20" height="4" rx="2" /></g></g>
        <g transform="rotate(35 130 60)"><rect x="124" y="30" width="10" height="52" rx="4" fill="#f5a623" /><path d="M124 82 l5 10 l5 -10 Z" fill="#f7c9a3" /><rect x="124" y="30" width="10" height="8" rx="3" fill="#6c5ce7" /></g>
        <g><path d="M158 108 q -2 -16 9 -22 q 4 14 -9 22 Z" fill="#4ecb8d" /><path d="M153 108 h16 l-3 14 h-10 Z" fill="#8a6cf6" /></g>
    </svg>
);

// ============================================
// MAIN COMPONENT
// ============================================

export default function HelpCenterPage() {
    const [searchQuery, setSearchQuery] = useState("");
    const [activeKBCategory, setActiveKBCategory] = useState<typeof kbCategories[number]>("General");
    const [expandedFAQ, setExpandedFAQ] = useState<string | null>(null);
    const [faqAllOpen, setFaqAllOpen] = useState(false);
    const [expandedKB, setExpandedKB] = useState<string | null>(null);
    const [showAllArticles, setShowAllArticles] = useState(false);
    const [showVideoModal, setShowVideoModal] = useState<string | null>(null);
    const [feedbackRating, setFeedbackRating] = useState<"up" | "down" | null>(null);
    const [feedbackText, setFeedbackText] = useState("");
    const { toast } = useToast();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const demoMode = pathname.startsWith("/demo/") || pathname === "/demo";
    const demoPrefix = demoMode ? "/demo" : "";
    const supportRoute = demoMode ? "/demo/support/tickets" : "/support/tickets";

    // Refs for scrolling
    const kbRef = useRef<HTMLDivElement>(null);
    const faqRef = useRef<HTMLDivElement>(null);
    const videosRef = useRef<HTMLDivElement>(null);
    const contactRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const shortcutsRef = useRef<HTMLDivElement>(null);
    const changelogRef = useRef<HTMLDivElement>(null);
    const searchResultsRef = useRef<HTMLDivElement>(null);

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
        if (kbCategory) {
            setActiveKBCategory(kbCategory);
            setShowAllArticles(false);
            setExpandedKB(null);
        }
        ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const handleSearchSubmit = () => {
        if (!searchQuery.trim()) {
            document.getElementById("hc-search-input")?.focus();
            return;
        }
        searchResultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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

    const toggleFaq = (id: string) => {
        if (faqAllOpen) {
            setFaqAllOpen(false);
            setExpandedFAQ(id);
            return;
        }
        setExpandedFAQ(expandedFAQ === id ? null : id);
    };

    const filteredKBArticles = showAllArticles
        ? kbArticles
        : kbArticles.filter((a) => a.category === activeKBCategory);

    useEffect(() => {
        const openContact = () => scrollToSection(contactRef);
        window.addEventListener("zodo:help-contact", openContact);
        return () => window.removeEventListener("zodo:help-contact", openContact);
    }, []);

    return (
        <div className="help-reference-page flex min-h-screen flex-col bg-[#F8FAFC]">
            {/* Header */}
            <header className="crm-module-header flex-shrink-0 border-b border-[rgba(15,23,42,0.06)] bg-white px-6 py-4">
                <div className="crm-toolbar-row">
                    <div className="hc-head">
                        <h1 className="hc-page-title">Help Center</h1>
                        <p className="hc-page-sub">Everything you need to master ZODO CRM</p>
                    </div>
                    <div className="crm-toolbar-actions md:hidden">
                        <button
                            onClick={() => scrollToSection(contactRef)}
                            className="crm-toolbar-button crm-toolbar-button-primary"
                        >
                            <i className="fa-regular fa-comment-dots" aria-hidden /> Contact Support
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="content-area hc-page flex-1">
                {/* Hero */}
                <div className="hc-hero">
                    <div className="hc-hero-body">
                        <h2 className="hc-hero-title">How can we <span>help you?</span></h2>
                        <p className="hc-hero-sub">Search our knowledge base, FAQs, and tutorials</p>
                        <div className="hc-search-big">
                            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                            <input
                                id="hc-search-input"
                                type="search"
                                placeholder="Search for articles, guides, and tutorials..."
                                aria-label="Search for articles, guides, and tutorials"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") handleSearchSubmit(); }}
                            />
                            <button type="button" className="hc-search-btn" onClick={handleSearchSubmit}>
                                <i className="fa-solid fa-magnifying-glass" aria-hidden /> Search
                            </button>
                        </div>
                        <div className="hc-popular">
                            <span className="hc-popular-label">Popular Searches:</span>
                            {["Getting Started", "Pipeline", "AI Assistant", "Invoicing", "Templates", "Team Management"].map((tag) => (
                                <button key={tag} type="button" className="hc-pill" onClick={() => setSearchQuery(tag)}>
                                    {tag}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="hc-hero-art" aria-hidden="true"><HelpHeroArt /></div>
                </div>

                {/* Live search results */}
                {searchResults && searchResults.total === 0 && (
                    <div className="hc-no-results"><i className="fa-regular fa-face-frown" aria-hidden /> No results found. Try a different keyword.</div>
                )}

                {searchResults && searchResults.total > 0 && (
                    <div className="hc-search-results" ref={searchResultsRef}>
                        <div className="hc-search-results-head">
                            <span>{searchResults.total} result{searchResults.total === 1 ? "" : "s"} found</span>
                            <button type="button" className="hc-mini-link" onClick={() => setSearchQuery("")}>Clear <i className="fa-solid fa-xmark" aria-hidden /></button>
                        </div>

                        {searchResults.kb.length > 0 && (
                            <>
                                <span className="hc-search-group">Knowledge Base</span>
                                {searchResults.kb.map((article) => (
                                    <button
                                        key={article.id}
                                        type="button"
                                        className="hc-search-item"
                                        onClick={() => {
                                            setSearchQuery("");
                                            setActiveKBCategory(article.category as typeof kbCategories[number]);
                                            setShowAllArticles(false);
                                            setExpandedKB(article.id);
                                            scrollToSection(kbRef);
                                        }}
                                    >
                                        <i className="fa-regular fa-file-lines" aria-hidden />
                                        <span>
                                            <strong>{article.title}</strong>
                                            <small>{article.content}</small>
                                        </span>
                                    </button>
                                ))}
                            </>
                        )}

                        {searchResults.faq.length > 0 && (
                            <>
                                <span className="hc-search-group">FAQ</span>
                                {searchResults.faq.map((faq) => (
                                    <button
                                        key={faq.id}
                                        type="button"
                                        className="hc-search-item"
                                        onClick={() => {
                                            setSearchQuery("");
                                            setFaqAllOpen(false);
                                            setExpandedFAQ(faq.id);
                                            scrollToSection(faqRef);
                                        }}
                                    >
                                        <i className="fa-regular fa-circle-question" aria-hidden />
                                        <span><strong>{faq.question}</strong><small>{faq.answer}</small></span>
                                    </button>
                                ))}
                            </>
                        )}

                        {searchResults.videos.length > 0 && (
                            <>
                                <span className="hc-search-group">Tutorials</span>
                                {searchResults.videos.map((video) => (
                                    <button
                                        key={video.id}
                                        type="button"
                                        className="hc-search-item"
                                        onClick={() => {
                                            setSearchQuery("");
                                            handleVideoPlay(video.id);
                                        }}
                                    >
                                        <i className="fa-solid fa-play" aria-hidden />
                                        <span><strong>{video.title}</strong><small>{video.description}</small></span>
                                    </button>
                                ))}
                            </>
                        )}
                    </div>
                )}

                {/* Browse by Category */}
                <h3 className="hc-sec-title">Browse by Category</h3>
                <div className="hc-cats">
                    {browseCategories.map((card) => (
                        <button key={card.id} type="button" className="hc-cat" onClick={() => scrollToSection(kbRef, card.category)}>
                            <span className={cn("hc-cat-ico", card.tone)}>{card.art}</span>
                            <span className="hc-cat-txt">
                                <strong>{card.title}</strong>
                                <small>{card.description}</small>
                                <b>{kbArticles.filter((article) => article.category === card.category).length} articles</b>
                            </span>
                        </button>
                    ))}
                </div>

                {/* Guided onboarding checklist host */}
                <div className="hc-checklist-slot" data-guidance="checklist-slot" />

                {/* Knowledge Base / FAQ / Videos */}
                <div className="hc-main3">
                    {/* Knowledge Base */}
                    <div className="hc-card hc-kb-card" ref={kbRef}>
                        <div className="hc-card-head">
                            <span className="hc-card-ico"><i className="fa-solid fa-book-open" aria-hidden /></span>
                            <h3>Knowledge Base</h3>
                            <button type="button" className="hc-mini-link" data-guidance="help-tour" onClick={openProductTour}>
                                <i className="fa-solid fa-route" aria-hidden /> Product Tour
                            </button>
                        </div>
                        <div className="hc-kb-tabs" role="tablist" aria-label="Knowledge base categories">
                            {kbCategories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    role="tab"
                                    aria-selected={activeKBCategory === cat && !showAllArticles}
                                    className={cn("hc-kb-tab", activeKBCategory === cat && !showAllArticles && "active")}
                                    onClick={() => { setActiveKBCategory(cat); setShowAllArticles(false); setExpandedKB(null); }}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                        <div className="hc-kb-list">
                            {filteredKBArticles.map((article) => {
                                const open = expandedKB === article.id;
                                return (
                                    <div key={article.id}>
                                        <button
                                            type="button"
                                            className="hc-kb-item"
                                            aria-expanded={open}
                                            onClick={() => setExpandedKB(open ? null : article.id)}
                                        >
                                            <i className="fa-regular fa-file-lines" aria-hidden />
                                            <span>{article.title}</span>
                                            <i className={cn("fa-solid", open ? "fa-chevron-down" : "fa-chevron-right")} aria-hidden />
                                        </button>
                                        {open && <p className="hc-kb-answer">{article.content}</p>}
                                    </div>
                                );
                            })}
                        </div>
                        <div className="hc-kb-art" aria-hidden="true">
                            <svg viewBox="0 0 220 90" fill="none">
                                <g fill="#efeaff"><ellipse cx="110" cy="82" rx="100" ry="8" /></g>
                                <rect x="52" y="30" width="12" height="50" rx="3" fill="#7c5cf0" /><rect x="66" y="22" width="12" height="58" rx="3" fill="#8a6cf6" /><rect x="80" y="36" width="12" height="44" rx="3" fill="#b3a0fc" /><rect x="94" y="26" width="12" height="54" rx="3" fill="#6c5ce7" transform="rotate(8 100 53)" />
                                <g><path d="M150 34 q 18 -14 26 2" stroke="#8a6cf6" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M146 36 h14 l-4 26 h-8 Z" fill="#8a6cf6" /><rect x="140" y="60" width="26" height="6" rx="3" fill="#6c5ce7" /></g>
                                <g><path d="M186 62 q -2 -14 7 -20 q 3 13 -7 20 Z" fill="#4ecb8d" /><path d="M182 62 h14 l-3 14 h-8 Z" fill="#b3a0fc" /></g>
                                <circle cx="128" cy="30" r="8" fill="#d9d2f6" /><path d="M124 30 l3 3 l6 -6" stroke="#6c5ce7" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                            </svg>
                        </div>
                        <button type="button" className="hc-card-link" onClick={() => { setShowAllArticles(!showAllArticles); setExpandedKB(null); }}>
                            {showAllArticles ? "Show Less" : "View All Articles"} <i className="fa-solid fa-arrow-right" aria-hidden />
                        </button>
                    </div>

                    {/* FAQ */}
                    <div className="hc-card hc-faq-card" ref={faqRef}>
                        <div className="hc-card-head">
                            <span className="hc-card-ico"><i className="fa-regular fa-circle-question" aria-hidden /></span>
                            <h3>Frequently Asked Questions</h3>
                        </div>
                        <div className="hc-faq-list">
                            {faqItems.map((faq) => {
                                const open = faqAllOpen || expandedFAQ === faq.id;
                                return (
                                    <div key={faq.id} className={cn("hc-faq-item", open && "open")}>
                                        <button
                                            type="button"
                                            className="hc-faq-q"
                                            aria-expanded={open}
                                            onClick={() => toggleFaq(faq.id)}
                                        >
                                            <i className="fa-regular fa-circle-question" aria-hidden />
                                            <span>{faq.question}</span>
                                            <i className="fa-solid fa-chevron-right hc-faq-chev" aria-hidden />
                                        </button>
                                        <div className="hc-faq-a"><p>{faq.answer}</p></div>
                                    </div>
                                );
                            })}
                        </div>
                        <button type="button" className="hc-card-link" onClick={() => setFaqAllOpen(!faqAllOpen)}>
                            {faqAllOpen ? "Collapse FAQs" : "View All FAQs"} <i className="fa-solid fa-arrow-right" aria-hidden />
                        </button>
                        <svg className="hc-faq-art" viewBox="0 0 70 70" fill="none" aria-hidden="true"><circle cx="30" cy="30" r="18" stroke="#8a6cf6" strokeWidth="7" fill="#efeaff" /><path d="M44 44 l16 16" stroke="#6c5ce7" strokeWidth="9" strokeLinecap="round" /><path d="M24 30 q 2 -8 10 -6" stroke="#b3a0fc" strokeWidth="3" strokeLinecap="round" fill="none" /></svg>
                    </div>

                    {/* Video Tutorials */}
                    <div className="hc-card hc-video-card" ref={videosRef}>
                        <div className="hc-card-head">
                            <span className="hc-card-ico"><i className="fa-solid fa-clapperboard" aria-hidden /></span>
                            <h3>Video Tutorials</h3>
                        </div>
                        <div className="hc-video-list">
                            {videoTutorials.map((video, index) => (
                                <button
                                    key={video.id}
                                    type="button"
                                    className="hc-video"
                                    aria-label={`Open tutorial: ${video.title}`}
                                    onClick={() => handleVideoPlay(video.id)}
                                >
                                    <span className={cn("hc-thumb", `t${index + 1}`)}>
                                        <i className="fa-solid fa-play" aria-hidden />
                                        <b>{video.duration}</b>
                                    </span>
                                    <span className="hc-video-txt">
                                        <small>{video.category.toUpperCase()}</small>
                                        <strong>{video.title}</strong>
                                        <em>{video.description}</em>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Contact Support */}
                <h3 className="hc-sec-title">Contact Support</h3>
                <div ref={contactRef}>
                    <div className="hc-contact">
                        <div className="hc-contact-card">
                            <div className="hc-contact-art" aria-hidden="true">{catIllustration}</div>
                            <h4>Live Chat</h4>
                            <p>Follow replies in your support inbox</p>
                            <button type="button" className="hc-btn purple" onClick={() => handleContactAction("chat")}>Start Chat</button>
                            <div className="hc-contact-status blue"><i className="fa-regular fa-comment-dots" aria-hidden /> Reply in your inbox</div>
                        </div>
                        <div className="hc-contact-card">
                            <div className="hc-contact-art" aria-hidden="true">{mailIllustration}</div>
                            <h4>Email Support</h4>
                            <p>support@zodo.ca</p>
                            <a className="hc-btn green" href="mailto:support@zodo.ca">Send Email</a>
                            <div className="hc-contact-status green"><i className="fa-regular fa-envelope" aria-hidden /> Email us anytime</div>
                        </div>
                        <div className="hc-contact-card">
                            <div className="hc-contact-art" aria-hidden="true">{phoneIllustration}</div>
                            <h4>Phone Support</h4>
                            <p>Include your number and a suitable time</p>
                            <button type="button" className="hc-btn blue" onClick={() => handleContactAction("phone")}>Request a Callback</button>
                            <div className="hc-contact-status blue"><i className="fa-solid fa-phone" aria-hidden /> We will call you back</div>
                        </div>
                    </div>
                </div>

                {/* System Status + Keyboard Shortcuts */}
                <div className="hc-two">
                    <div className="hc-card hc-status-card" ref={statusRef}>
                        <div className="hc-card-head">
                            <span className="hc-card-ico"><i className="fa-solid fa-house-signal" aria-hidden /></span>
                            <h3>System Status</h3>
                            <span className="hc-status-pill muted">Status unavailable</span>
                        </div>
                        <p className="hc-status-note">
                            Live service status and uptime are not available in this workspace. Contact Support if you encounter a problem.
                        </p>
                        <button type="button" className="hc-card-link" onClick={() => scrollToSection(contactRef)}>Contact Support <i className="fa-solid fa-arrow-right" aria-hidden /></button>
                        <svg className="hc-cloud-art" viewBox="0 0 90 50" fill="none" aria-hidden="true"><g fill="#efeaff"><ellipse cx="34" cy="30" rx="26" ry="11" /><ellipse cx="56" cy="22" rx="16" ry="8" /><ellipse cx="66" cy="36" rx="20" ry="9" /></g></svg>
                    </div>

                    <div className="hc-card hc-keys-card" ref={shortcutsRef}>
                        <div className="hc-card-head">
                            <span className="hc-card-ico"><i className="fa-regular fa-keyboard" aria-hidden /></span>
                            <h3>Keyboard Shortcuts</h3>
                        </div>
                        <div className="hc-keys-list">
                            {keyboardShortcuts.map((shortcut, index) => (
                                <div key={index} className="hc-key-row">
                                    <span>{shortcut.action}</span>
                                    <span className="hc-keys">
                                        {shortcut.keys.map((key, ki) => <kbd key={ki}>{key}</kbd>)}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <div className="hc-keys-art" aria-hidden="true">
                            <svg viewBox="0 0 150 110" fill="none">
                                <g fill="#efeaff"><ellipse cx="40" cy="18" rx="26" ry="8" /><ellipse cx="126" cy="30" rx="20" ry="7" /></g>
                                <g transform="rotate(-8 75 70)"><rect x="20" y="48" width="110" height="48" rx="8" fill="#ffffff" stroke="#d9d2f6" strokeWidth="2" /><g fill="#efeaff"><rect x="28" y="56" width="12" height="10" rx="3" /><rect x="44" y="56" width="12" height="10" rx="3" /><rect x="60" y="56" width="12" height="10" rx="3" /><rect x="76" y="56" width="12" height="10" rx="3" /><rect x="92" y="56" width="12" height="10" rx="3" /><rect x="108" y="56" width="14" height="10" rx="3" /><rect x="28" y="70" width="12" height="10" rx="3" /><rect x="44" y="70" width="12" height="10" rx="3" /><rect x="60" y="70" width="12" height="10" rx="3" /><rect x="76" y="70" width="12" height="10" rx="3" /><rect x="92" y="70" width="12" height="10" rx="3" /><rect x="108" y="70" width="14" height="10" rx="3" /><rect x="36" y="84" width="70" height="8" rx="4" /></g></g>
                                <g><rect x="52" y="10" width="26" height="20" rx="7" fill="#7c5cf0" /><circle cx="60" cy="20" r="2.5" fill="#fff" /><circle cx="70" cy="20" r="2.5" fill="#fff" /><path d="M65 10 v-4" stroke="#7c5cf0" strokeWidth="2.5" strokeLinecap="round" /><circle cx="65" cy="5" r="2" fill="#b3a0fc" /><path d="M48 16 v6 M82 16 v6" stroke="#b3a0fc" strokeWidth="3" strokeLinecap="round" /></g>
                                <g><rect x="104" y="40" width="26" height="20" rx="5" fill="#f59e0b" /><path d="M112 50 l4 4 l8 -8" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
                                <g><path d="M22 40 q -2 -12 7 -16 q 3 10 -7 16 Z" fill="#4ecb8d" /><path d="M18 40 h12 l-2 10 h-8 Z" fill="#b3a0fc" /></g>
                            </svg>
                        </div>
                    </div>
                </div>

                {/* Roofing Workflows */}
                <div className="hc-card hc-new-card" ref={changelogRef}>
                    <div className="hc-card-head">
                        <h3>Roofing Workflows</h3>
                        <button type="button" className="hc-mini-link" onClick={() => navigate(`${demoPrefix}/projects`)}>
                            Open projects <i className="fa-solid fa-arrow-right" aria-hidden />
                        </button>
                    </div>
                    <div className="hc-new-wrap">
                        <div className="hc-new-list">
                            {roofingWorkflows.map((workflow) => (
                                <div key={workflow.id} className="hc-new-item">
                                    <i className="hc-new-dot" aria-hidden />
                                    <span className="hc-tag feat">WORKFLOW</span>
                                    <div className="hc-new-txt">
                                        <strong>{workflow.title}</strong>
                                        <p>{workflow.description}</p>
                                    </div>
                                    <Link
                                        to={`${demoPrefix}${workflow.route}`}
                                        className="hc-date"
                                        style={{ color: "#4413f6", display: "inline-flex", alignItems: "center", gap: 6 }}
                                    >
                                        Open <i className="fa-solid fa-arrow-right" aria-hidden />
                                    </Link>
                                </div>
                            ))}
                        </div>
                        <div className="hc-new-art" aria-hidden="true">
                            <svg viewBox="0 0 170 150" fill="none">
                                <g fill="#efeaff"><ellipse cx="85" cy="140" rx="70" ry="8" /></g>
                                <g><rect x="58" y="34" width="34" height="26" rx="9" fill="#7c5cf0" /><circle cx="69" cy="47" r="3.5" fill="#fff" /><circle cx="81" cy="47" r="3.5" fill="#fff" /><path d="M75 34 v-6" stroke="#7c5cf0" strokeWidth="3" strokeLinecap="round" /><circle cx="75" cy="26" r="3" fill="#b3a0fc" /><path d="M52 42 v8 M98 42 v8" stroke="#b3a0fc" strokeWidth="3.5" strokeLinecap="round" /><rect x="64" y="60" width="22" height="14" rx="5" fill="#b3a0fc" /></g>
                                <g><rect x="20" y="86" width="10" height="34" rx="3" fill="#8a6cf6" /><rect x="34" y="72" width="10" height="48" rx="3" fill="#6c5ce7" /><rect x="48" y="96" width="10" height="24" rx="3" fill="#b3a0fc" /></g>
                                <g><circle cx="120" cy="102" r="20" fill="#ffffff" stroke="#d9d2f6" strokeWidth="2" /><path d="M120 82 a20 20 0 0 1 18 12 l-18 8 Z" fill="#7c5cf0" /><path d="M138 94 a20 20 0 0 1 -6 22 l-12 -14 Z" fill="#b3a0fc" /></g>
                                <g><rect x="128" y="52" width="26" height="32" rx="4" fill="#ffffff" stroke="#d9d2f6" strokeWidth="2" /><g fill="#d9d2f6"><rect x="133" y="58" width="16" height="3" rx="1.5" /><rect x="133" y="65" width="16" height="3" rx="1.5" /><rect x="133" y="72" width="10" height="3" rx="1.5" /></g></g>
                                <g transform="rotate(-10 40 40)"><rect x="22" y="26" width="34" height="24" rx="5" fill="#8a6cf6" /><text x="39" y="42" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff" fontFamily="Inter, sans-serif">API</text></g>
                            </svg>
                        </div>
                    </div>
                </div>

                {/* Feedback banner */}
                <div className="hc-feedback">
                    <div className="hc-fb-left">
                        <h3>Was this helpful? <span className="hc-wave">👋</span></h3>
                        <p>Your feedback helps us improve the Help Center</p>
                        <div className="hc-fb-btns">
                            <button
                                type="button"
                                className={cn("hc-fb-btn", feedbackRating === "up" && "selected")}
                                onClick={() => setFeedbackRating("up")}
                            >
                                Yes, helpful <i className="fa-regular fa-thumbs-up" aria-hidden />
                            </button>
                            <button
                                type="button"
                                className={cn("hc-fb-btn", feedbackRating === "down" && "selected")}
                                onClick={() => setFeedbackRating("down")}
                            >
                                Not really <i className="fa-regular fa-thumbs-down" aria-hidden />
                            </button>
                        </div>
                        {feedbackRating && (
                            <textarea
                                value={feedbackText}
                                onChange={(e) => setFeedbackText(e.target.value)}
                                placeholder="Tell us how we can improve (optional)..."
                                rows={2}
                                className="hc-fb-text"
                            />
                        )}
                    </div>
                    <div className="hc-fb-art" aria-hidden="true">{feedbackIllustration}</div>
                    <div className="hc-fb-right">
                        <button type="button" className="hc-btn purple" onClick={handleFeedbackSubmit}>
                            <i className="fa-regular fa-comment-dots" aria-hidden /> Submit Feedback
                        </button>
                        <small>Help us improve the Help Center</small>
                    </div>
                </div>
            </main>

            {/* Video modal */}
            {showVideoModal && <TutorialDialog key={showVideoModal} id={showVideoModal} onClose={() => setShowVideoModal(null)} />}
        </div>
    );
}
