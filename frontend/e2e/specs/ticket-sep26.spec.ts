import { test, expect, type Page } from "@playwright/test";
import { formatLastSeen } from '../../src/components/chat/utils';

const corporate = "http://127.0.0.1:4384";
test.beforeEach(async ({ context }) => {
  await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await context.routeWebSocket("**/*", socket => socket.close());
});
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

for (const width of [320, 393, 768, 1440, 1920]) {
  test(`product pages share alignment and visible rocket at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const metrics = [];
    for (const url of [`${corporate}/product/`, "/product"]) {
      await page.goto(url);
      await expect(page.locator(".pp-features-grid")).toBeVisible();
      await page.locator(".pp-cta-icon").scrollIntoViewIfNeeded();
      await expect.poll(() => page.locator(".pp-cta-icon img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(page.locator(".pp-cta-icon")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      metrics.push(await page.locator(".pp-features-grid, .pp-hero-inner, .pp-built-inner, .pp-cta-inner").evaluateAll(nodes => nodes.map(el=>Math.round(el.getBoundingClientRect().width))));
      await noOverflow(page);
      if (width > 1024) {
        const rows=await page.locator('.pp-logo-item').evaluateAll(nodes=>nodes.map(el=>Math.round(el.getBoundingClientRect().top)));
        expect(rows).toHaveLength(5);
        expect(new Set(rows).size).toBe(1);
      }
      await page.locator(".pp-cta").screenshot({ path: info.outputPath(`cta-${url.startsWith(corporate) ? 'corporate' : 'roofing'}-${width}.png`) });
    }
    if (width > 1024) expect(metrics[0]).toEqual(metrics[1]);
  });
}

for (const width of [320, 393, 768]) {
  test(`login checkbox, footer and hero artwork at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 852 });
    await page.route("**/api/v1/auth/oauth/providers", route=>route.fulfill({json:{success:true,data:[]}}));
    await page.goto("/login");
    const checkbox = page.getByRole("checkbox", {name:"Remember me"});
    await expect(checkbox).toBeVisible();
    const box = await checkbox.boundingBox();
    expect(box!.width).toBe(15); expect(box!.height).toBe(15);
    await checkbox.uncheck(); await expect(checkbox).not.toBeChecked();
    await noOverflow(page);
    await page.screenshot({path:info.outputPath(`login-${width}.png`),fullPage:true});
    await page.goto(`${corporate}/`);
    const hero = page.locator(".section-hero");
    await expect(hero).toBeVisible();
    const boxes = await hero.evaluate(el=>{
      const b=(s:string)=>el.querySelector(s)!.getBoundingClientRect().toJSON();
      return {title:b('.hero-title'), tick:b('.bluetick'), note:b('.sticky-group'), paper:b('.leftoverlaycard'), cta:b('.btn-cta'), ai:b('.centertext4')};
    });
    expect(boxes.tick.bottom).toBeLessThanOrEqual(boxes.title.top + 1);
    expect(boxes.paper.top).toBeLessThan(boxes.note.top + 80);
    expect(boxes.ai.top).toBeGreaterThan(boxes.cta.bottom);
    await noOverflow(page);
    await hero.screenshot({path:info.outputPath(`corporate-hero-${width}.png`)});
  });
}

test('pricing uses available icon styles and preserves plan switching', async ({page})=>{
  await page.setViewportSize({width:393,height:852});
  await page.goto(`${corporate}/pricing/`);
  for(const icon of ['chart-simple','gears','puzzle-piece','user-tie','shield-halved']) {
    await expect(page.locator(`.pricing-compare-table .fa-${icon}`)).toHaveClass(/fa-solid/);
  }
  for(const plan of ['starter','growth','pro']) {
    await page.getByRole('combobox',{name:'Compare plan'}).selectOption(plan);
    await expect(page.locator('.pricing-compare-table')).toHaveAttribute('data-selected-plan',plan);
  }
  await noOverflow(page);
});

test('all six product detail links open substantive pages with metadata and related navigation', async ({page})=>{
  await page.goto(`${corporate}/product/`);
  await expect(page.locator('.pp-dashboard-img')).toHaveAttribute('src',/roofing-dashboard-20260926.jpg/);
  await expect.poll(()=>page.locator('.pp-dashboard-img').evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
  const links=await page.locator('.pp-feature-link').evaluateAll(nodes=>nodes.map(n=>(n as HTMLAnchorElement).getAttribute('href')!));
  expect(new Set(links).size).toBe(6);
  for(const link of links) {
    await page.setViewportSize({width:393,height:852});
    const response=await page.goto(corporate+link+'/');
    expect(response!.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.detail-capabilities article')).toHaveCount(3);
    await expect(page.locator('.detail-steps li')).toHaveCount(4);
    await expect(page.locator('.detail-related a')).toHaveCount(5);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://www.zodo.ca'+link);
    await expect(page.locator('.product-detail').getByRole('link',{name:'Book a demo',exact:true})).toHaveAttribute('href','/book-demo');
    await noOverflow(page);
  }
});

test('career enquiry validates, submits to the existing backend and handles failure', async ({page})=>{
  await page.goto(`${corporate}/careers/`);
  await expect(page.getByRole('heading',{name:'Careers at ZODO'})).toBeVisible();
  const messages:any[]=[]; let fail=false;
  await page.route('**/api/v1/public/contact',route=>{
    messages.push(route.request().postDataJSON());
    return route.fulfill({status:fail?503:202,json:{success:!fail}});
  });
  await page.getByRole('button',{name:'Send career enquiry'}).click();
  expect(messages).toHaveLength(0);
  const fill=async()=>{
    await page.getByLabel('First name',{exact:true}).fill('Local');
    await page.getByLabel('Last name',{exact:true}).fill('Test');
    await page.getByLabel('Email',{exact:true}).fill('test@example.test');
    await page.getByLabel('Experience, interests and portfolio link').fill('Local mocked career enquiry for testing.');
    await page.getByRole('checkbox').check();
  };
  await fill(); await page.getByRole('button',{name:'Send career enquiry'}).click();
  await expect(page.getByRole('status')).toContainText('Thanks.');
  expect(messages[0]).toMatchObject({topic:'careers',email:'test@example.test',consent:'on'});
  fail=true; await fill(); await page.getByRole('button',{name:'Send career enquiry'}).click();
  await expect(page.getByRole('status')).toContainText('could not send');
  await expect(page.getByLabel('Email',{exact:true})).toHaveValue('test@example.test');
});

test('contact pages contain only the approved location and email',async({page})=>{
  for(const url of ['/contact',`${corporate}/contact/`]) {
    await page.goto(url);
    await expect(page.locator('.cp-office-card')).toContainText('Surrey, BC, Canada');
    await expect(page.locator('.cp-office-card')).toContainText('contact@zodo.ca');
    await expect(page.locator('body')).not.toContainText('100 University Ave');
    await expect(page.locator('body')).not.toContainText('+1 (647) 123-4567');
  }
});

test('on-page chat validates, retains failed messages and closes accessibly', async ({page}) => {
  await page.setViewportSize({width:393,height:852});
  for (const url of ['/contact', `${corporate}/contact/`]) {
    const sent: any[] = []; let fail = false;
    await page.route('**/api/v1/public/website-chat/**', route => {
      if(route.request().method()==='GET') return route.fulfill({json:{success:true,data:{online:false,status:'OPEN',messages:[]}}});
      sent.push(route.request().postDataJSON());
      return route.fulfill({status:fail?503:201,json:{success:!fail,message:fail?'Chat unavailable. Please try again.':'OK',data:{id:'chat',token:'a'.repeat(64),status:'OPEN',messages:[]}}});
    });
    await page.goto(url);
    await page.getByRole('button',{name:'Chat with us',exact:true}).click();
    const dialog=page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Chat with ZODO');
    await dialog.getByRole('button',{name:'Start chat',exact:true}).click();
    expect(sent).toHaveLength(0);
    const fill=async()=>{
      await dialog.getByLabel('Your name',{exact:true}).fill('Local Test');
      await dialog.getByLabel('Email (optional)',{exact:true}).fill('local@example.test');
      await dialog.getByLabel('How can we help?',{exact:true}).fill('Mocked support question, no real message.');
      await dialog.getByRole('checkbox').check();
    };
    fail=true; await fill(); await dialog.getByRole('button',{name:'Start chat',exact:true}).click();
    await expect(dialog.getByRole('status')).toContainText('Chat unavailable');
    await expect(dialog.getByLabel('Email (optional)',{exact:true})).toHaveValue('local@example.test');
    fail=false; await dialog.getByRole('button',{name:'Start chat',exact:true}).click();
    await expect(dialog.getByRole('status')).toContainText('Message received');
    expect(sent[0]).toMatchObject({email:'local@example.test',consent:true});
    const bounds=await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(15);
    expect(bounds!.y).toBeGreaterThanOrEqual(15);
    expect(Math.abs(bounds!.x*2+bounds!.width-393)).toBeLessThanOrEqual(2);
    expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(393);
    expect(bounds!.height).toBeLessThanOrEqual(852);
    await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('button',{name:'Chat with us',exact:true})).toBeFocused();
    await noOverflow(page);
  }
});

test('legacy careers enquiry links reach the careers page', async ({page})=>{
  await page.goto(`${corporate}/contact/?intent=careers`);
  await expect(page).toHaveURL(/\/careers\/?$/);
  await expect(page.getByRole('heading',{name:'Careers at ZODO'})).toBeVisible();
});

test('last-seen labels handle missing, invalid and recent activity accurately',()=>{
  expect(formatLastSeen()).toBe('Last seen unavailable');
  expect(formatLastSeen(new Date('invalid'))).toBe('Last seen unavailable');
  expect(formatLastSeen(new Date(Date.now()-10*60_000))).toBe('Last active 10m ago');
  expect(formatLastSeen(new Date(Date.now()+60_000))).toBe('Last active just now');
});

test('workspace branding fits and chat presence refreshes without a page reload', async ({page}, info)=>{
  await page.setViewportSize({width:1440,height:900});
  await page.addInitScript(()=>{
    localStorage.setItem('accessToken','local-test-only');
    localStorage.setItem('tenant',JSON.stringify({id:'local',name:'Yoursoft Digital Inc.',plan:'premium',onboardingCompleted:true}));
    localStorage.setItem('user',JSON.stringify({id:'me-user',firstName:'Local',lastName:'Test'}));
    localStorage.setItem('employee',JSON.stringify({id:'me',role:{name:'Admin'}}));
    localStorage.setItem('permissions',JSON.stringify(['*']));
    localStorage.setItem('onboardingCompleted','true');
  });
  let active=false;
  const other=()=>({id:'other',employeeId:'other',userId:'other-user',name:'Test Colleague',email:'colleague@example.test',avatar:null,status:active?'online':'away',lastSeen:new Date(Date.now()-(active?0:10*60_000)).toISOString()});
  const conversation=()=>({id:'local-chat',isGroup:false,name:null,participants:[{...other(),id:'me',employeeId:'me',userId:'me-user',name:'Local Test'},other()],unreadCount:0,lastMessage:null,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if (!path.startsWith('/api/')) return route.fallback();
    let data:any={};
    if(path.endsWith('/settings/company/branding')) data={companyName:'Yoursoft Digital Incorporated Long Workspace Name',logoUrl:'/assets/zodo-crm-mark.svg'};
    if(path.endsWith('/sessions/current-status')) data={active:true,warning:false,expiresAt:new Date(Date.now()+3600000).toISOString()};
    if(path.endsWith('/employees/me')) data={id:'me',isActive:true,user:{id:'me-user',firstName:'Local',lastName:'Test',email:'local@example.test'}};
    if(path.endsWith('/chat/directory')||path.endsWith('/notifications')||path.endsWith('/messages')) data=[];
    if(path.endsWith('/chat/conversations')) data=[conversation()];
    if(path.endsWith('/chat/conversations/local-chat')) data=conversation();
    return route.fulfill({json:{success:true,data}});
  });
  await page.goto('/chats?conversationId=local-chat');
  await expect(page.locator('#app-bootstrap-loader')).toHaveCount(0);
  await expect(page.getByText('Last active 10m ago',{exact:true}).first()).toBeVisible();
  const brand=page.locator('.zodo-sidebar-brand-name');
  await expect(brand).toHaveAttribute('title','Yoursoft Digital Incorporated Long Workspace Name');
  const brandBounds=await brand.boundingBox(), toggleBounds=await page.getByRole('button',{name:'Collapse navigation',exact:true}).boundingBox();
  expect(brandBounds!.x+brandBounds!.width).toBeLessThanOrEqual(toggleBounds!.x+1);
  await page.screenshot({path:info.outputPath('sidebar-chat-desktop.png')});
  await page.getByRole('button',{name:'Collapse navigation',exact:true}).click();
  await page.getByRole('button',{name:'Expand navigation',exact:true}).click();
  await expect(brand).toBeVisible();
  active=true;
  await expect(page.getByText('Online',{exact:true}).first()).toBeVisible({timeout:20000});
  await noOverflow(page);
});
