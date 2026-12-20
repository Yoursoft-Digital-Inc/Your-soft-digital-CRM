// Final-A #112 + Appearance 404: settings routes need their own API permission; Appearance has a route.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('company, general, billing and security need settings.view; team and notifications their own', () => {
  const app = src('App.tsx');
  for (const section of ['general', 'company', 'billing', 'security']) {
    assert.match(app, new RegExp(`path="/settings/${section}" element=\\{<AccessGuard anyOf=\\{SETTINGS_VIEW_PERMISSIONS\\}>`));
  }
  assert.match(app, /const SETTINGS_VIEW_PERMISSIONS = \["settings\.view"\];/);
  assert.match(app, /path="\/settings\/team" element=\{<AccessGuard anyOf=\{TEAM_SETTINGS_PERMISSIONS\}>/);
  assert.match(app, /path="\/settings\/notifications" element=\{<AccessGuard anyOf=\{NOTIFICATION_SETTINGS_PERMISSIONS\}>/);
  assert.match(app, /path="\/settings\/appearance" element=/);
});

test('SettingsPage only requests the sections the role may read', () => {
  const page = src('pages/settings/SettingsPage.tsx');
  assert.match(page, /allowed\(canViewSettings, \(\) => withTimeout\(getCompanyProfile\(\)/);
  assert.match(page, /allowed\(canViewSettings, \(\) => withTimeout\(getGeneralSettings\(\)/);
  assert.match(page, /allowed\(canViewAuditLog, \(\) => withTimeout\(getAuditLogs/);
  assert.match(page, /allowed\(canViewTeam, \(\) => withTimeout\(getTeamMembers\(\)/);
  assert.doesNotMatch(page, /^\s*withTimeout\(getSecuritySettings\(\), "Security settings"\),$/m);
});
