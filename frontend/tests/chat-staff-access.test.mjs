import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postcss from 'postcss';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
// Frozen pre-fix initialization path: keep the reproduction independent of Git history.
const baseSource = `
  import { useEffect, useState } from 'react';
  import { getMyEmployeeProfile, getEmployees } from '@/features/users/services/users-service';
  import { toast } from 'sonner';
  export default function LegacyInitialization() {
    const [currentUser, setCurrentUser] = useState(null);
    useEffect(() => {
      Promise.all([getMyEmployeeProfile(), getEmployees({ limit: 200 })])
        .then(([profile]) => setCurrentUser(profile))
        .catch(() => toast.error('Failed to load your employee chat directory.'));
    }, []);
    return <div>{currentUser ? 'Chat ready' : 'Loading chat'}</div>;
  }
`;
const mocks = {
  '@/components/chat': `
    export const ChatWindow = props => { globalThis.chatTest.windowProps = props; return null; };
    export const ChatSidebar = () => null;
    export const UserInfoPanel = () => null;
    export const NewChatDialog = () => null;
  `,
  'framer-motion': 'export const AnimatePresence = ({children}) => children;',
  'react-router-dom': `
    export const useLocation = () => ({ pathname: '/chats' });
    export const useSearchParams = () => [globalThis.chatTest.params, globalThis.chatTest.setParams];
  `,
  'sonner': `export const toast = { error: (message, options) => { globalThis.chatTest.errors.push(message); globalThis.chatTest.errorToasts.push({ message, options }); }, success() {}, info() {} };`,
  '@/features/demo/demo-safety': 'export const isDemoPath = () => false; export const showDemoBlockedToast = () => {};',
  '@/hooks/useIsMobile': 'export default () => ({ isMobile: globalThis.chatTest.isMobile });',
  '@/features/users/services/users-service': `
    export const getMyEmployeeProfile = () => globalThis.chatTest.profile();
    export const getEmployees = () => globalThis.chatTest.directory('employees.view');
  `,
  '@/features/chat': `
    export const getChatDirectory = () => globalThis.chatTest.directory('chat.view');
    export const getConversations = () => Promise.resolve([globalThis.chatTest.conversation]);
    export const getConversationById = () => Promise.resolve(globalThis.chatTest.conversation);
    export const getMessages = () => { globalThis.chatTest.messageFetches++; return Promise.resolve(globalThis.chatTest.messages); };
    export const sendMessage = (id, payload) => globalThis.chatTest.send(id, payload);
    export const createConversation = () => Promise.resolve(globalThis.chatTest.conversation);
    export const deleteConversation = () => Promise.resolve();
    export const deleteMessage = () => Promise.resolve();
    export const updateConversationSettings = () => Promise.resolve(globalThis.chatTest.conversation);
    export const updateMessage = () => Promise.resolve();
  `,
};

async function compile(source) {
  const result = await build({
    absWorkingDir: frontend,
    ...(source ? { stdin: { contents: source, resolveDir: frontend, sourcefile: 'baseline-chat.tsx', loader: 'tsx' } } : { entryPoints: ['src/pages/Chat.tsx'] }),
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20', tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' },
    external: ['react', 'react/jsx-runtime', 'axios'],
    plugins: [{ name: 'mock-chat-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js' }));
    } }],
  });
  return () => {
    const module = { exports: {} };
    new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
    return module.exports.default;
  };
}

const baseline = await compile(baseSource);
const current = await compile();
let renderer;
const originals = Object.fromEntries(['window', 'chatTest'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));

beforeEach(() => {
  const memory = new Map();
  globalThis.window = new EventTarget();
  window.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  const me = { id: 'staff-employee', isActive: true, user: { id: 'staff-user', firstName: 'Staff', lastName: 'Tester', email: 'staff@example.test' } };
  globalThis.chatTest = {
    permissions: new Set(['chat.view', 'chat.create']), directoryCalls: [], sends: [], errors: [], errorToasts: [], messages: [], messageFetches: 0, isMobile: false,
    params: new URLSearchParams('conversationId=room-1'), setParams() {}, profile: () => Promise.resolve(me),
    conversation: { id: 'room-1', isGroup: false, participants: [{ employeeId: 'staff-employee', name: 'Staff Tester', email: 'staff@example.test', status: 'online' }, { employeeId: 'recipient', name: 'Recipient', email: 'recipient@example.test', status: 'online' }], unreadCount: 0, createdAt: '2026-09-19T10:00:00Z', updatedAt: '2026-09-19T10:00:00Z' },
    directory(permission) {
      this.directoryCalls.push(permission);
      return this.permissions.has(permission) && !this.failChatDirectory ? Promise.resolve([]) : Promise.reject(new Error(`Required: ${permission}`));
    },
    async send(id, payload) {
      if (!this.permissions.has('chat.create')) throw new Error('Required: chat.create');
      this.sends.push({ id, payload });
      const message = { id: 'saved', roomId: id, senderId: me.id, content: payload.content, status: 'sent', attachments: [], createdAt: '2026-09-19T10:01:00Z' };
      this.messages.push(message);
      return message;
    },
  };
});

afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = undefined;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

test('TK-0114 legacy initialization reproduces directory denial despite explicit chat.create permission', async () => {
  assert.equal(chatTest.permissions.has('chat.create'), true);
  assert.equal(chatTest.permissions.has('employees.view'), false);
  await act(async () => { renderer = TestRenderer.create(React.createElement(baseline())); });
  assert.deepEqual(chatTest.directoryCalls, ['employees.view']);
  assert.equal(chatTest.windowProps, undefined);
  assert.match(JSON.stringify(renderer.toJSON()), /Loading chat/);
  assert.ok(chatTest.errors.includes('Failed to load your employee chat directory.'));
});

test('TK-0114 fixed page loads and sends with chat.create but without employees.view', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(current())); });
  assert.equal(chatTest.windowProps.currentUser.id, 'staff-employee');
  assert.deepEqual(chatTest.directoryCalls, ['chat.view']);
  const initialFetches = chatTest.messageFetches;
  let sent;
  await act(async () => { sent = await chatTest.windowProps.onSendMessage('Mock-only message'); });
  assert.equal(sent, true);
  assert.equal(chatTest.sends.length, 1);
  assert.equal(chatTest.windowProps.messages[0].status, 'sent');
  assert.equal(chatTest.messageFetches, initialFetches, 'updating conversations does not restart the message fetch effect');
});

test('TK-0114 directory outage does not prevent sending in an existing chat', async () => {
  chatTest.failChatDirectory = true;
  await act(async () => { renderer = TestRenderer.create(React.createElement(current())); });
  assert.equal(chatTest.windowProps.currentUser.id, 'staff-employee');
  await act(async () => { await chatTest.windowProps.onSendMessage('Mock only'); });
  assert.equal(chatTest.sends.length, 1);
});

test('TK-0114 missing chat.create remains a denied send, not an implicit grant', async () => {
  chatTest.permissions.delete('chat.create');
  await act(async () => { renderer = TestRenderer.create(React.createElement(current())); });
  let sent;
  await act(async () => { sent = await chatTest.windowProps.onSendMessage('Must not send'); });
  assert.equal(sent, false);
  assert.equal(chatTest.sends.length, 0);
  assert.ok(chatTest.errors.some((message) => message.includes('chat.create')));
});

test('TK-0113 entering mobile closes desktop info panel but explicit opening remains available', async () => {
  const Chat = current();
  await act(async () => { renderer = TestRenderer.create(React.createElement(Chat)); });
  assert.equal(chatTest.windowProps.showInfoPanel, true);

  chatTest.isMobile = true;
  await act(async () => { renderer.update(React.createElement(Chat)); });
  assert.equal(chatTest.windowProps.showInfoPanel, false);

  await act(async () => { chatTest.windowProps.onToggleInfoPanel(); });
  assert.equal(chatTest.windowProps.showInfoPanel, true);
  await act(async () => { renderer.update(React.createElement(Chat)); });
  assert.equal(chatTest.windowProps.showInfoPanel, true, 'ordinary mobile rerenders preserve explicit opening');

  chatTest.isMobile = false;
  await act(async () => { renderer.update(React.createElement(Chat)); });
  chatTest.isMobile = true;
  await act(async () => { renderer.update(React.createElement(Chat)); });
  assert.equal(chatTest.windowProps.showInfoPanel, false);
});

test('TK-0113 initial mobile render starts with the info panel closed', async () => {
  chatTest.isMobile = true;
  await act(async () => { renderer = TestRenderer.create(React.createElement(current())); });
  assert.equal(chatTest.windowProps.showInfoPanel, false);
});

test('TK-0113 floating AI launcher is hidden only on chat within the existing mobile breakpoint', () => {
  const css = postcss.parse(readFileSync(new URL('../src/styles/crm-reference-system.css', import.meta.url), 'utf8'));
  const rules = [];
  css.walkRules('body:has(.chat-reference-page) [data-testid="global-ai-fab"]', rule => rules.push(rule));
  assert.equal(rules.length, 1);
  assert.equal(rules[0].parent.type, 'atrule');
  assert.equal(rules[0].parent.name, 'media');
  assert.equal(rules[0].parent.params, '(max-width: 767px)');
  const display = rules[0].nodes.find(node => node.type === 'decl' && node.prop === 'display');
  assert.equal(display?.value, 'none');
});

for (const isMobile of [false, true]) {
  test(`TK-0114 ${isMobile ? 'mobile' : 'desktop'} send errors stay top-right and retry does not require dismissing feedback`, async () => {
    chatTest.isMobile = isMobile;
    const send = chatTest.send.bind(chatTest);
    chatTest.send = async () => { throw new Error('Temporary test failure'); };
    await act(async () => { renderer = TestRenderer.create(React.createElement(current())); });
    for (let attempt = 0; attempt < 2; attempt++) {
      let sent;
      await act(async () => { sent = await chatTest.windowProps.onSendMessage('Retry draft'); });
      assert.equal(sent, false);
      assert.deepEqual(chatTest.errorToasts.at(-1), {
        message: 'Temporary test failure',
        options: { position: 'top-right', className: 'chat-reference-toast', id: 'chat-send-error' },
      });
    }
    chatTest.send = send;
    let sent;
    await act(async () => { sent = await chatTest.windowProps.onSendMessage('Retry draft'); });
    assert.equal(sent, true);
    assert.equal(chatTest.sends.length, 1);
  });
}
