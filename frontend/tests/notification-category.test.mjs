import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const mod = { exports: {} };
const source = readFileSync(new URL('../src/features/notifications/utils/notification-category.ts', import.meta.url), 'utf8');
new Function('module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(mod, mod.exports);
const { notificationCategory, matchesNotificationCategory } = mod.exports;
test('API notifications without category are classified from their real target', () => {
  assert.equal(notificationCategory({ actionUrl: '/invoice/id' }), 'finance');
  assert.equal(notificationCategory({ actionUrl: '/client-list/id' }), 'crm');
  assert.equal(notificationCategory({ actionUrl: '/projects/id' }), 'crm');
  assert.equal(notificationCategory({ type: 'SYSTEM' }), 'system');
  assert.equal(notificationCategory({}), 'general');
});
test('Quick filters count and display the same distinct entity groups', () => {
  const project = { category: 'crm', actionUrl: '/projects/id' };
  const client = { category: 'crm', actionUrl: '/client-list/id' };
  assert.equal(matchesNotificationCategory(project, 'projects'), true);
  assert.equal(matchesNotificationCategory(client, 'projects'), false);
  assert.equal(matchesNotificationCategory(client, 'clients'), true);
  assert.equal(matchesNotificationCategory(project, 'clients'), false);
  assert.equal(matchesNotificationCategory({actionUrl:'/calendar?event=1'}, 'meetings'), true);
  assert.equal(matchesNotificationCategory({actionUrl:'/demo/projects/id'}, 'projects'), true);
});
