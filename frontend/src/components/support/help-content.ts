export interface SupportArticle {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  route: string;
}

export const supportArticles: SupportArticle[] = [
  { id: 'getting-started', title: 'Getting Started with ZODO CRM', category: 'Getting Started',
    content: 'Open Dashboard for your workspace overview. Use Leads, Contacts, Projects and Tasks to find your work. The pages you can access depend on your workspace permissions.',
    tags: ['navigation', 'basics'], route: '/dashboard' },
  { id: 'tickets', title: 'Creating and Updating Support Tickets', category: 'Support',
    content: 'Open Tickets and choose New Ticket. Add a subject, description and the page URL where the issue occurred. You can attach files. Open a ticket to read replies or add a comment. Reopening a closed or resolved ticket requires a comment.',
    tags: ['tickets', 'attachments'], route: '/support/tickets' },
  { id: 'finance', title: 'Managing Invoices and Quotes', category: 'Finance',
    content: 'Use Invoices to find invoice records and open their details. Quotes are available on the Quotes page. Available create, edit and payment actions depend on your permissions and the record status.',
    tags: ['invoices', 'quotes'], route: '/invoice' },
  { id: 'calendar', title: 'Calendar and Scheduling', category: 'Productivity',
    content: 'Open Calendar to review scheduled events. Select an event to see its details. Event creation and editing require the appropriate calendar permissions.',
    tags: ['calendar', 'events'], route: '/calendar' },
  { id: 'users', title: 'Users, Roles and Permissions', category: 'Account',
    content: 'Use Users to review workspace members and their account status. Authorized administrators can manage role assignments. The Roles page lists roles and permissions. Ask your administrator when a page or action is unavailable.',
    tags: ['users', 'roles', 'permissions'], route: '/users' },
  { id: 'files', title: 'Finding and Downloading Files', category: 'Files',
    content: 'Open File Manager to browse workspace files. Use the preview or download action on a file. You must be signed in with permission to access the file; a copied upload address is not a public sharing link.',
    tags: ['files', 'downloads'], route: '/filemanager' },
];

export const supportFaqs = [
  { id: 'password', question: 'How do I reset a forgotten password?', category: 'Account',
    answer: 'Use Forgot Password on the sign-in page to request a reset. Follow the reset link if an email is delivered. Contact your workspace administrator if you cannot access your account.' },
  { id: 'invoices', question: 'Where can I find invoices and quotes?', category: 'Billing',
    answer: 'Open Invoices or Quotes from workspace navigation. Select a record to review its details. Access and available actions depend on your permissions.' },
  { id: 'calendar', question: 'Where can I review scheduled events?', category: 'Features',
    answer: 'Open Calendar to review events and select an event for its details. Ask your administrator if Calendar is unavailable to your account.' },
  { id: 'access', question: 'Why is a page or action unavailable?', category: 'Security',
    answer: 'Access depends on your workspace role and permissions. Ask your workspace administrator to review your role assignment.' },
  { id: 'reopen', question: 'How do I reopen a support ticket?', category: 'General',
    answer: 'Open a resolved or closed ticket, choose Reopen and add a comment explaining what still needs attention. You can include the page URL and additional attachments. Updating tickets requires permission.' },
  { id: 'mobile', question: 'How can I access my workspace on a phone?', category: 'General',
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
