import { test, expect } from '@playwright/test';

const corporate = 'http://127.0.0.1:4384';
const sales = 'http://127.0.0.1:4385';
test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    // Reproduce the Sales Nginx asset alias with the local static server.
    if (url.port === '4385' && url.pathname.startsWith('/zodo-site/')) {
      url.pathname = url.pathname.slice('/zodo-site'.length);
      return route.continue({url:url.href});
    }
    return route.continue();
  });
  await context.routeWebSocket('**/*', socket => socket.close());
});

for (const width of [320, 393, 768, 1440, 1920]) {
  test(`supplied hero artwork, layers and mobile spacing at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const sites = [['corporate', corporate], ['roofing', '/']];
    if (process.env.SALES_PUBLIC_DIR) sites.push(['sales', sales]);
    for (const [name, url] of sites) {
      await page.goto(url);
      const hero = page.locator('.section-hero');
      await expect(hero).toBeVisible();
      await expect(hero.getByAltText('Proudly a Canadian company')).toBeVisible();
      await expect.poll(() => hero.locator('img').evaluateAll(nodes => nodes.every(n => (n as HTMLImageElement).complete && (n as HTMLImageElement).naturalWidth > 0))).toBe(true);
      const geometry = await hero.evaluate(el => {
        const box = (s: string) => el.querySelector(s)!.getBoundingClientRect().toJSON();
        const z = (s: string) => Number(getComputedStyle(el.querySelector(s)!).zIndex);
        return { pair: box('.hero-brand-pair'), logo: box('.hero-brand-pair .hero-center-logo-card'), badge: box('.hero-brand-pair .hero-center-logo-card:last-child'), clock: box('.clock'), tick: box('.bluetick'), paper: box('.leftoverlaycard img'), title: box('.hero-title'), cta: box('.btn-cta'), ai: box('.centertext4'), paperZ:z('.leftoverlaycard'), crewZ:z('.sticky-group'), rightZ:z('.rightoverlaycard'), houseZ:z('.hero-reminder-svg') };
      });
      expect(geometry.logo.right).toBeLessThan(geometry.badge.left);
      expect(geometry.ai.top).toBeGreaterThan(geometry.cta.bottom);
      if (name === 'corporate' && width < 1200) {
        expect(geometry.clock.left - geometry.pair.right).toBeGreaterThanOrEqual(6);
        expect(geometry.tick.bottom).toBeLessThan(geometry.title.top);
        expect(geometry.tick.top).toBeGreaterThan(geometry.paper.top);
        expect(geometry.tick.bottom).toBeLessThan(geometry.paper.bottom);
      }
      if (name === 'roofing') {
        expect(geometry.paperZ).toBeGreaterThan(geometry.crewZ);
        expect(geometry.rightZ).toBeGreaterThan(geometry.houseZ);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await hero.screenshot({ path: info.outputPath(`${name}-hero-${width}.png`) });
    }
  });
}

for (const width of [320, 393, 768]) {
  test(`advanced task artwork reaches card edges at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 852 });
    await page.goto(corporate);
    const card = page.locator('.feat-row2-left');
    await card.scrollIntoViewIfNeeded();
    const g = await card.evaluate(el => {
      const b=(s:string)=>el.querySelector(s)!.getBoundingClientRect().toJSON();
      return {card:el.getBoundingClientRect().toJSON(), art:b('.feat-row2-cards'),tasks:b('.feat-img-tasks')};
    });
    expect(Math.abs(g.card.bottom-g.art.bottom)).toBeLessThanOrEqual(2);
    expect(Math.abs(g.card.right-g.art.right)).toBeLessThanOrEqual(2);
    expect(g.tasks.right).toBeGreaterThan(g.card.right);
    expect(g.tasks.bottom).toBeGreaterThan(g.card.bottom);
    await card.screenshot({path:info.outputPath(`tasks-${width}.png`)});
  });
}

test('all pricing CTAs are visible, keyboard accessible and navigate', async ({page})=>{
  await page.setViewportSize({width:393,height:852});
  for(let i=0;i<8;i++) {
    await page.goto(`${corporate}/pricing/`);
    const link=page.locator('.pricing-card .pricing-btn, .pricing-card .pricing-footer-link').nth(i);
    await expect(link).toBeVisible();
    await expect(link).not.toHaveAttribute('aria-disabled','true');
    await expect(link).toHaveCSS('opacity','1');
    const href=await link.getAttribute('href');
    expect(href).toMatch(/roofing\.zodo\.ca\/signup|\/book-demo\?interest=roofing/);
    await page.route('https://roofing.zodo.ca/signup',route=>route.fulfill({contentType:'text/html',body:'<h1>Signup destination</h1>'}));
    await link.press('Enter');
    await expect(page).toHaveURL(/\/signup$|\/book-demo\/?\?interest=roofing$/);
  }
});

test('supplied dashboard and existing workflow graphic are used without changing content',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const widths=[];
  for(const url of [corporate,'/']) {
    await page.goto(url);
    const preview=page.locator('.section-solutions .dashboard-preview');
    widths.push((await preview.boundingBox())!.width);
    await expect(page.locator('.hiw-house-illustration img')).toHaveAttribute('src',/leadtojobhome\.svg/);
    if(url==='/') {
      await expect(preview.locator('img')).toHaveAttribute('src',/roofing-dashboard-20260926\.jpg/);
      await expect.poll(()=>preview.locator('img').evaluate((n:HTMLImageElement)=>n.naturalWidth)).toBe(3658);
    }
  }
  expect(widths).toEqual([1120,1120]);
  await page.goto(`${corporate}/about/`);
  await expect(page.locator('.dashboard-mockup-img')).toHaveAttribute('src',/roofing-dashboard-20260926\.jpg/);
  await expect.poll(()=>page.locator('.dashboard-mockup-img').evaluate((n:HTMLImageElement)=>n.naturalWidth)).toBe(3658);
});

for (const width of [393, 1440]) {
  test(`both Roofing demo CTAs book a meeting while public demo stays accessible at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('https://www.zodo.ca/book-demo/**', route => route.fulfill({
      contentType: 'text/html', body: '<h1>Scheduling destination</h1>',
    }));
    for (const selector of ['.navbar-container .btn-getdemo', '[data-testid="landing-demo-cta"]']) {
      await page.goto('/');
      await page.locator(selector).click();
      await expect(page).toHaveURL('https://www.zodo.ca/book-demo/?interest=roofing');
    }
    await page.goto('/demo');
    await expect(page.getByTestId('demo-experience-modal')).toBeVisible();
    await expect(page).toHaveURL(/\/demo$/);
  });
}
