// Final-A #101: a refused change shows the server's reason, and the shell re-reads permissions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const readSource = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

function loadFunctions(path, names, globals = {}) {
  const ast = ts.createSourceFile(path, readSource(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = [];
  const visit = (node) => {
    if ((ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
      || (ts.isVariableStatement(node) && node.declarationList.declarations.some((d) => ts.isIdentifier(d.name) && names.includes(d.name.text)))) declarations.push(node);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  const source = `${declarations.map((node) => node.getText(ast)).join('\n')}\nexport { ${names.join(', ')} };`;
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', ...Object.keys(globals), compiled)(module, module.exports, ...Object.values(globals));
  return module.exports;
}

function setup(pathname = '/client-groups') {
  const toasts = [];
  const events = [];
  const fns = loadFunctions('services/api/http-client.ts',
    ['PERMISSION_DENIED_DEFAULT_MESSAGE', 'permissionDeniedMessage', 'surfacePermissionDenied', 'wasPermissionDeniedShown'], {
      toast: (t) => toasts.push(t),
      ACCESS_DENIED_EVENT: 'zodo:access-denied',
      isDemoPath: (p) => p.startsWith('/demo'),
      window: { location: { pathname }, dispatchEvent: (e) => events.push(e.type) },
      Event: class { constructor(type) { this.type = type; } },
    });
  return { ...fns, toasts, events };
}

test('a 403 on DELETE shows the server reason once and marks the error', () => {
  const { surfacePermissionDenied, wasPermissionDeniedShown, toasts, events } = setup();
  const error = { config: { method: 'delete' }, response: { status: 403, data: { message: 'You do not have permission: groups.delete' } } };
  surfacePermissionDenied(error);
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].description, 'You do not have permission: groups.delete');
  assert.equal(toasts[0].variant, 'destructive');
  assert.equal(wasPermissionDeniedShown(error), true);
  assert.deepEqual(events, ['zodo:access-denied']);
});

test('a 403 without a message falls back; GETs and other statuses do not toast', () => {
  const { surfacePermissionDenied, toasts, events, PERMISSION_DENIED_DEFAULT_MESSAGE } = setup();
  surfacePermissionDenied({ config: { method: 'post' }, response: { status: 403, data: {} } });
  assert.equal(toasts[0].description, PERMISSION_DENIED_DEFAULT_MESSAGE);
  surfacePermissionDenied({ config: { method: 'get' }, response: { status: 403, data: { message: 'x' } } });
  surfacePermissionDenied({ config: { method: 'delete' }, response: { status: 500, data: { message: 'x' } } });
  assert.equal(toasts.length, 1);
  assert.equal(events.length, 2);
});

test('the interceptor runs it, the shell re-syncs on it, and the pages do not double-toast', () => {
  const client = readSource('services/api/http-client.ts');
  assert.match(client, /surfaceFieldValidationErrors\(error\);\s*surfacePermissionDenied\(error\);/);
  const app = readSource('App.tsx');
  assert.match(app, /addEventListener\(ACCESS_DENIED_EVENT, handleAccessDenied\)/);
  const groups = readSource('pages/ClientGroups.tsx');
  assert.match(groups, /console\.error\('Delete failed', err\);[\s\S]{0,80}wasPermissionDeniedShown\(err\)/);
  assert.match(groups, /p\.canDelete !== false \? \["divider", \{ label: "Delete"/);
  const contacts = readSource('pages/ClientContactList.tsx');
  assert.match(contacts, /"Delete contact error:", error\);\s*if \(wasPermissionDeniedShown\(error\)\) return;/);
  assert.match(contacts, /a\.canDelete !== false \? \["divider", \{ label: "Delete"/);
});
