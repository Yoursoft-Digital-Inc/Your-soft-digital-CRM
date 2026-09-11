// The public Roofing site must describe this product, not the corporate template's fictional releases.
export function prepareRoofingUpdates(page: Document) {
  if (!page.querySelector(".wn-main")) return;
  const highlights = [
    ["AI Roof Estimator", "Review property information and roof measurements when preparing a roofing estimate.", "/product/ai-roof-estimator"],
    ["Roofing lead management", "Keep customer details, roofing requests and follow-up tasks together in your CRM.", "/product/customer-crm"],
    ["Estimates and invoicing", "Prepare proposals and track invoices and payments for your roofing jobs.", "/product/invoicing"],
    ["Mobile roofing workspace", "Access your roofing workspace from the office or the field with responsive navigation and job views.", "/product/mobile-app"],
    ["Job and crew coordination", "Organize roofing projects, assign work and follow progress across the job board.", "/product/job-management"],
    ["Interactive sample workspace", "Explore the Roofing CRM with sample leads, jobs and estimates without changing customer records.", "/demo"],
    ["Responsive public pages", "Browse product information, contact the Roofing team and read our policies on phones, tablets and desktop screens.", "/contact"],
  ];
  page.title = "What's New in ZODO Roofing";
  page.querySelector(".wn-hero-title")!.textContent = "What's new in ZODO Roofing";
  page.querySelector(".wn-hero-desc")!.textContent = "Explore the tools and improvements available in the Roofing workspace, from lead capture and roof estimates to crew coordination and invoicing.";
  page.querySelector<HTMLInputElement>(".wn-search-bar input")?.classList.add("wn-search-input");
  page.querySelector(".wn-sort-dropdown")?.remove();
  page.querySelector(".wn-load-more")?.remove();
  page.querySelectorAll(".wn-month-title").forEach((title, index) => { title.textContent = index === 0 ? "Roofing workspace" : "Explore your workflow"; });
  page.querySelectorAll(".wn-update-card-wrapper").forEach((card, index) => {
    const [title, description, href] = highlights[index];
    card.id = `roofing-highlight-${index}`;
    card.querySelector(".wn-card-title")!.textContent = title;
    card.querySelector(".wn-card-desc")!.textContent = description;
    card.querySelector(".wn-date")!.textContent = "ZODO Roofing";
    card.querySelector(".wn-tag")!.textContent = "Product highlights";
    card.querySelector(".wn-badge")!.textContent = "EXPLORE";
    const link = page.createElement("a");
    link.href = href;
    link.textContent = "Explore feature";
    link.setAttribute("aria-label", `Explore ${title}`);
    card.querySelector(".wn-card-arrow")!.replaceWith(link);
  });
  const sidebar = page.querySelector(".wn-sidebar")!;
  sidebar.replaceChildren();
  const heading = page.createElement("h3");
  heading.className = "wn-filter-title";
  heading.textContent = "ROOFING WORKSPACE";
  sidebar.append(heading);
  highlights.forEach(([title], index) => {
    const link = page.createElement("a");
    link.href = `#roofing-highlight-${index}`;
    link.textContent = title;
    link.className = "roofing-update-nav";
    sidebar.append(link);
  });
  const mockNav = page.querySelectorAll(".wn-mockup-nav .wn-nav-item");
  ["Roofing workspace", "AI estimates", "Leads", "Tasks", "Invoices", "Jobs", "Crews", "Reports"].forEach((label, index) => {
    if (mockNav[index]) mockNav[index].textContent = label;
  });
}
