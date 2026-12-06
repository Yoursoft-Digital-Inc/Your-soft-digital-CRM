// Isolated component QA: in-memory bundles, mocked API, no live session or remote requests.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import ts from 'typescript';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { chromium, expect } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const mailSource = read('src/pages/LetterBoxPage.tsx');
const mailAst = ts.createSourceFile('mail.tsx', mailSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let mailProfile;
function findMailProfile(node) {
  if (ts.isJsxElement(node) && node.openingElement.tagName.getText(mailAst) === 'button'
      && node.openingElement.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(mailAst) === 'className' && prop.initializer?.text === 'fm-profile')) {
    mailProfile = node.getText(mailAst);
  }
  ts.forEachChild(node, findMailProfile);
}
findMailProfile(mailAst);
assert.ok(mailProfile, 'exercise the actual mailbox profile JSX, not a copied approximation');

// The app's real top bar is the Planora shell's WorkspaceTopBar; it has no profile chip
// (identity lives in the side band's account menu), so the shared-profile checks use the
// real mailbox profile JSX and the top bar is checked for its route actions instead.
const source = `
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import './src/styles/planora/tokens.css';
  import './src/styles/planora/shell.css';
  import {WorkspaceTopBar} from './src/components/shell/WorkspaceTopBar';
  import {useWorkspaceProfile} from './src/components/useWorkspaceProfile';
  import RolesPage from './src/pages/roles/RolesPage';
  const setShowMailboxSettings = () => { window.mailboxClicks = (window.mailboxClicks || 0) + 1; };
  function MailProfile() { const profile = useWorkspaceProfile(); return <div className="zodo-mail-reference" style={{height:'auto',minHeight:0}}>${mailProfile}</div>; }
  createRoot(document.getElementById('root')).render(<>
    <WorkspaceTopBar onOpenSearch={()=>{}} onCreate={()=>{ window.genericCreates = (window.genericCreates || 0) + 1; }} onSave={()=>{}} onExport={()=>{}} />
    <div id="mail-profile-fixture" style={{padding:16}}><MailProfile /></div>
    <RolesPage />
  </>);
`;
const mocks = {
  '@/lib/axios': `export default {get: async (path, config = {}) => {
    if(path === '/permissions') return {data: {data: Array.from({length:148}, (_,i) => ({id:'p'+i, name:'Permission '+i, code:'m'+i, module:'module-'+(i%34), action:'action'+i}))}};
    const rows = path === '/roles'
      ? Array.from({length:205}, (_,i) => ({id:'r'+i, name:'Role '+i, employeesCount:i%3, isSystemRole:i<5, permissions:[], createdAt:'2026-09-19T00:00:00Z'}))
      : Array.from({length:251}, (_,i) => ({id:'e'+i, isActive:i%2===0, user:{firstName:'User '+i,lastName:'Test',email:'user'+i+'@example.test'}}));
    const {page,limit} = config.params;
    return {data:{data:rows.slice((page-1)*limit,page*limit),meta:{page,limit,total:rows.length}}};
  }};`,
  '@/features/demo/DemoContext': 'export const isDemoPath = path => path.startsWith("/demo");',
  '@/components/NotificationBell': 'export const NotificationBell = () => null;',
  // WorkspaceTopBar boundaries that need app providers or would pull in every lazy route.
  '@/lib/route-prefetch': 'export const prefetchProps = () => ({});',
  './DemoNotificationBell': 'export const DemoNotificationBell = () => null;',
  './WorkspaceNavigation': 'export const useWorkspaceNavigation = () => ({ activeGroup: undefined, activeItem: undefined, hrefFor: path => path });',
  './navigation': 'export const fromDemoPath = path => path.startsWith("/demo/") ? path.slice(5) : path;',
  '@/hooks/use-toast': 'const toast = () => {}; export const useToast = () => ({toast});',
  '@/hooks/useIsMobile': 'export const useIsMobile = () => ({isMobile: window.innerWidth < 768});',
  'react-router-dom': `import React from 'react'; export const useLocation = () => ({pathname:'/roles'}); export const useInRouterContext = () => true; export const Link = ({to,...props})=>React.createElement('a',{href:to,...props});`,
};
const bundle = await build({
  absWorkingDir: root, stdin: { contents: source, loader: 'tsx', resolveDir: root },
  bundle: true, write: false, format: 'iife', platform: 'browser', minify: true, outdir: 'roles-header-browser',
  tsconfig: 'tsconfig.app.json', define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'mock-boundaries', setup(builder) {
    builder.onResolve({filter:/.*/}, ({path}) => path in mocks ? {path,namespace:'mock'} : undefined);
    builder.onLoad({filter:/.*/,namespace:'mock'}, ({path}) => ({contents:mocks[path],loader:'js',resolveDir:root}));
  }}],
});
const css = (await postcss([tailwindcss({
  content: [{ raw: source + read('src/pages/roles/RolesPage.tsx') + read('src/components/shell/WorkspaceTopBar.tsx'), extension: 'tsx' }],
})]).process('@tailwind base;\n@tailwind utilities;\n' + read('src/styles/crm-reference-system.css') + read('src/styles/zodo-mail-reference.css'), {from:undefined})).css
  // Planora shell + page styles the bundle imported (top bar, roles page).
  + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n');
const script = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
const server = createServer((req,res) => {
  const js = req.url === '/test.js', style = req.url === '/test.css';
  res.setHeader('Content-Type', js ? 'text/javascript' : style ? 'text/css' : 'text/html');
  res.end(js ? script : style ? css : '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/test.css"></head><body><div id="root"></div><script src="/test.js"></script></body></html>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel:'chrome', headless:true });
  const context = await browser.newContext({viewport:{width:1366,height:900}});
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  // Seed a member who may create roles before the app script reads storage.
  await context.addInitScript(() => localStorage.setItem('permissions', JSON.stringify(['roles.view', 'roles.create'])));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await expect(page.locator('.tm-role-kpi').first().locator('strong')).toHaveText('205');
  const legend = await page.locator('.roles-reference-legend strong').allTextContents();
  assert.equal(legend.reduce((sum,value) => sum+parseInt(value),0),148);
  await expect(page.locator('.roles-reference-donut strong')).toHaveText('148');
  await expect(page.locator('.roles-reference-legend')).toContainText('123 (83.1%)');
  for (const [name, role, userValue] of [
    ['Staff Tester','Staff',JSON.stringify({firstName:'Staff',lastName:'Tester'})],
    ['InfoAdmin','Admin',JSON.stringify({firstName:'InfoAdmin'})],
    ['My account','Staff','{broken'],
    ['Alex'.repeat(80),'Field Manager '.repeat(20).trim(),JSON.stringify({firstName:'Alex'.repeat(80)})],
  ]) {
    await page.evaluate(({userValue,role}) => {
      localStorage.setItem('user',userValue);
      localStorage.setItem('employee',JSON.stringify({role:{name:role}}));
      window.dispatchEvent(new Event('zodo:auth-access-updated'));
    }, {userValue,role});
    await expect(page.locator('.fm-profile-name')).toHaveText(name);
    await expect(page.locator('.fm-profile-role')).toHaveText(role);
    for (const selector of ['.fm-profile-name','.fm-profile-role']) {
      const bounds = await page.locator(selector).evaluate(node => ({width:node.getBoundingClientRect().width,overflow:getComputedStyle(node).overflow,textOverflow:getComputedStyle(node).textOverflow}));
      assert.ok(bounds.width <= 160, `${selector} bounds ${bounds.width}`);
      assert.equal(bounds.overflow,'hidden');
      assert.equal(bounds.textOverflow,'ellipsis');
    }
  }
  await page.locator('.fm-profile').click();
  assert.equal(await page.evaluate(()=>window.mailboxClicks),1,'existing mailbox action is preserved');
  // Top bar: the roles route offers Export and New Role, carries no profile chip or placeholder
  // identity, and New Role reaches the Roles page's create form through zodo:roles-create.
  const topBar = page.locator('header.pl-topbar');
  await expect(topBar.locator('button.pl-btn')).toHaveText(['Export', 'New Role']);
  await expect(topBar).not.toContainText(/Administrator|SAdmin|Open profile/);
  await expect(topBar.getByTestId('workspace-theme-toggle')).toBeVisible();
  await page.evaluate(() => window.addEventListener('zodo:roles-export', () => { window.roleExports = (window.roleExports || 0) + 1; }));
  await topBar.getByRole('button', {name:'Export', exact:true}).click();
  assert.equal(await page.evaluate(() => window.roleExports), 1, 'Export reaches the roles page event');
  await topBar.getByRole('button', {name:'New Role', exact:true}).click();
  await expect(page.getByText('Create New Role').first()).toBeVisible();
  assert.equal(await page.evaluate(() => window.genericCreates), undefined, 'New Role does not fall back to generic create');
  await page.reload();
  await page.getByRole('tab',{name:'User Assignments',exact:true}).click();
  await expect(page.getByText('251 of 251 users')).toBeVisible();
  await page.locator('input[placeholder="Search users\u2026"]').fill('user250@');
  await expect(page.getByText('1 of 251 users')).toBeVisible();
  await expect(page.getByText('user250@example.test')).toBeVisible();
  await page.getByRole('tab',{name:'Roles',exact:true}).click();
  await page.screenshot({path:new URL('../test-results/roles-header-desktop.png',import.meta.url).pathname});
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await expect(page.locator('.roles-reference-donut strong')).toHaveText('148');
  // The Planora top bar stays on phones (the old command bar was hidden): the primary New Role
  // action remains, while the secondary Export action is hidden at this width.
  await expect(page.locator('header.pl-topbar')).toBeVisible();
  await expect(page.locator('header.pl-topbar').getByRole('button', {name:'New Role', exact:true})).toBeVisible();
  await expect(page.locator('header.pl-topbar').getByRole('button', {name:'Export', exact:true})).toBeHidden();
  await expect(page.locator('.tm-role-kpi').filter({hasText:'Total Permissions'}).locator('strong')).toHaveText('148');
  await page.screenshot({path:new URL('../test-results/roles-header-mobile.png',import.meta.url).pathname});
  assert.deepEqual(errors,[]);
  console.log('PASS: isolated desktop/mobile chart and pagination; staff/admin/malformed/long-name actual mailbox profile JSX; preserved mailbox click; top bar Export/New Role reach the roles page; zero page errors. No traces/videos.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
