// src/pages/HelpCenter.tsx
// Help Center laid out with the Planora template (PageHead, Cards, KPI tiles,
// Segmented, Integrations-style contact cards) with roofing content.
// Kit imports stay limited to @/components/planora/tpl/* so the page builds
// in tests/roofing-content-integrity.test.mjs.
import { useState, useMemo, useRef, useEffect, type CSSProperties, type RefObject } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { openProductTour } from "@/features/guidance/events";
import { getAccessToken } from "@/features/auth/lib/auth-storage";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { TutorialDialog } from "@/components/help/TutorialDialog";
import { Card, CardHead, Chip, Kbd, PageHead, Segmented } from "@/components/planora/tpl/ui";
import Icon from "@/components/planora/tpl/Icon";
import "./workspace-tpl/workspace-tpl.css";
import "./help-planora.css";

// ============================================
// TYPES
// ============================================

interface BrowseCategory {
    id: string;
    title: string;
    description: string;
    category: typeof kbCategories[number];
    tone: string;
    icon: string;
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

interface QuickStartCard {
    id: string;
    step: string;
    title: string;
    description: string;
    route: string;
    icon: string;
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

// The four steps of a typical roofing job, from first call to final payment.
const quickStartCards: QuickStartCard[] = [
    { id: "lead", step: "01", title: "Log the homeowner lead", description: "Record contact details, the property address and how they found you.", route: "/leads", icon: "userPlus" },
    { id: "inspection", step: "02", title: "Inspect the roof", description: "Document the roof assessment, damage observations and any insurance claim details.", route: "/leads", icon: "home" },
    { id: "quote", step: "03", title: "Send the roofing quote", description: "Price the scope, materials and labour, then confirm the customer's decision.", route: "/quotes", icon: "receipt" },
    { id: "job", step: "04", title: "Schedule the job and crew", description: "Turn the won quote into a project with dates, assigned team and status.", route: "/projects", icon: "briefcase" },
];

const browseCategories: BrowseCategory[] = [
    { id: "getting-started", title: "Getting Started", description: "Workspace setup for new users", category: "General", tone: "var(--amber)", icon: "rocket" },
    { id: "crm-basics", title: "Leads & Clients", description: "Homeowner leads, pipeline and client records", category: "CRM", tone: "var(--red)", icon: "target" },
    { id: "roofing", title: "Roofing Jobs", description: "Inspections, insurance claims and projects", category: "Roofing", tone: "var(--accent)", icon: "home" },
    { id: "billing", title: "Quotes & Invoices", description: "Estimates, invoices and recorded payments", category: "Invoicing", tone: "var(--green)", icon: "receipt" },
    { id: "integrations", title: "Integrations", description: "Mailbox settings and provider availability", category: "Integrations", tone: "var(--blue)", icon: "plug" },
    { id: "security", title: "Security & Access", description: "Passwords, roles and permissions", category: "Security", tone: "var(--teal)", icon: "shield" },
];

const TUTORIAL_ICONS = ["rocket", "board", "sparkle", "receipt", "users", "chart"];
const TUTORIAL_TONES = ["var(--accent)", "var(--blue)", "var(--pink)", "var(--green)", "var(--amber)", "var(--teal)"];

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
    const [settled, setSettled] = useState(false);
    const { toast } = useToast();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    // The Product Tour walks the signed-in workspace; a signed-out visitor on
    // the public /help page has nothing to tour.
    const canTour = pathname.startsWith("/demo") || Boolean(getAccessToken());
    const demoMode = pathname.startsWith("/demo/") || pathname === "/demo";
    const demoPrefix = demoMode ? "/demo" : "";
    const supportRoute = demoMode ? "/demo/support/tickets" : "/support/tickets";

    // Refs for scrolling
    const kbRef = useRef<HTMLDivElement>(null);
    const faqRef = useRef<HTMLDivElement>(null);
    const contactRef = useRef<HTMLDivElement>(null);
    const searchResultsRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Template page entrance (`.main.quick` → `.settled`), as TplPage does.
    useEffect(() => {
        const timer = setTimeout(() => setSettled(true), 1200);
        return () => clearTimeout(timer);
    }, []);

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
        ref: RefObject<HTMLDivElement | null>,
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
            searchInputRef.current?.focus();
            return;
        }
        searchResultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };

    const handleContactAction = (method: "message" | "callback") => {
        navigate(`${supportRoute}?contact=${method}`);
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

    // Top bar "Contact Support" (shell dispatches zodo:help-contact).
    useEffect(() => {
        const openContact = () => contactRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.addEventListener("zodo:help-contact", openContact);
        return () => window.removeEventListener("zodo:help-contact", openContact);
    }, []);

    return (
        <div className="pl-tpl" data-testid="help-center-page">
            <div className={cn("main quick", settled && "settled")} style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as CSSProperties}>
                <div className="wtp wtp-help rhc">
                    <PageHead title="Help Center" sub="Guides and answers for running your roofing business in ZODO CRM" eyebrow="Support">
                        {canTour ? (
                            <button type="button" className="btn outline" data-guidance="help-tour" onClick={openProductTour}>
                                <Icon name="workflow" size={16} /> Product Tour
                            </button>
                        ) : null}
                    </PageHead>

                    {/* Hero search (template Card + search input) */}
                    <Card d={120} className="rhc-hero">
                        <div className="rhc-hero-body">
                            <span className="page-eyebrow">Roofing help desk</span>
                            <h2>How can we <span>help you?</span></h2>
                            <p>Search guides, FAQs and tutorials for leads, inspections, claims, quotes and crews.</p>
                            <div className="rhc-search-row">
                                <label className="search-input rhc-search" htmlFor="hc-search-input">
                                    <Icon name="search" size={17} />
                                    <input
                                        id="hc-search-input"
                                        ref={searchInputRef}
                                        type="search"
                                        placeholder="Search for articles, guides, and tutorials..."
                                        aria-label="Search for articles, guides, and tutorials"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === "Enter") handleSearchSubmit(); }}
                                    />
                                </label>
                                <button type="button" className="btn accent" onClick={handleSearchSubmit}>
                                    <Icon name="search" size={16} /> Search
                                </button>
                            </div>
                            <div className="rhc-popular">
                                <span>Popular:</span>
                                {["Inspection", "Insurance claim", "Quote", "Invoice", "Pipeline", "Password"].map((tag) => (
                                    <button key={tag} type="button" className="rhc-pill" onClick={() => setSearchQuery(tag)}>
                                        {tag}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="rhc-hero-art" aria-hidden="true">
                            <img src="/assets/zodo-reference/purple-roof-house.svg" alt="" loading="lazy" />
                        </div>
                    </Card>

                    {/* Live search results */}
                    {searchResults && searchResults.total === 0 && (
                        <Card className="rhc-results">
                            <p className="wtp-muted"><Icon name="search" size={15} /> No results found. Try a different keyword.</p>
                        </Card>
                    )}

                    {searchResults && searchResults.total > 0 && (
                        <div ref={searchResultsRef}>
                            <Card className="rhc-results">
                                <CardHead title={`${searchResults.total} result${searchResults.total === 1 ? "" : "s"} found`} sub={`for “${searchQuery.trim()}”`}>
                                    <button type="button" className="btn ghost sm" onClick={() => setSearchQuery("")}>
                                        Clear <Icon name="close" size={13} />
                                    </button>
                                </CardHead>
                                {searchResults.kb.length > 0 && (
                                    <>
                                        <span className="wtp-section-title">Knowledge Base</span>
                                        <ul className="wtp-list">
                                            {searchResults.kb.map((article) => (
                                                <li key={article.id}>
                                                    <button
                                                        type="button"
                                                        className="wtp-item wtp-item-btn"
                                                        onClick={() => {
                                                            setSearchQuery("");
                                                            setActiveKBCategory(article.category as typeof kbCategories[number]);
                                                            setShowAllArticles(false);
                                                            setExpandedKB(article.id);
                                                            scrollToSection(kbRef);
                                                        }}
                                                    >
                                                        <Icon name="file" size={16} />
                                                        <div><strong>{article.title}</strong><small>{article.content}</small></div>
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                                {searchResults.faq.length > 0 && (
                                    <>
                                        <span className="wtp-section-title">FAQ</span>
                                        <ul className="wtp-list">
                                            {searchResults.faq.map((faq) => (
                                                <li key={faq.id}>
                                                    <button
                                                        type="button"
                                                        className="wtp-item wtp-item-btn"
                                                        onClick={() => {
                                                            setSearchQuery("");
                                                            setFaqAllOpen(false);
                                                            setExpandedFAQ(faq.id);
                                                            scrollToSection(faqRef);
                                                        }}
                                                    >
                                                        <Icon name="help" size={16} />
                                                        <div><strong>{faq.question}</strong><small>{faq.answer}</small></div>
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                                {searchResults.videos.length > 0 && (
                                    <>
                                        <span className="wtp-section-title">Tutorials</span>
                                        <ul className="wtp-list">
                                            {searchResults.videos.map((video) => (
                                                <li key={video.id}>
                                                    <button
                                                        type="button"
                                                        className="wtp-item wtp-item-btn"
                                                        onClick={() => {
                                                            setSearchQuery("");
                                                            handleVideoPlay(video.id);
                                                        }}
                                                    >
                                                        <Icon name="play" size={16} />
                                                        <div><strong>{video.title}</strong><small>{video.description}</small></div>
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                            </Card>
                        </div>
                    )}

                    {/* Quick start: the roofing job journey */}
                    <section className="rhc-journey" aria-label="Roofing quick start">
                        {quickStartCards.map((card, index) => (
                            <Link
                                key={card.id}
                                to={`${demoPrefix}${card.route}`}
                                className="card rhc-step"
                                style={{ "--i": index } as CSSProperties}
                            >
                                <span className="rhc-step-no">{card.step}</span>
                                <span className="rhc-step-ic"><Icon name={card.icon} size={19} /></span>
                                <strong>{card.title}</strong>
                                <small>{card.description}</small>
                            </Link>
                        ))}
                    </section>

                    {/* Browse by category (template KPI tiles as buttons) */}
                    <span className="wtp-section-title">Browse by Category</span>
                    <div className="ct-kpis wtp-kpis rhc-cats" style={{ "--wtp-cols": 3 } as CSSProperties}>
                        {browseCategories.map((card, index) => (
                            <button
                                key={card.id}
                                type="button"
                                className="card ct-kpi wtp-kpi-btn rv"
                                style={{ "--i": index, "--kc": card.tone } as CSSProperties}
                                onClick={() => scrollToSection(kbRef, card.category)}
                            >
                                <span className="ct-kpi-ic"><Icon name={card.icon} size={20} stroke={2} /></span>
                                <div>
                                    <small>{card.title}</small>
                                    <strong className="rhc-cat-desc">{card.description}</strong>
                                    <em>{kbArticles.filter((article) => article.category === card.category).length} articles</em>
                                </div>
                            </button>
                        ))}
                    </div>

                    {/* Guided onboarding checklist host */}
                    <div className="hc-checklist-slot" data-guidance="checklist-slot" />

                    {/* Knowledge Base / FAQ / Tutorials */}
                    <div className="rhc-main3">
                        <div ref={kbRef} className="rhc-col">
                            <Card d={260} className="wtp-fill rhc-kb">
                                <CardHead
                                    title="Knowledge Base"
                                    sub={showAllArticles ? `All ${kbArticles.length} articles` : `${filteredKBArticles.length} articles in ${activeKBCategory}`}
                                />
                                <Segmented
                                    size="sm"
                                    className="wtp-wrap-seg rhc-kb-seg"
                                    items={kbCategories.map((cat) => ({ value: cat, label: cat }))}
                                    value={showAllArticles ? "" : activeKBCategory}
                                    onChange={(cat: typeof kbCategories[number]) => { setActiveKBCategory(cat); setShowAllArticles(false); setExpandedKB(null); }}
                                    label="Knowledge base categories"
                                />
                                <ul className="wtp-list rhc-list">
                                    {filteredKBArticles.map((article) => {
                                        const open = expandedKB === article.id;
                                        return (
                                            <li key={article.id}>
                                                <button
                                                    type="button"
                                                    className={cn("wtp-item wtp-item-btn rhc-q", open && "open")}
                                                    aria-expanded={open}
                                                    onClick={() => setExpandedKB(open ? null : article.id)}
                                                >
                                                    <Icon name="file" size={16} />
                                                    <div><strong>{article.title}</strong></div>
                                                    <Icon name={open ? "chevDown" : "chevRight"} size={14} />
                                                </button>
                                                {open && <p className="rhc-answer">{article.content}</p>}
                                            </li>
                                        );
                                    })}
                                </ul>
                                <button type="button" className="link-btn rhc-more" onClick={() => { setShowAllArticles(!showAllArticles); setExpandedKB(null); }}>
                                    {showAllArticles ? "Show Less" : "View All Articles"} <Icon name="arrowRight" size={14} />
                                </button>
                            </Card>
                        </div>

                        <div ref={faqRef} className="rhc-col">
                            <Card d={320} className="wtp-fill rhc-faq">
                                <CardHead title="Frequently Asked Questions" sub={`${faqItems.length} answers`} />
                                <ul className="wtp-list rhc-list">
                                    {faqItems.map((faq) => {
                                        const open = faqAllOpen || expandedFAQ === faq.id;
                                        return (
                                            <li key={faq.id}>
                                                <button
                                                    type="button"
                                                    className={cn("wtp-item wtp-item-btn rhc-q", open && "open")}
                                                    aria-expanded={open}
                                                    onClick={() => toggleFaq(faq.id)}
                                                >
                                                    <Icon name="help" size={16} />
                                                    <div><strong>{faq.question}</strong></div>
                                                    <Icon name={open ? "chevDown" : "chevRight"} size={14} />
                                                </button>
                                                {open && <p className="rhc-answer">{faq.answer}</p>}
                                            </li>
                                        );
                                    })}
                                </ul>
                                <button type="button" className="link-btn rhc-more" onClick={() => setFaqAllOpen(!faqAllOpen)}>
                                    {faqAllOpen ? "Collapse FAQs" : "View All FAQs"} <Icon name="arrowRight" size={14} />
                                </button>
                            </Card>
                        </div>

                        <div className="rhc-col">
                            <Card d={380} className="wtp-fill rhc-videos">
                                <CardHead title="Guided Tutorials" sub="Four short steps each" />
                                <ul className="rhc-video-list">
                                    {videoTutorials.map((video, index) => (
                                        <li key={video.id}>
                                            <button
                                                type="button"
                                                className="rhc-video"
                                                aria-label={`Open tutorial: ${video.title}`}
                                                style={{ "--kc": TUTORIAL_TONES[index % TUTORIAL_TONES.length] } as CSSProperties}
                                                onClick={() => handleVideoPlay(video.id)}
                                            >
                                                <span className="rhc-thumb">
                                                    <Icon name={TUTORIAL_ICONS[index % TUTORIAL_ICONS.length]} size={18} />
                                                    <i className="rhc-play"><Icon name="play" size={10} /></i>
                                                </span>
                                                <span className="rhc-video-txt">
                                                    <small>{video.category} · {video.duration}</small>
                                                    <strong>{video.title}</strong>
                                                    <em>{video.description}</em>
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        </div>
                    </div>

                    {/* Contact Support (template Integrations-style cards) */}
                    <div ref={contactRef} className="wtp-stack rhc-contact-wrap">
                        <span className="wtp-section-title">Contact Support</span>
                        <div className="rhc-contact">
                            <Card d={440} className="wtp-contact" style={{ "--kc": "var(--accent)" } as CSSProperties}>
                                <span className="ct-kpi-ic"><Icon name="chat" size={20} stroke={2} /></span>
                                <h4>Message Support</h4>
                                <p className="wtp-muted">Open a ticket and follow replies in your support inbox.</p>
                                <button type="button" className="btn accent block" onClick={() => handleContactAction("message")}>Message Support</button>
                                <Chip tone="muted"><Icon name="inbox" size={12} /> Reply in your inbox</Chip>
                            </Card>
                            <Card d={500} className="wtp-contact" style={{ "--kc": "var(--green)" } as CSSProperties}>
                                <span className="ct-kpi-ic"><Icon name="mail" size={20} stroke={2} /></span>
                                <h4>Email Support</h4>
                                <p className="wtp-muted">support@zodo.ca</p>
                                <a className="btn outline block" href="mailto:support@zodo.ca">Send Email</a>
                                <Chip tone="muted"><Icon name="mail" size={12} /> Email us anytime</Chip>
                            </Card>
                            <Card d={560} className="wtp-contact" style={{ "--kc": "var(--blue)" } as CSSProperties}>
                                <span className="ct-kpi-ic"><Icon name="phone" size={20} stroke={2} /></span>
                                <h4>Callback</h4>
                                <p className="wtp-muted">Include your number and a suitable time.</p>
                                <button type="button" className="btn outline block" onClick={() => handleContactAction("callback")}>Request a Callback</button>
                                <Chip tone="muted"><Icon name="phone" size={12} /> We will call you back</Chip>
                            </Card>
                        </div>
                    </div>

                    {/* Roofing workflows + status + shortcuts */}
                    <div className="rhc-lower">
                        <Card d={600} className="rhc-workflows">
                            <CardHead title="Roofing Workflows" sub="Jump straight to the page for each stage">
                                <button type="button" className="link-btn" onClick={() => navigate(`${demoPrefix}/projects`)}>
                                    Open projects <Icon name="arrowRight" size={14} />
                                </button>
                            </CardHead>
                            <ol className="rhc-flow">
                                {roofingWorkflows.map((workflow) => (
                                    <li key={workflow.id}>
                                        <span className="rhc-flow-dot" aria-hidden="true" />
                                        <div className="rhc-flow-txt">
                                            <strong>{workflow.title}</strong>
                                            <p>{workflow.description}</p>
                                        </div>
                                        <Link to={`${demoPrefix}${workflow.route}`} className="btn soft sm">
                                            Open <Icon name="arrowRight" size={13} />
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        </Card>

                        <div className="rhc-side">
                            <Card d={640} className="rhc-status">
                                <CardHead title="System Status">
                                    <Chip tone="muted" dot>Status unavailable</Chip>
                                </CardHead>
                                <p className="wtp-muted">
                                    Live service status and uptime are not available in this workspace. Contact Support if you encounter a problem.
                                </p>
                                <button type="button" className="link-btn rhc-more" onClick={() => scrollToSection(contactRef)}>
                                    Contact Support <Icon name="arrowRight" size={14} />
                                </button>
                            </Card>
                            <Card d={680}>
                                <CardHead title="Keyboard Shortcuts" sub="Move faster around the CRM" />
                                <ul className="wtp-list">
                                    {keyboardShortcuts.map((shortcut, index) => (
                                        <li key={index} className="rhc-key-row">
                                            <span>{shortcut.action}</span>
                                            <span className="rhc-keys">
                                                {shortcut.keys.map((key, ki) => <Kbd key={ki}>{key}</Kbd>)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        </div>
                    </div>

                    {/* Feedback */}
                    <Card d={720} className="rhc-feedback">
                        <div className="rhc-fb-body">
                            <CardHead title="Was this helpful?" sub="Your feedback helps us improve the Help Center" />
                            <div className="wtp-row">
                                <button
                                    type="button"
                                    className={cn("btn", feedbackRating === "up" ? "accent" : "outline")}
                                    aria-pressed={feedbackRating === "up"}
                                    onClick={() => setFeedbackRating("up")}
                                >
                                    Yes, helpful <Icon name="check" size={15} />
                                </button>
                                <button
                                    type="button"
                                    className={cn("btn", feedbackRating === "down" ? "accent" : "outline")}
                                    aria-pressed={feedbackRating === "down"}
                                    onClick={() => setFeedbackRating("down")}
                                >
                                    Not really <Icon name="close" size={15} />
                                </button>
                            </div>
                            {feedbackRating && (
                                <textarea
                                    value={feedbackText}
                                    onChange={(e) => setFeedbackText(e.target.value)}
                                    placeholder="Tell us how we can improve (optional)..."
                                    aria-label="Feedback details"
                                    rows={2}
                                    className="input rhc-fb-text"
                                />
                            )}
                        </div>
                        <div className="rhc-fb-side">
                            <button type="button" className="btn accent" onClick={handleFeedbackSubmit}>
                                <Icon name="send" size={15} /> Submit Feedback
                            </button>
                            <small className="wtp-muted">Sent to support as a ticket you can follow</small>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Tutorial modal */}
            {showVideoModal && <TutorialDialog key={showVideoModal} id={showVideoModal} onClose={() => setShowVideoModal(null)} />}
        </div>
    );
}
