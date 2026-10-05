import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/pages/Users.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('Users.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'toUiStatus');
const code = ts.transpileModule(declaration.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
const toUiStatus = new Function(`${code}; return toUiStatus;`)();

test('active users without a login are not displayed as pending invitations', () => {
  assert.equal(toUiStatus({ status: 'ACTIVE', membershipStatus: 'invited', lastLoginAt: null }), 'active');
});

test('actual account status is preserved independently of legacy invitation guesses', () => {
  for (const [status, expected] of [['ACTIVE', 'active'], ['INACTIVE', 'inactive'], ['SUSPENDED', 'suspended'], ['PENDING_VERIFICATION', 'pending']]) {
    assert.equal(toUiStatus({ status, membershipStatus: 'invited', lastLoginAt: null }), expected);
  }
});

test('invitation panel is honest when the backend has no invitation-history contract', () => {
  const panel = source.slice(source.indexOf('<h3>Recent Invites</h3>'), source.indexOf('<section className="user-management-reference-help">'));
  assert.match(panel, /Invitation history is not available\./);
  assert.doesNotMatch(panel, /Demo Admin|pendingInvites|View All Invites|>Pending</);
  assert.doesNotMatch(source, /Pending Invites/);
  assert.match(source, /Pending Accounts/);
});
