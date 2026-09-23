import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ context, baseURL }) => {
  expect(new URL(baseURL!).hostname).toBe("127.0.0.1");
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname.startsWith("/api/")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: {} }) });
    } else if (url.origin === new URL(baseURL!).origin && ["GET", "HEAD"].includes(req.method())) {
      await route.continue();
    } else if (req.resourceType() === "stylesheet") {
      await route.fulfill({ status: 200, contentType: "text/css", body: "" });
    } else await route.abort();
  });
  await context.routeWebSocket("**/*", socket => socket.close());
});

const ready = (page: Page) => expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

for (const width of [320, 390, 518, 768, 1024]) {
  test(`TK-0118 menu controls align and work at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/"); await ready(page);
    await expect(page.locator('link[href*="/landing/styles.css"]').first()).toHaveAttribute("href", /\?v=20260920$/);
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const menu = page.getByRole("dialog", { name: "Navigation menu" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login");
    const geometry = await menu.locator(".mobile-nav-header-actions").evaluate(el => {
      return [...el.children].map(item => {
        const rect = item.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(item);
        const text = range.getBoundingClientRect();
        return { inside: rect.left >= 0 && rect.right <= innerWidth, height: rect.height,
          centerDelta: Math.abs((text.top + text.bottom - rect.top - rect.bottom) / 2) };
      });
    });
    expect(geometry.every(item => item.inside && item.height >= 44)).toBe(true);
    expect(geometry[0].centerDelta).toBeLessThan(3);
    expect(geometry[1].centerDelta).toBeLessThan(3);
    await noOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`menu-${width}.png`) });
    await menu.getByRole("button", { name: "Close menu" }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeFocused();
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await menu.getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
}

for (const width of [320, 390, 518, 768, 1440]) {
  test(`TK-0127 reference crew artwork and corner composition at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto("/"); await ready(page);
    const hero = page.locator(".section-hero");
    await expect(hero).toBeVisible();
    await expect(page.getByRole("img", { name: "Crew scheduling and job dispatch", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "Crew scheduling and job dispatch", exact: true })).toHaveAttribute("src", /\?v=20260923$/);
    await expect(page.locator('link[href*="/landing/ticket-public-updates.css"]').first()).toHaveAttribute("href", /\?v=20260923$/);
    const geometry = await hero.evaluate(async section => {
      const rect = section.getBoundingClientRect();
      const images = [...section.querySelectorAll<HTMLImageElement>(".hero-notes-svg,.hero-reminder-svg,.hero-tasks-svg,.hero-integrations-svg")];
      await Promise.all(images.map(img => img.decode()));
      const content = section.querySelector(".btn-cta")!.getBoundingClientRect();
      return images.map(img => {
        const box = img.getBoundingClientRect();
        return { loaded: img.naturalWidth > 0, inside: box.left >= rect.left - 24 && box.right <= rect.right + 24 && box.top >= rect.top && box.bottom <= rect.bottom,
          overlapsContent: box.left < content.right && box.right > content.left && box.top < content.bottom && box.bottom > content.top };
      });
    });
    expect(geometry).toHaveLength(4);
    expect(geometry.every(img => img.loaded)).toBe(true);
    if (width < 768) {
      expect(geometry.every(img => img.inside)).toBe(true);
      expect(geometry.every(img => !img.overlapsContent)).toBe(true);
    }
    await noOverflow(page);
    await hero.screenshot({ path: testInfo.outputPath(`hero-${width}.png`) });
  });
}

for (const path of ["/contact", "/blog/roofing-crm"]) {
  test(`TK-0118 shared mobile menu on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path); await ready(page);
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const signin = page.locator(".mobile-nav-overlay.active").getByRole("link", { name: "Sign in", exact: true });
    await expect(signin).toHaveCSS("align-items", "center");
    await expect(signin).toHaveAttribute("href", "/login");
    await noOverflow(page);
  });
}

for (const width of [320, 390, 1440]) {
  test(`TK-0121 notifications are readable, dismissible, accessible at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/login"); await ready(page);
    const email = page.getByPlaceholder("Enter your email address");
    await email.fill("test@example.test");
    for (const variant of ["default", "success", "destructive"] as const) {
      // Exercise the actual shared application toast components, without a production mutation.
      await page.evaluate(async variant => {
        const { toast } = await import("/src/hooks/use-toast.ts");
        toast({ title: `${variant} notification`, description: "A clear explanation with next steps. Your changes remain available.", variant, duration: Infinity });
      }, variant);
      const notice = page.locator(".zodo-toast[data-state=open]");
      await expect(notice).toBeVisible();
      await expect(notice).toHaveCSS("opacity", "1");
      await expect(email).toBeFocused();
      const box = await notice.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await expect(notice.getByRole("button", { name: "Dismiss notification" })).toHaveCSS("opacity", "1");
      await expect(notice).not.toHaveCSS("background-color", "rgb(239, 68, 68)");
      const audit = await new AxeBuilder({ page }).include(".zodo-toast-viewport").withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(audit.violations).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath(`notice-${variant}-${width}.png`) });
      await notice.getByRole("button", { name: "Dismiss notification" }).click();
      await expect(notice).toHaveCount(0);
      await email.focus();
    }
    await page.evaluate(async () => {
      const { toast } = await import("/src/components/ui/sonner.tsx");
      toast.success("Saved successfully", { description: "Your workspace has been updated.", duration: Infinity });
    });
    const sonner = page.locator("[data-sonner-toast]");
    await expect(sonner).toBeVisible();
    await expect(sonner).toHaveCSS("border-radius", "8px");
    await expect(sonner).toHaveCSS("position", "absolute");
    await sonner.locator("[data-close-button]").click();
    await expect(sonner).toHaveCount(0);
    await noOverflow(page);
  });
}

test("TK-0121 failed OTP is not presented as sent and can be retried without duplicate requests", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let sends = 0;
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/auth/signup/otp/send", async route => {
    sends++;
    if (sends === 2) await wait;
    await route.fulfill({ status: sends === 2 ? 200 : 503, contentType: "application/json", body: JSON.stringify(sends !== 2
      ? { message: "SMS verification is temporarily unavailable. Please try again." }
      : { success: true, data: { destination: "+1555***0100", expiresIn: 300 } }) });
  });
  await page.goto("/signup"); await ready(page);
  await page.getByPlaceholder("Alex Morgan").fill("Test Owner");
  await page.getByPlaceholder("alex@company.com").fill("owner@example.test");
  await page.getByPlaceholder("Minimum 6 characters").fill("secret123");
  await page.getByPlaceholder("Re-enter password").fill("secret123");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByPlaceholder("Acme Roofing").fill("Mock Roofing");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByPlaceholder("555 010 2200").fill("5550100100");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("checkbox", { name: /14-day free trial/ }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("#otp-send-error")).toBeVisible();
  await expect(page.locator(".zodo-otp-note")).toContainText("has not been sent");
  await expect(page.getByRole("button", { name: "Verify & Create" })).toBeDisabled();
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(page.locator("#otp-send-error")).toBeVisible();
  await page.getByRole("button", { name: "Try sending again" }).click();
  await expect(page.getByRole("button", { name: "Sending code..." })).toBeDisabled();
  expect(sends).toBe(2);
  release();
  await expect(page.locator("#otp-send-error")).toHaveCount(0);
  await expect(page.locator(".zodo-otp-note")).toContainText("Sent by text message");
  await expect(page.getByRole("button", { name: "Resend code" })).toBeEnabled();
  expect(sends).toBe(2);
  await page.getByRole("button", { name: "Resend code" }).click();
  await expect(page.locator("#otp-send-error")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try sending again" })).toBeEnabled();
  await expect(page.locator(".zodo-toast[data-state=open]")).toHaveCSS("opacity", "1");
  expect(sends).toBe(3);
});

test("TK-0121 support creation uses the success notice without claiming email delivery", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("accessToken", "local-mock-token");
    localStorage.setItem("user", JSON.stringify({ id: "test-owner", firstName: "Test", lastName: "Owner" }));
    localStorage.setItem("employee", JSON.stringify({ id: "test-employee", role: { name: "Admin" } }));
    localStorage.setItem("tenant", JSON.stringify({ id: "test-tenant", name: "Test Roofing", slug: "test-roofing", plan: "premium", onboardingCompleted: true,
      availableModules: ["support"], enabledModules: ["support"], availableFeatures: ["support"], enabledFeatures: ["support"] }));
    localStorage.setItem("permissions", JSON.stringify(["*"]));
    localStorage.setItem("onboardingCompleted", "true");
  });
  const posts: unknown[] = [];
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path.endsWith("/support-tickets")) {
      if (route.request().method() === "POST") {
        posts.push(route.request().postDataJSON());
        data = { id: "local-ticket", ticketNumber: "TK-LOCAL", subject: "Local test", description: "Local verification only", status: "OPEN", priority: "MEDIUM",
          category: "Technical", requesterName: "Test Owner", requesterEmail: "test@example.test", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          messages: [], attachments: [], activity: [], tags: [], messagesCount: 0, internalNotesCount: 0 };
      } else data = { data: [], meta: { total: 0, page: 1, totalPages: 1 } };
    } else if (path.endsWith("/sessions/current-status")) data = { active: true, warning: false, logoutAt: null, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
    else if (path.endsWith("/notifications")) data = [];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data }) });
  });
  await page.goto("/support/tickets"); await ready(page);
  await page.getByRole("button", { name: "New Ticket", exact: true }).first().click();
  const form = page.getByRole("dialog", { name: "Create Support Ticket" });
  const submit = form.getByRole("button", { name: "Create Ticket", exact: true });
  await expect(submit).toBeDisabled();
  await form.getByPlaceholder("Brief description of the issue").fill("Local test");
  await form.getByPlaceholder("Provide details about the issue...").fill("Local verification only");
  await submit.click();
  await expect(form).toBeHidden();
  const notice = page.locator(".zodo-toast[data-state=open]");
  await expect(notice).toContainText("TK-LOCAL is now in your support inbox");
  await expect(notice).not.toContainText("email has been sent");
  await expect(notice).toHaveClass(/zodo-toast--success/);
  expect(posts).toEqual([{ subject: "Local test", description: "Local verification only", priority: "MEDIUM", category: "Technical" }]);
  await notice.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(notice).toHaveCount(0);
});
