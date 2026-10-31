export const productDetails = [
  {
    slug: "crm-leads", title: "CRM & Leads", summary: "Keep every enquiry, customer conversation and next step connected.",
    intro: "A contact list is only the beginning. ZODO connects the people you work with to the opportunities, tasks and jobs that need your attention.",
    capabilities: [
      ["Capture the context", "Keep contact details, enquiry sources and customer requirements together so your team can pick up a conversation without starting again."],
      ["Give each lead an owner", "Assign responsibility, set priorities and track the next follow-up. Search and filter your pipeline to find the work that needs attention."],
      ["Carry the relationship forward", "Move from lead to client and keep the customer's jobs, estimates and communications connected as the relationship grows."],
    ],
    steps: ["Record an enquiry and its source", "Assign an owner and follow-up task", "Review the opportunity with the customer", "Convert the lead and plan the next job"],
    question: "Can different team members manage different leads?", answer: "Assignment and permission controls help teams share responsibility without giving everyone the same access. Your demo can cover the roles and hand-offs your team needs.",
  },
  {
    slug: "jobs-projects", title: "Jobs & Projects", summary: "Take work from approval to completion with a shared view of progress.",
    intro: "Bring the job scope, customer, crew and supporting files into one workflow. Office and field teams can follow the same record instead of reconciling separate spreadsheets.",
    capabilities: [
      ["Organize the work", "Connect jobs to customers, record the scope and keep important dates and responsibilities visible."],
      ["Track each stage", "Use job lists and the Kanban board to review upcoming work, spot blocked jobs and move work through its next stage."],
      ["Keep evidence nearby", "Keep job files, notes and inspection details with the work they support, then follow through to estimates and invoices."],
    ],
    steps: ["Create a job for the customer", "Assign the team and schedule the work", "Update progress and add supporting files", "Review completion and prepare billing"],
    question: "Can we use our existing job stages?", answer: "Bring your current process to the demo. The sales team can show how your stages map to the available job and pipeline configuration in the CRM you choose.",
  },
  {
    slug: "estimates-proposals", title: "Estimates & Proposals", summary: "Turn a clear scope of work into a proposal your customer can review.",
    intro: "Build estimates around the actual work, with itemized pricing and customer details. Keep the commercial conversation connected to the lead, client and job.",
    capabilities: [
      ["Define the scope", "Add line items, quantities and pricing, then review taxes and totals before sharing an estimate."],
      ["Present a clear proposal", "Preview the customer-facing document and include the information needed to understand the work and make a decision."],
      ["Follow the decision", "Track estimate status and approvals so the team knows which work is ready for scheduling and invoicing."],
    ],
    steps: ["Choose the client and relevant job", "Add the scope and itemized prices", "Preview and share the proposal", "Follow up and record the outcome"],
    question: "Can we review a proposal before sending it?", answer: "Yes. The estimate workflow includes a preview so you can check the customer details, scope and totals before sharing. Ask for a walkthrough using a typical job from your business.",
  },
  {
    slug: "invoices-payments", title: "Invoices & Payments", summary: "See what has been billed, what is due and what has been paid.",
    intro: "Keep invoicing linked to the customer and work completed. Give the office a consistent view of balances and payment records without losing the job context.",
    capabilities: [
      ["Create clear invoices", "Prepare itemized invoices with customer details, due dates and totals. Review the document before sharing it."],
      ["Track outstanding balances", "Use invoice status and payment records to distinguish paid work from money still outstanding."],
      ["Connect your payment process", "Review supported payment options and integration requirements with the team. Processing availability depends on the provider and your account setup."],
    ],
    steps: ["Prepare the invoice for approved work", "Check amounts, terms and due date", "Share it through the configured workflow", "Record payment and review the balance"],
    question: "Does a demo charge a payment method?", answer: "No. The public demo uses sample records and simulated actions. Real payment processing requires an authenticated workspace and a configured payment provider.",
  },
  {
    slug: "calendar-scheduling", title: "Calendar & Scheduling", summary: "Coordinate appointments, follow-ups and team commitments in one schedule.",
    intro: "Make the next customer visit or team task easy to find. Connect scheduling to the people and work in your CRM so important commitments do not get lost in messages.",
    capabilities: [
      ["Plan customer appointments", "Schedule follow-ups, inspections and meetings with relevant details and a clear owner."],
      ["Review team commitments", "Use the calendar and task views to see upcoming work and adjust plans when priorities change."],
      ["Keep the context", "Open event details and connected records so the person taking the next step has the information they need."],
    ],
    steps: ["Choose the customer or task", "Set the date, time and owner", "Review the team's schedule", "Complete the appointment and record the next step"],
    question: "Can I connect an external calendar?", answer: "Integration availability depends on the CRM and account configuration. The demo team can confirm supported providers and show the setup before you commit to a workflow.",
  },
  {
    slug: "reports-analytics", title: "Reports & Analytics", summary: "Review your pipeline, operational workload and financial progress together.",
    intro: "Use the records your team already maintains to understand where work stands. Start with a shared dashboard, then examine the measures relevant to your business.",
    capabilities: [
      ["Review business activity", "See lead, job and billing indicators together, with the underlying records available for follow-up."],
      ["Spot work that needs attention", "Compare pipeline stages, overdue items and outstanding balances to decide where the team should focus."],
      ["Ask practical questions", "Bring the reports you currently use to the demo. Confirm available metrics, filters and exports for your chosen CRM and plan."],
    ],
    steps: ["Keep CRM records up to date", "Review the dashboard and reporting period", "Inspect the relevant jobs or invoices", "Assign follow-up actions to the team"],
    question: "Are the figures on the website real customer results?", answer: "Product previews and the public demo use example data to explain the interface. Your authenticated workspace reports use your own records and configured features.",
  },
];

const featureLink = (item) => `/product/${item.slug}`;
export function renderProductDetail(item) {
  return `<main class="product-detail">
    <section class="detail-intro"><div class="detail-inner">
      <nav aria-label="Breadcrumb"><a href="/product">Product</a> / <span>${item.title}</span></nav>
      <h1>${item.title}</h1><p class="detail-lead">${item.summary}</p><p>${item.intro}</p>
      <a class="pp-btn-primary" href="/book-demo">Book a demo</a>
      <figure><img src="../product-page-images/roofing-dashboard-20260926.jpg" alt="Example ZODO Roofing CRM workspace" width="3658" height="1720"><figcaption>Product preview with example data. Features vary by CRM and plan.</figcaption></figure>
    </div></section>
    <section class="detail-section"><div class="detail-inner"><h2>What your team can do</h2><div class="detail-capabilities">${item.capabilities.map(([title, copy])=>`<article><h3>${title}</h3><p>${copy}</p></article>`).join("")}</div></div></section>
    <section class="detail-section detail-tint"><div class="detail-inner"><h2>A connected workflow</h2><ol class="detail-steps">${item.steps.map(step=>`<li>${step}</li>`).join("")}</ol></div></section>
    <section class="detail-section"><div class="detail-inner"><h2>Before you get started</h2><details open><summary>${item.question}</summary><p>${item.answer}</p></details><h2 class="detail-related-title">Explore the rest of ZODO</h2><nav class="detail-related" aria-label="Related product features">${productDetails.filter(other=>other!==item).map(other=>`<a href="${featureLink(other)}">${other.title}</a>`).join("")}</nav><a class="pp-btn-primary" href="/book-demo">See it with your workflow</a></div></section>
  </main>`;
}

export function renderCareers() {
  return `<main class="product-detail careers-page">
    <section class="detail-intro"><div class="detail-inner career-hero"><div><nav aria-label="Breadcrumb"><a href="/">ZODO</a> / <span>Careers</span></nav><h1>Careers at <span class="career-brand">ZODO</span></h1><p class="detail-lead">Help build practical software for the teams running real businesses.</p><p>We are an early-stage team building connected CRM products for sales, operations and field work. We care about clear thinking, useful design and software that works for the people using it.</p><a class="pp-btn-primary" href="#career-enquiry">Introduce yourself</a></div><img class="career-hero-image" src="../product-page-images/zodo-career-20260927.jpg" alt="ZODO careers illustration: a team building software together" width="1671" height="941"></div></section>
    <section class="detail-section"><div class="detail-inner"><span class="career-section-label">Our work</span><h2>The work we care about</h2><div class="detail-capabilities"><article><h3>Useful product design</h3><p>Understand real workflows and make complex work easier to navigate on desktop and mobile.</p></article><article><h3>Reliable engineering</h3><p>Build dependable integrations, protect customer data and test the details that make software trustworthy.</p></article><article><h3>Customer understanding</h3><p>Listen carefully, explain clearly and turn feedback into improvements people can feel in their daily work.</p></article></div></div></section>
    <section class="detail-section detail-tint"><div class="detail-inner"><span class="career-section-label">Careers</span><h2>Opportunities</h2><p>We are not advertising specific vacancies on this page right now. You are welcome to tell us about your experience and the kind of work you would like to do. An enquiry is not an application for an advertised role or a promise of employment.</p></div></section>
    <section class="detail-section" id="career-enquiry"><span class="career-section-label">Join our team</span><div class="detail-inner career-enquiry"><div><h2>Tell us about your work</h2><p>Include your area of interest and a link to your portfolio or professional profile. Please do not send identity documents, financial details or other sensitive information.</p><p>We will reply by email if there is a suitable next step. Read our <a href="/privacy-policy">Privacy Policy</a> before submitting.</p></div><form class="cp-form" data-careers-form>
      <div class="cp-form-row"><div class="cp-form-group"><label for="career-first">First name</label><input id="career-first" name="firstName" autocomplete="given-name" maxlength="80" required></div><div class="cp-form-group"><label for="career-last">Last name</label><input id="career-last" name="lastName" autocomplete="family-name" maxlength="80" required></div></div>
      <div class="cp-form-group"><label for="career-email">Email</label><input id="career-email" name="email" type="email" autocomplete="email" maxlength="254" required></div><input type="hidden" name="topic" value="careers">
      <div class="cp-form-group"><label for="career-message">Experience, interests and portfolio link</label><textarea id="career-message" name="message" rows="6" minlength="5" maxlength="500" required></textarea><span>Up to 500 characters</span></div>
      <label class="career-consent"><input name="consent" type="checkbox" required> I consent to ZODO using these details to respond to my career enquiry.</label><button type="submit" class="cp-btn-primary">Send career enquiry</button>
    </form></div></section>
  </main>`;
}
