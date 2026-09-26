import {test,expect} from '@playwright/test';
const corporate = 'http://127.0.0.1:4384';
test.beforeEach(async({context})=>{await context.route('**/*',route=> new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort());await context.routeWebSocket('**/*',socket=>socket.close());});
for (const width of [320,390,768,1440]) {
  test(`corporate layout and repaired actions at ${width}`,async({page},info)=>{
    await page.setViewportSize({width,height:900});
    for(const path of ['/about/','/careers/','/pricing/','/contact/','/whats-new/']) {
      await page.goto(corporate+path);
      await expect(page.locator('.navbar .nav-logo a')).toHaveAttribute('href','/');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
      if(path==='/about/') {
        await expect(page.getByRole('heading',{name:'ZODO: software for a connected business.'})).toBeVisible();
        const buttons=await page.locator('.about-hero .hero-buttons').boundingBox();expect(buttons!.y+buttons!.height).toBeLessThan(900);
        await expect(page.locator('.product-grid-label').filter({hasText:'Calendar'})).toHaveCount(1);
        await expect.poll(()=>page.locator('.dashboard-mockup-img').evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBe(3658);
      }
      if(path==='/careers/') {await expect.poll(()=>page.locator('.career-hero-image').evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBe(1671); await expect(page.locator('.career-brand')).toHaveCSS('color','rgb(37, 99, 235)');}
      if(path==='/pricing/') { const b=await page.locator('.pricing-floating-home-badge').boundingBox();expect(b!.x).toBeGreaterThanOrEqual(0);expect(b!.x+b!.width).toBeLessThanOrEqual(width); }
      if(path==='/contact/') {
        const booking=page.getByRole('link',{name:/Book a Demo/i});expect(await booking.count()).toBeGreaterThanOrEqual(2);
        for(const link of await booking.all()) await expect(link).toHaveAttribute('href','/book-demo');
        await page.getByRole('button',{name:'View all FAQs'}).click();await expect(page.locator('#additional-contact-faqs')).toBeVisible();
        await page.getByText('Can I try ZODO before choosing a plan?').click();
        await expect(page.locator('#additional-contact-faqs details[open]')).toBeVisible();
      }
      if(path==='/whats-new/') {
        for(const label of ['Subscribe to Updates','Subscribe Now']) {
          await page.getByRole('button',{name:label,exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();
          const box=await page.getByRole('dialog').boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(width);
          await page.getByRole('button',{name:'Close subscription dialog'}).click();
        }
        await expect(page.getByRole('link',{name:'RSS Feed'})).toHaveAttribute('href','https://www.zodo.ca/rss.xml');
      }
      await page.screenshot({path:info.outputPath(`${path.replaceAll('/','')}-${width}.png`)});
    }
  });
  test(`Roofing workflow badge and home link at ${width}`,async({page})=>{
    await page.setViewportSize({width,height:900});await page.goto('/');
    const positions=await page.locator('.hiw-flow-badge').evaluate(el=>({badge:el.getBoundingClientRect().toJSON(),parent:el.parentElement!.getBoundingClientRect().toJSON()}));
    expect(Math.abs((positions.badge.x+positions.badge.width/2)-(positions.parent.x+positions.parent.width/2))).toBeLessThan(2);
    await page.goto('/contact');await expect(page.locator('.nav-logo a').first()).toHaveAttribute('href','/');
  });
}

test('chat visitor and admin exchange messages, retry safely, and close at mobile widths',async({page,browser})=>{
  const id='00000000-0000-4000-8000-000000000001',token='a'.repeat(64);let status='OPEN';let messages:any[]=[];let writes=0;let failReply=true;
  const routes = async (context:any) => context.route('https://api.zodo.ca/api/v1/**',async(route:any)=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname;
    const body=request.method()==='GET'?null:request.postDataJSON();let data:any;
    if(path.endsWith('/availability')) data={online:true};
    else if(path.endsWith('/presence')) data=null;
    else if(path.endsWith('/status')) {status=body.status;data={id,name:'QA Visitor',site:'zodo',status,messages};}
    else if(path.endsWith('/messages')) {
      if(!messages.some(m=>m.clientMessageId===body.clientMessageId)){writes++;messages.push({id:String(writes),...body,isStaff:path.includes('/admin/'),senderName:path.includes('/admin/')?'QA Support':'QA Visitor',createdAt:new Date().toISOString()});}
      if(path.includes('/admin/') && failReply) {failReply=false;await route.fulfill({status:503,json:{success:false}});return;}
      data={id,name:'QA Visitor',site:'zodo',status,messages};
    } else if(request.method()==='POST') {messages=[{id:'first',...body,isStaff:false,senderName:body.name,createdAt:new Date().toISOString()}];data={id,token,status,messages};}
    else if(path.endsWith('/admin/website-chat')) data={data:[{id,name:'QA Visitor',site:'zodo',status,messages:[...messages].reverse()}],total:1};
    else data={id,name:'QA Visitor',site:'zodo',status,messages};
    await route.fulfill({json:{success:true,data}});
  });
  await routes(page.context());await page.setViewportSize({width:390,height:844});await page.goto(corporate+'/contact/');
  await page.getByRole('button',{name:'Chat with us'}).click();await page.getByLabel('Your name').fill('QA Visitor');await page.getByLabel('How can we help?').fill('My support question');await page.getByRole('dialog').getByRole('checkbox').check();await page.getByRole('button',{name:'Start chat',exact:true}).click();
  await expect(page.getByRole('log')).toContainText('My support question');
  const adminContext=await browser.newContext({viewport:{width:390,height:844}});
  await adminContext.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());await routes(adminContext);
  await adminContext.addInitScript(()=>{localStorage.setItem('admin_token','test-only');sessionStorage.setItem('zodo-admin-crm','sales');});
  const admin=await adminContext.newPage();await admin.goto('http://127.0.0.1:4386/website-chats');
  await admin.getByRole('button',{name:/QA Visitor/}).click();await expect(admin.getByRole('log')).toContainText('My support question');
  await admin.getByLabel('Reply',{exact:true}).fill('Here is the staff reply');await admin.getByRole('button',{name:'Send reply'}).click();
  await expect(admin.getByLabel('Reply',{exact:true})).toHaveValue('Here is the staff reply');await admin.getByRole('button',{name:'Send reply'}).click();
  await expect(page.getByRole('log')).toContainText('Here is the staff reply');expect(writes).toBe(1);
  await page.getByRole('dialog').getByLabel('Message',{exact:true}).fill('<script>not executed</script>');await page.getByRole('dialog').getByRole('button',{name:'Send message'}).click();await expect(admin.getByRole('log')).toContainText('<script>not executed</script>');
  expect(await admin.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await admin.getByRole('button',{name:'Close chat',exact:true}).click();await expect(page.getByRole('button',{name:'Start a new chat'})).toBeVisible();await page.getByRole('button',{name:'Start a new chat'}).click();await expect(page.getByLabel('Your name')).toBeVisible();
  await adminContext.close();
});

test('subscription validates consent and supports explicit confirmation/unsubscribe',async({page,request})=>{
  const calls:any[]=[];
  await page.route('https://api.zodo.ca/api/v1/public/update-subscriptions/**',route=>{calls.push({path:new URL(route.request().url()).pathname,body:route.request().postDataJSON()});return route.fulfill({json:{success:true,message:'Request accepted'}});});
  await page.goto(corporate+'/whats-new/');await page.getByRole('button',{name:'Subscribe Now'}).click();await page.getByLabel('Email',{exact:true}).fill('local@example.test');await page.getByRole('button',{name:'Subscribe',exact:true}).click();expect(calls).toHaveLength(0);await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Subscribe',exact:true}).click();await expect(page.getByRole('status')).toContainText('Request accepted');expect(calls[0].body.consent).toBe(true);
  for(const action of ['confirm','unsubscribe']) {await page.goto(corporate+`/whats-new/#${action}-updates=${'a'.repeat(64)}`);await expect(page.getByRole('dialog')).toBeVisible();expect(page.url()).not.toContain('a'.repeat(64));await page.getByRole('button',{name:action==='confirm'?'Confirm subscription':'Unsubscribe',exact:true}).click();await expect(page.getByRole('status')).toContainText('Request accepted');expect(calls.at(-1).path).toContain('/'+action);}
  const feed=await request.get(corporate+'/rss.xml');expect(feed.status()).toBe(200);expect(await feed.text()).toContain('<rss version="2.0">');
});
