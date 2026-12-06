import {
    MessageSquare, Mail, Calendar, CreditCard, Cloud, Github,
    FileText, Phone, Video, BarChart3, Database, Zap, Globe, Shield,
    Webhook, Sparkles, Receipt, Users, Target, FolderKanban, Clock,
    type LucideIcon,
} from "lucide-react";

export type IntegrationStatus = "configured" | "not_configured" | "coming_soon" | "loading" | "unavailable";
export type IntegrationCategory = "All" | "Roofing & Field" | "Communication" | "CRM & Sales" | "Marketing" | "Finance" | "Productivity" | "Developer" | "AI & Analytics" | "Storage";

export interface Integration {
    id: string;
    name: string;
    description: string;
    icon: LucideIcon;
    category: IntegrationCategory;
    status: IntegrationStatus;
    color: string;
    bgColor: string;
    settingsKey?: "smtp" | "imap";
    setupPath?: string;
    /** Label of the button that opens `setupPath`. */
    actionLabel?: string;
}

export type EmailConfigurationState =
    | { status: "loading" | "error" | "demo" }
    | { status: "loaded"; smtp?: boolean; imap?: boolean };

export const categories: IntegrationCategory[] = [
    "All", "Roofing & Field", "Communication", "CRM & Sales", "Marketing", "Finance", "Productivity", "Developer", "AI & Analytics", "Storage",
];

// The catalog describes capabilities, never tenant connections or activity.
export const integrations: Integration[] = [
    { id: "smtp", name: "Email (SMTP)", description: "Outgoing email configuration for your mailbox", icon: Mail, category: "Communication", status: "loading", color: "text-primary", bgColor: "bg-primary/10", settingsKey: "smtp" },
    { id: "imap", name: "Email (IMAP)", description: "Incoming email configuration for your mailbox", icon: Mail, category: "Communication", status: "loading", color: "text-success-ink", bgColor: "bg-success/10", settingsKey: "imap" },
    { id: "whatsapp", name: "WhatsApp Business", description: "Homeowner messaging through Meta or Twilio", icon: MessageSquare, category: "Communication", status: "coming_soon", color: "text-success-ink", bgColor: "bg-success/10" },
    // Roofing & Field
    { id: "eagleview", name: "EagleView Measurements", description: "Aerial roof measurement reports ordered from the Roof Estimator", icon: Target, category: "Roofing & Field", status: "unavailable", color: "text-[#0F6CBD]", bgColor: "bg-[#0F6CBD]/10", setupPath: "/roof-estimator", actionLabel: "Open Roof Estimator" },
    { id: "hover", name: "Hover 3D Measurements", description: "Import 3D property models and roof pitch measurements", icon: Target, category: "Roofing & Field", status: "coming_soon", color: "text-[#2563EB]", bgColor: "bg-[#2563EB]/10" },
    { id: "companycam", name: "CompanyCam", description: "Attach crew job-site photos to roofing jobs and inspections", icon: FileText, category: "Roofing & Field", status: "coming_soon", color: "text-[#0EA5E9]", bgColor: "bg-[#0EA5E9]/10" },
    { id: "hailtrace", name: "HailTrace", description: "Storm and hail maps to plan canvassing after weather events", icon: Globe, category: "Roofing & Field", status: "coming_soon", color: "text-[#7C3AED]", bgColor: "bg-[#7C3AED]/10" },
    { id: "abc-supply", name: "ABC Supply", description: "Order shingles, underlayment and roofing materials for jobs", icon: Receipt, category: "Roofing & Field", status: "coming_soon", color: "text-[#C2410C]", bgColor: "bg-[#C2410C]/10" },

    // Communication
    { id: "slack", name: "Slack", description: "Send notifications and updates to Slack channels", icon: MessageSquare, category: "Communication", status: "coming_soon", color: "text-[#E01E5A]", bgColor: "bg-[#E01E5A]/10" },
    { id: "teams", name: "Microsoft Teams", description: "Collaborate with your team via Teams integration", icon: Users, category: "Communication", status: "coming_soon", color: "text-[#6264A7]", bgColor: "bg-[#6264A7]/10" },
    { id: "twilio", name: "Twilio", description: "SMS and voice updates for homeowners and crews", icon: Phone, category: "Communication", status: "coming_soon", color: "text-[#F22F46]", bgColor: "bg-[#F22F46]/10" },
    { id: "zoom", name: "Zoom", description: "Schedule and join meetings directly from CRM", icon: Video, category: "Communication", status: "coming_soon", color: "text-[#2D8CFF]", bgColor: "bg-[#2D8CFF]/10" },

    // CRM & Sales
    { id: "salesforce", name: "Salesforce", description: "Bidirectional sync with Salesforce CRM", icon: Cloud, category: "CRM & Sales", status: "coming_soon", color: "text-[#00A1E0]", bgColor: "bg-[#00A1E0]/10" },
    { id: "hubspot", name: "HubSpot", description: "Import contacts and deals from HubSpot", icon: Target, category: "CRM & Sales", status: "coming_soon", color: "text-[#FF7A59]", bgColor: "bg-[#FF7A59]/10" },
    { id: "pipedrive", name: "Pipedrive", description: "Sync pipeline stages and deal data", icon: FolderKanban, category: "CRM & Sales", status: "coming_soon", color: "text-[#017737]", bgColor: "bg-[#017737]/10" },

    // Marketing
    { id: "mailchimp", name: "Mailchimp", description: "Sync contacts and automate email campaigns", icon: Mail, category: "Marketing", status: "coming_soon", color: "text-[#FFE01B]", bgColor: "bg-[#FFE01B]/10" },
    { id: "sendgrid", name: "SendGrid", description: "Transactional and marketing email delivery", icon: Mail, category: "Marketing", status: "coming_soon", color: "text-[#1A82E2]", bgColor: "bg-[#1A82E2]/10" },
    { id: "google-ads", name: "Google Ads", description: "Track ad campaigns and lead attribution", icon: Globe, category: "Marketing", status: "coming_soon", color: "text-[#4285F4]", bgColor: "bg-[#4285F4]/10" },

    // Finance
    { id: "stripe", name: "Stripe", description: "Receive homeowner invoice payments directly into your company's Stripe account", icon: CreditCard, category: "Finance", status: "unavailable", color: "text-[#635BFF]", bgColor: "bg-[#635BFF]/10", setupPath: "/workspace/integrations/stripe", actionLabel: "Payment settings" },
    { id: "quickbooks", name: "QuickBooks", description: "Sync invoices and financial data", icon: Receipt, category: "Finance", status: "coming_soon", color: "text-[#2CA01C]", bgColor: "bg-[#2CA01C]/10" },
    { id: "paypal", name: "PayPal", description: "Accept PayPal payments on invoices", icon: CreditCard, category: "Finance", status: "coming_soon", color: "text-[#003087]", bgColor: "bg-[#003087]/10" },

    // Productivity
    { id: "google-cal", name: "Google Calendar", description: "Bidirectional calendar sync", icon: Calendar, category: "Productivity", status: "coming_soon", color: "text-[#4285F4]", bgColor: "bg-[#4285F4]/10" },
    { id: "notion", name: "Notion", description: "Sync projects and docs with Notion workspace", icon: FileText, category: "Productivity", status: "coming_soon", color: "text-[#6B7280]", bgColor: "bg-[#6B7280]/10" },
    { id: "zapier", name: "Zapier", description: "Connect with 5,000+ apps via automated workflows", icon: Zap, category: "Productivity", status: "coming_soon", color: "text-[#FF4F00]", bgColor: "bg-[#FF4F00]/10" },
    { id: "clockify", name: "Clockify", description: "Sync time tracking and timesheets", icon: Clock, category: "Productivity", status: "coming_soon", color: "text-[#03A9F4]", bgColor: "bg-[#03A9F4]/10" },

    // Developer
    { id: "github", name: "GitHub", description: "Link repositories, track issues and PRs", icon: Github, category: "Developer", status: "coming_soon", color: "text-[#6B7280]", bgColor: "bg-[#6B7280]/10" },
    { id: "jira", name: "Jira", description: "Sync tasks and sprints with Jira projects", icon: FolderKanban, category: "Developer", status: "coming_soon", color: "text-[#0052CC]", bgColor: "bg-[#0052CC]/10" },
    { id: "webhooks", name: "Custom Webhooks", description: "Send real-time event data to any endpoint", icon: Webhook, category: "Developer", status: "coming_soon", color: "text-primary", bgColor: "bg-primary/10" },

    // AI & Analytics
    { id: "openai", name: "OpenAI", description: "Workspace-managed OpenAI provider connection", icon: Sparkles, category: "AI & Analytics", status: "coming_soon", color: "text-[#10A37F]", bgColor: "bg-[#10A37F]/10" },
    { id: "google-analytics", name: "Google Analytics", description: "Track website traffic and conversion funnels", icon: BarChart3, category: "AI & Analytics", status: "coming_soon", color: "text-[#E37400]", bgColor: "bg-[#E37400]/10" },
    { id: "mixpanel", name: "Mixpanel", description: "Product analytics and user behavior tracking", icon: BarChart3, category: "AI & Analytics", status: "coming_soon", color: "text-[#7856FF]", bgColor: "bg-[#7856FF]/10" },

    // Storage
    { id: "google-drive", name: "Google Drive", description: "Store and share files from Google Drive", icon: Cloud, category: "Storage", status: "coming_soon", color: "text-[#4285F4]", bgColor: "bg-[#4285F4]/10" },
    { id: "dropbox", name: "Dropbox", description: "Sync documents and attachments via Dropbox", icon: Database, category: "Storage", status: "coming_soon", color: "text-[#0061FF]", bgColor: "bg-[#0061FF]/10" },
    { id: "aws-s3", name: "AWS S3", description: "Enterprise file storage and backup", icon: Shield, category: "Storage", status: "coming_soon", color: "text-[#FF9900]", bgColor: "bg-[#FF9900]/10" },
];

export function getIntegrationCatalog(email: EmailConfigurationState): Integration[] {
    return integrations.map((integration) => {
        if (!integration.settingsKey) return integration;
        const configured = email.status === "loaded" ? email[integration.settingsKey] : undefined;
        const status: IntegrationStatus = email.status === "loading"
            ? "loading"
            : typeof configured === "boolean"
                ? configured ? "configured" : "not_configured"
                : "unavailable";
        return { ...integration, status };
    });
}
