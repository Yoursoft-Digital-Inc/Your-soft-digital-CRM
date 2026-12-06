export const updates = [
  { id: 'website-chat-20260927', title: 'In-page conversations with ZODO support', description: 'Contact-page chat keeps your conversation and staff replies in the website. Staff availability is shown before you send.', link: 'https://www.zodo.ca/contact', date: '2026-09-27T09:00:00Z' },
  { id: 'contact-navigation-20260927', title: 'Contact and navigation improvements', description: 'Contact-page demo booking links and expandable FAQs are connected. The header logo returns to the homepage.', link: 'https://www.zodo.ca/contact', date: '2026-09-27T09:00:00Z' },
  { id: 'careers-20260926', title: 'Careers at ZODO', description: 'Learn about the team and contact us about future opportunities through the careers page.', link: 'https://www.zodo.ca/careers', date: '2026-09-26T09:00:00Z' },
];
const xml = value => String(value).replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]);
export const renderFeed = () => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>ZODO product updates</title><link>https://www.zodo.ca/whats-new</link><description>Published ZODO website and product improvements</description><language>en-ca</language>${updates.map(item => `<item><title>${xml(item.title)}</title><description>${xml(item.description)}</description><link>${xml(item.link)}</link><guid isPermaLink="false">${item.id}</guid><pubDate>${new Date(item.date).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
