export interface SupportArticle {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  route: string;
}

export const supportArticles: SupportArticle[] = [
  { id: 'getting-started', title: 'Getting Started with your Roofing Workspace', category: 'Getting Started',
    content: 'Open Dashboard for your roofing overview. Use Leads for homeowner enquiries, Projects for roofing jobs and Tasks for follow-ups. The pages you can access depend on your workspace permissions.',
    tags: ['navigation', 'basics'], route: '/dashboard' },
  { id: 'inspections', title: 'Recording Roof Inspections', category: 'Roofing',
    content: 'Open a homeowner lead and select Inspections. Record the roof assessment, damage observations, materials and scheduling details, then save and review the inspection before using its report.',
    tags: ['inspections', 'roof damage'], route: '/leads' },
  { id: 'claims', title: 'Tracking Insurance Claims', category: 'Roofing',
    content: "Open a lead's Insurance Claims section to record claim details and estimates. Keep them aligned with the insurer's information. Saving a claim record in the CRM does not submit a claim to an insurer.",
    tags: ['insurance', 'claims'], route: '/leads' },
  { id: 'jobs', title: 'Scheduling Roofing Jobs and Crews', category: 'Jobs',
    content: 'Open Projects to review roofing jobs, their customer, assigned team, dates and status. Open a job before editing it, and mark work completed only when the crew has actually finished.',
    tags: ['projects', 'crews'], route: '/projects' },
  { id: 'finance', title: 'Preparing Roofing Quotes and Invoices', category: 'Finance',
    content: 'Use Quotes to prepare an estimate for the correct customer and review scope, materials, quantities and totals. Invoices are on the Invoices page. Available actions depend on your permissions and the record status.',
    tags: ['quotes', 'invoices'], route: '/quotes' },
  { id: 'tickets', title: 'Creating and Updating Support Tickets', category: 'Support',
    content: 'Open Tickets and choose New Ticket. Add a subject, description and the page URL where the issue occurred. You can attach files. Open a ticket to read replies or add a comment. Reopening a closed or resolved ticket requires a comment.',
    tags: ['tickets', 'attachments'], route: '/support/tickets' },
  { id: 'users', title: 'Users, Roles and Permissions', category: 'Account',
    content: 'Use Users to review workspace members and their account status. Authorized administrators can manage role assignments. The Roles page lists roles and permissions. Ask your administrator when a page or action is unavailable.',
    tags: ['users', 'roles', 'permissions'], route: '/users' },
  { id: 'files', title: 'Finding Job Photos and Documents', category: 'Files',
    content: 'Open File Manager to browse workspace files such as roof photos and signed documents. Use the preview or download action on a file. You must be signed in with permission to access the file; a copied upload address is not a public sharing link.',
    tags: ['files', 'photos'], route: '/filemanager' },
];

export const supportFaqs = [
  { id: 'inspection', question: 'Where do I record roof damage from an inspection?', category: 'Jobs',
    answer: "Open the homeowner's lead and select Inspections. Save the roof assessment and damage observations, then review the saved inspection before sharing its report." },
  { id: 'crews', question: 'Where can I see which team is assigned to a roofing job?', category: 'Jobs',
    answer: 'Open Projects and select the job to review its customer, assigned team, dates and status. Ask your administrator if Projects is unavailable to your account.' },
  { id: 'claim', question: 'Does saving an insurance claim submit it to the insurer?', category: 'Insurance',
    answer: "No. The Insurance Claims section records claim details in the CRM. Confirm submission and claim decisions directly through the insurer's own process." },
  { id: 'invoices', question: 'Where can I find quotes and invoices?', category: 'Billing',
    answer: 'Open Quotes or Invoices from workspace navigation. Select a record to review its details. Access and available actions depend on your permissions.' },
  { id: 'password', question: 'How do I reset a forgotten password?', category: 'Account',
    answer: 'Use Forgot Password on the sign-in page to request a reset. Follow the reset link if an email is delivered. Contact your workspace administrator if you cannot access your account.' },
  { id: 'access', question: 'Why is a page or action unavailable?', category: 'Account',
    answer: 'Access depends on your workspace role and permissions. Ask your workspace administrator to review your role assignment.' },
  { id: 'reopen', question: 'How do I reopen a support ticket?', category: 'General',
    answer: 'Open a resolved or closed ticket, choose Reopen and add a comment explaining what still needs attention. You can include the page URL and additional attachments. Updating tickets requires permission.' },
  { id: 'mobile', question: 'Can my crew use the workspace on a phone?', category: 'General',
    answer: 'Open your workspace address in a mobile browser and sign in. Use the navigation menu to reach the pages available to your account.' },
];

export const supportFaqCategories = [
  { id: 'all', label: 'All Topics', count: supportFaqs.length },
  ...Array.from(new Set(supportFaqs.map(faq => faq.category))).map(category => ({
    id: category.toLowerCase(), label: category,
    count: supportFaqs.filter(faq => faq.category === category).length,
  })),
];

export function getSupportTicketCounts(tickets: ReadonlyArray<{ status: string }>) {
  return {
    open: tickets.filter(ticket => ticket.status === 'open').length,
    inProgress: tickets.filter(ticket => ticket.status === 'in-progress').length,
    waiting: tickets.filter(ticket => ticket.status === 'waiting').length,
    resolved: tickets.filter(ticket => ticket.status === 'resolved' || ticket.status === 'closed').length,
  };
}
