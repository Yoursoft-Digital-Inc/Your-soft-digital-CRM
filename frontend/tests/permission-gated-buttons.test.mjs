// Final QA: page buttons a role cannot use are hidden (the API would answer 403).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('leads Import needs leads.import and Export needs leads.export', () => {
  const page = src('pages/Leads/AllLeads.tsx');
  assert.match(page, /useCanPerformAction\("leads", "import"\)/);
  assert.match(page, /useCanPerformAction\("leads", "export"\)/);
  assert.match(page, /\{canImportLeads \? \(\s*<button[\s\S]{0,200}importFileInputRef/);
  assert.match(page, /if \(!canImportLeads\)/);
  assert.match(page, /\{canExportLeads \? \(\s*<button[\s\S]{0,200}exportLeadRecords\(filteredLeads/);
});

test('client list hides Import and row Edit without permission', () => {
  const page = src('pages/ClientList.tsx');
  assert.match(page, /\{canCreateClients \? \(\s*<button[\s\S]{0,200}importInputRef/);
  assert.match(page, /\{canUpdate \? \(\s*<button[\s\S]{0,200}aria-label=\{`Edit \$\{client\.clientName\}`\}/);
});

test('client detail hides Edit and Create Job without permission', () => {
  const page = src('pages/ClientDetail.tsx');
  assert.match(page, /useCanPerformAction\("clients", "update"\)/);
  assert.match(page, /\{canCreateJob \? \(/);
  assert.doesNotMatch(page, /actionLabel="Edit" action=\{\(\) => navigate/);
});

test('contacts gate Add, Import, Edit and Delete', () => {
  const page = src('pages/ClientContactList.tsx');
  for (const action of ['create', 'update', 'delete']) assert.match(page, new RegExp(`useCanPerformAction\\("contacts", "${action}"\\)`));
  assert.match(page, /a\.canEdit !== false \? \[\{ label: "Edit contact"/);
  assert.match(page, /a\.canDelete !== false \? \["divider", \{ label: "Delete"/);
  assert.match(page, /\{!isMobile && canCreateContacts \? \(/);
});

test('groups gate create, edit, members and delete', () => {
  const page = src('pages/ClientGroups.tsx');
  for (const action of ['create', 'update', 'delete']) assert.match(page, new RegExp(`useCanPerformAction\\("groups", "${action}"\\)`));
  assert.match(page, /p\.canUpdate !== false \? \[\{ label: "Edit Group"/);
  assert.match(page, /\{canCreateGroups \? \(\s*<button[\s\S]{0,160}Import/);
});

test('employees, users and roles hide edit/delete/status actions without permission', () => {
  const employees = src('pages/employees/AllEmployees.tsx');
  assert.match(employees, /onEdit=\{canUpdateEmployee \? handleEditEmployee : undefined\}/);
  assert.match(employees, /onDelete=\{canDeleteEmployee \? handleDeleteEmployee : undefined\}/);
  const users = src('pages/Users.tsx');
  assert.match(users, /canEdit=\{canUpdateUsers\}/);
  assert.match(users, /canManageStatus=\{canManageUserStatus\}/);
  assert.match(users, /\{canCreateUsers \? \(\s*<button[\s\S]{0,120}Invite Users/);
  assert.match(users, /canCreate=\{canCreateRoles\}/);
});

test('settings hides save, logo upload and invite without permission', () => {
  const page = src('pages/settings/SettingsPage.tsx');
  assert.match(page, /if \(!allowed\) return null;/);
  assert.match(page, /<SaveButton allowed=\{canUpdateSettings\} onClick=\{handleSaveCompany\}/);
  assert.match(page, /<SaveButton allowed=\{canManageTemplates\} onClick=\{handleSaveTemplate\}/);
  assert.match(page, /\{canUpdateSettings \? \(\s*<button[\s\S]{0,500}Upload logo/);
  assert.match(page, /\{canInviteMembers \? \(/);
});

test('team leave list and approvals follow employees.view / employees.update, not the role name', () => {
  const page = src('pages/employees/LeaveRequests.tsx');
  assert.doesNotMatch(page, /isStoredEmployeeAdmin/);
  assert.match(page, /const canViewTeamLeave = useHasPermission\('employees\.view'\);/);
  assert.match(page, /const isAdminUser = demoMode \|\| canViewTeamLeave;/);
  assert.match(page, /onApprove=\{canReviewLeave && !demoMode \? handleApprove : undefined\}/);
});
