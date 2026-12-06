import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const originals = Object.fromEntries(['window', 'requestAnimationFrame', 'cancelAnimationFrame'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let state;
let mounted;
const ui = new Map();
const component = (name) => {
  if (!ui.has(name)) {
    const tags = { Button: 'button', Input: 'input', Textarea: 'textarea', AlertDialogAction: 'button', AlertDialogCancel: 'button' };
    const Stub = ({ children, ...props }) => {
      if (['Dialog', 'AlertDialog', 'Drawer'].includes(name) && !props.open) return null;
      return React.createElement(tags[name] || `mock-${name}`, props, children);
    };
    Stub.displayName = name;
    ui.set(name, Stub);
  }
  return ui.get(name);
};
const proxy = (get) => new Proxy({}, { get: (_, key) => key === '__esModule' ? true : get(key) });
const fragment = ({ children }) => children;

function mockedRequire(name) {
  if (name === 'framer-motion') return { motion: proxy((tag) => tag), AnimatePresence: fragment };
  if (name === 'react-router-dom') return { useLocation: () => ({ pathname: state.path }) };
  if (name === '@/hooks/use-toast') return { toast: (value) => state.toasts.push(value) };
  if (name === '@/hooks/useIsMobile') return { useIsMobile: () => ({ isMobile: state.isMobile }) };
  if (name === '@/hooks/usePermissionAccess') return { useCanPerformAction: (module, action) => state.permissions.includes(`${module}.${action}`) };
  if (name === '@/components/useWorkspaceProfile') return { useWorkspaceProfile: () => ({ name: 'QA User', role: 'Employee', initials: 'QU' }) };
  if (name === '@/components/NotificationBell') return { NotificationBell: () => null };
  if (name === '@/features/guidance/CoachMark') return { CoachMark: () => null };
  if (name === '@/features/guidance/events') return { demoActionCompleted: (value) => state.signals.push(value) };
  if (name === '@/features/demo/DemoContext' || name === '@/features/demo/demo-safety') return demoSafety;
  if (name === '@/features/clients/components/responsive-helpers') return { MobileCreateFab: component('MobileCreateFab') };
  if (name === '@/features/tasks') return proxy((key) => (...args) => {
    state.calls.push({ key, args });
    if (!(key in state.api)) throw new Error(`Unmocked task operation: ${key}`);
    return state.api[key](...args);
  });
  if (name.startsWith('@/components/ui/')) return proxy(component);
  if (name === '@/lib/utils') return { cn: (...values) => values.filter(Boolean).join(' ') };
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}

async function compile(entry, exports = []) {
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
    external: ['react', 'react/jsx-runtime', 'react-router-dom', 'framer-motion', 'axios', '@/*'],
    loader: { '.css': 'empty' },
    plugins: [{ name: 'test-only-exports', setup(builder) {
      // The Planora kit and form shell only import each other and @/lib/utils, so bundle them for real.
      builder.onResolve({ filter: /^@\/components\/(planora|forms)\// }, async ({ path: spec, resolveDir }) => {
        const result = await builder.resolve(spec.replace(/^@\//, './src/'), { resolveDir: frontend, kind: 'import-statement' });
        return { path: result.path };
      });
      builder.onLoad({ filter: /\/pages\/Kanban\.tsx$/ }, async ({ path }) => ({
        contents: await readFile(path, 'utf8') + `\nexport { ${exports.join(', ')} };`, loader: 'tsx',
      }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockedRequire, module, module.exports);
  return module.exports;
}
const demoSafety = await compile('src/features/demo/demo-safety.ts');
const kanban = await compile('src/pages/Kanban.tsx', ['TaskCard', 'TaskDialog', 'KanbanColumnComponent']);
const task = (id) => ({ id, taskTitle: `Roof task ${id}`, status: 'TODO', priority: 'MEDIUM', tags: [] });
beforeEach(() => {
  state = {
    path: '/kanban', isMobile: false, permissions: ['tasks.create', 'tasks.update', 'tasks.delete'],
    calls: [], toasts: [], signals: [],
    frames: new Map(), frameSequence: 0, containers: {},
    api: { getKanbanTasks: async () => [{ status: 'TODO', tasks: [task('a'), task('b')] }] },
  };
  globalThis.window = new EventTarget();
  globalThis.requestAnimationFrame = (callback) => { const id = ++state.frameSequence; state.frames.set(id, callback); return id; };
  globalThis.cancelAnimationFrame = (id) => state.frames.delete(id);
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});
const mount = async () => act(async () => {
  mounted = TestRenderer.create(React.createElement(kanban.default), { createNodeMock: ({ props }) => {
    const id = props['data-testid'];
    if (!id?.startsWith('kanban-dropzone-')) return null;
    return state.containers[id] ??= { scrollTop: 100, scrollHeight: 1200, clientHeight: 300, getBoundingClientRect: () => ({ top: 100, height: 300 }) };
  } });
});
const rerender = async () => act(async () => mounted.update(React.createElement(kanban.default)));
const text = (node) => typeof node === 'string' || typeof node === 'number' ? String(node) : (node.children || []).map(text).join('');
const cards = () => mounted.root.findAllByType(kanban.TaskCard);
const card = (id = 'a') => cards().find((node) => node.props.task.id === id);
const dialog = () => mounted.root.findByType(component('AlertDialog'));
const action = () => mounted.root.findByType(component('AlertDialogAction'));
const requestDelete = async (id = 'a') => act(async () => card(id).findAllByType(component('DropdownMenuItem')).find((node) => text(node).trim() === 'Delete Task').props.onClick());
const confirm = async () => {
  let prevented = false;
  await act(async () => action().props.onClick({ preventDefault() { prevented = true; } }));
  assert.equal(prevented, true, 'Radix action must not auto-close before the request succeeds');
};
const mutations = () => state.calls.filter((call) => call.key !== 'getKanbanTasks');

test('workspace create event opens the task form only with task creation permission', async () => {
  await mount();
  await act(async () => window.dispatchEvent(new Event('zodo:kanban-create')));
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.isOpen, true);
});

test('workspace create event cannot bypass task creation permission', async () => {
  state.permissions = ['tasks.view'];
  await mount();
  await act(async () => window.dispatchEvent(new Event('zodo:kanban-create')));
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.isOpen, false);
  assert.equal(mutations().length, 0);
});

test('load failure shows retry instead of an empty successful board', async () => {
  state.api.getKanbanTasks = async () => { throw new Error('QA API unavailable'); };
  await mount();
  assert.equal(mounted.root.findByProps({ role: 'alert' }).findByType('h1').children.join(''), 'Kanban Board');
  assert.equal(cards().length, 0);
  state.api.getKanbanTasks = async () => [{ status: 'TODO', tasks: [task('a')] }];
  await act(async () => mounted.root.findByType('button').props.onClick());
  assert.equal(cards().length, 1);
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test('delete menu opens a named confirmation; cancellation never deletes or removes the card', async () => {
  await mount();
  await requestDelete();
  assert.equal(dialog().props.open, true);
  assert.match(text(mounted.root.findByType(component('AlertDialogDescription'))), /Roof task a/);
  assert.equal(cards().length, 2);
  assert.equal(mutations().length, 0);
  await act(async () => dialog().props.onOpenChange(false));
  assert.equal(dialog().props.open, false);
  assert.equal(cards().length, 2);
  assert.equal(mutations().length, 0);
});

test('busy deletion deduplicates clicks, blocks dismissal, retains errors/card, and supports successful retry', async () => {
  const pending = deferred();
  state.api.deleteTask = () => pending.promise;
  await mount();
  await requestDelete();
  const click = action().props.onClick;
  let prevented = 0;
  await act(async () => {
    click({ preventDefault() { prevented++; } });
    click({ preventDefault() { prevented++; } });
  });
  assert.equal(prevented, 2);
  assert.equal(mutations().length, 1);
  assert.equal(action().props.disabled, true);
  assert.match(text(action()), /Deleting/);
  assert.equal(mounted.root.findByType(component('AlertDialogCancel')).props.disabled, true);
  assert.equal(mounted.root.findByType(component('AlertDialogContent')).props['aria-busy'], true);
  await act(async () => dialog().props.onOpenChange(false));
  assert.equal(dialog().props.open, true);
  assert.equal(cards().length, 2);
  const failure = Object.assign(new Error('Request failed'), { isAxiosError: true, response: { data: { message: 'Task deletion is forbidden.' } } });
  await act(async () => pending.reject(failure));
  assert.equal(dialog().props.open, true);
  assert.equal(cards().length, 2);
  assert.equal(action().props.disabled, false);
  assert.equal(text(mounted.root.findByProps({ role: 'alert' })), 'Task deletion is forbidden.');
  assert.equal(state.toasts.some((value) => value.title === 'Task deleted'), false);
  state.api.deleteTask = async () => undefined;
  await confirm();
  assert.equal(dialog().props.open, false);
  assert.deepEqual(cards().map((node) => node.props.task.id), ['b']);
  assert.deepEqual(mutations().map((call) => call.args), [['a'], ['a']]);
  assert.equal(state.toasts.at(-1).title, 'Task deleted');
});

for (const [error, expected] of [[new Error('Network unavailable'), 'Network unavailable'], [null, 'The task was not deleted. Please try again.']]) {
  test(`delete failure retains the card and displays ${expected}`, async () => {
    state.api.deleteTask = async () => { throw error; };
    await mount();
    await requestDelete();
    await confirm();
    assert.equal(dialog().props.open, true);
    assert.equal(cards().length, 2);
    assert.equal(text(mounted.root.findByProps({ role: 'alert' })), expected);
    await act(async () => dialog().props.onOpenChange(false));
    await requestDelete('b');
    assert.equal(mounted.root.findAllByProps({ role: 'alert' }).length, 0);
  });
}

test('demo deletion uses the real demo guard without deleting local cards or calling any API', async () => {
  state.path = '/demo/kanban';
  state.permissions = [];
  await mount();
  const originalIds = cards().map((node) => node.props.task.id);
  await requestDelete(originalIds[0]);
  assert.deepEqual(cards().map((node) => node.props.task.id), originalIds);
  assert.equal(dialog().props.open, false);
  assert.equal(state.calls.length, 0);
  assert.equal(state.toasts.at(-1).description, demoSafety.BLOCKED_MESSAGE);
  assert.equal(state.toasts.at(-1).title, 'Task deletion disabled');
  await act(async () => card(originalIds[0]).props.onMove('done'));
  assert.equal(card(originalIds[0]).props.task.status, 'done');
  assert.equal(state.calls.length, 0);
});

for (const isMobile of [false, true]) {
  test(`read-only ${isMobile ? 'mobile' : 'desktop'} board hides mutation controls and guards callbacks`, async () => {
    state.permissions = ['tasks.view'];
    state.isMobile = isMobile;
    await mount();
    assert.equal(cards().length, 2);
    assert.equal(mounted.root.findAllByType(component('DropdownMenuItem')).length, 0);
    assert.equal(mounted.root.findAllByType(component('MobileCreateFab')).length, 0);
    assert.equal(mounted.root.findAllByType('button').some((node) => /Add Task|Add a task/.test(text(node))), false);
    assert.equal(mounted.root.findAll((node) => node.props.draggable === true).length, 0);
    const column = mounted.root.findAllByType(kanban.KanbanColumnComponent)[0];
    await act(async () => {
      column.props.onAddTask();
      card().props.onEdit();
      card().props.onDelete();
      card().props.onMove('done');
      column.props.onDrop('a', 'done');
      mounted.root.findByType(kanban.TaskDialog).props.onSubmit({ title: 'No permission' });
    });
    assert.equal(mounted.root.findByType(kanban.TaskDialog).props.isOpen, false);
    assert.equal(dialog().props.open, false);
    assert.equal(card().props.task.status, 'todo');
    assert.equal(mutations().length, 0);
    let prevented = false;
    await act(async () => card().findByProps({ draggable: false }).props.onDragStart({ preventDefault() { prevented = true; } }));
    assert.equal(prevented, true);
  });
}

test('delete-only permission exposes deletion without edit, move, drag, or create', async () => {
  state.permissions = ['tasks.delete'];
  await mount();
  assert.deepEqual(card().findAllByType(component('DropdownMenuItem')).map((node) => text(node).trim()), ['Delete Task']);
  assert.equal(card().findByProps({ draggable: false }).props.draggable, false);
  await requestDelete();
  assert.equal(dialog().props.open, true);
  assert.equal(mutations().length, 0);
});

test('permission revocation while confirmation is open prevents deletion', async () => {
  await mount();
  await requestDelete();
  state.permissions = ['tasks.view'];
  await rerender();
  assert.equal(action().props.disabled, true);
  await confirm();
  assert.equal(mutations().length, 0);
  assert.equal(cards().length, 2);
  assert.equal(dialog().props.open, true);
  assert.match(text(mounted.root.findByProps({ role: 'alert' })), /no longer have permission/);
});

test('authorized create/edit controls still open their existing dialogs', async () => {
  await mount();
  const column = mounted.root.findAllByType(kanban.KanbanColumnComponent)[0];
  await act(async () => column.props.onAddTask());
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.isOpen, true);
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.task, null);
  await act(async () => mounted.root.findByType(kanban.TaskDialog).props.onClose());
  await act(async () => card().props.onEdit());
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.task.id, 'a');
  assert.equal(mutations().length, 0);
});

const dragType = 'application/x-zodo-kanban-task';
function transfer(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    effectAllowed: 'uninitialized', dropEffect: 'none',
    get types() { return [...values.keys()]; },
    setData: (type, value) => values.set(type, value),
    getData: (type) => values.get(type) || '',
  };
}
const dragEvent = (dataTransfer, overrides = {}) => ({
  dataTransfer, clientY: 250, defaultPrevented: false, stopped: false,
  preventDefault() { this.defaultPrevented = true; },
  stopPropagation() { this.stopped = true; },
  currentTarget: { contains: () => false }, relatedTarget: null, ...overrides,
});
const columnNode = (id) => mounted.root.findByProps({ 'data-testid': `demo-kanban-column-${id}` });
const dragCard = (id = 'a') => mounted.root.findByProps({ 'data-testid': `demo-kanban-card-${id}` });
const startDrag = async (id = 'a') => {
  const data = transfer();
  await act(async () => dragCard(id).props.onDragStart(dragEvent(data)));
  return data;
};
const drop = async (data, target) => {
  const event = dragEvent(data);
  await act(async () => columnNode(target).props.onDragOver(event));
  await act(async () => columnNode(target).props.onDrop(event));
  return event;
};

const stages = { todo: 'TODO', 'in-progress': 'IN_PROGRESS', review: 'REVIEW', done: 'DONE' };
for (const [source, sourceStatus] of Object.entries(stages)) {
  for (const [target, targetStatus] of Object.entries(stages)) {
    if (source === target) continue;
    test(`native drag ${source} -> ${target} persists only status and retains task fields`, async () => {
      state.api.getKanbanTasks = async () => [{ status: sourceStatus, tasks: [{ ...task('a'), description: 'Keep details', tags: ['roof'], dueDate: '2026-10-12T00:00:00.000Z' }, task('b')] }];
      state.api.updateTaskStatus = async (id, status) => ({ id, status });
      await mount();
      const data = await startDrag();
      assert.equal(data.effectAllowed, 'move');
      assert.equal(data.getData(dragType), 'a');
      assert.equal(data.getData('sourceColumn'), source);
      const event = await drop(data, target);
      assert.equal(event.defaultPrevented, true);
      assert.equal(event.stopped, true);
      assert.equal(data.dropEffect, 'move');
      assert.deepEqual(mutations(), [{ key: 'updateTaskStatus', args: ['a', targetStatus] }]);
      assert.equal(card().props.task.status, target);
      assert.equal(card('b').props.task.status, source);
      assert.equal(card().props.task.description, 'Keep details');
      assert.deepEqual(card().props.task.tags, ['roof']);
      assert.equal(card().props.task.dueDate, '2026-10-12T00:00:00.000Z');
      assert.equal(cards().length, 2);
      assert.equal(cards().filter((node) => node.props.task.id === 'a').length, 1);
    });
  }
}

test('failed native move retains the original column/order and blocks overlapping edit/delete/moves until retry', async () => {
  const pending = deferred();
  state.api.updateTaskStatus = () => pending.promise;
  await mount();
  const data = await startDrag();
  await drop(data, 'in-progress');
  assert.equal(card().props.task.status, 'todo');
  assert.equal(dragCard().props['aria-busy'], true);
  assert.equal(dragCard().props.draggable, false);
  assert.equal(card().findByProps({ 'aria-label': 'Actions for Roof task a' }).props.disabled, true);
  await act(async () => {
    card().props.onMove('done');
    card().props.onEdit();
    card().props.onDelete();
  });
  assert.equal(mutations().length, 1);
  assert.equal(dialog().props.open, false);
  assert.equal(mounted.root.findByType(kanban.TaskDialog).props.isOpen, false);
  await act(async () => pending.reject(new Error('Move denied by server')));
  assert.deepEqual(cards().map((node) => [node.props.task.id, node.props.task.status]), [['a', 'todo'], ['b', 'todo']]);
  assert.equal(dragCard().props['aria-busy'], false);
  assert.equal(dragCard().props.draggable, true);
  assert.equal(state.toasts.at(-1).title, 'Card was not moved');
  assert.equal(state.toasts.at(-1).description, 'Move denied by server');
  state.api.updateTaskStatus = async (id, status) => ({ id, status });
  await drop(await startDrag(), 'review');
  assert.equal(card().props.task.status, 'review');
  assert.equal(mutations().length, 2);
});

test('same-column, foreign, and unknown-card drops never mutate a task', async () => {
  await mount();
  await drop(await startDrag(), 'todo');
  const foreign = await drop(transfer({ 'text/plain': 'a' }), 'done');
  assert.equal(foreign.defaultPrevented, false);
  await drop(transfer({ [dragType]: 'missing', sourceColumn: 'todo' }), 'done');
  assert.equal(mutations().length, 0);
  assert.equal(card().props.task.status, 'todo');
});

test('permission revoked after dragstart prevents the native drop and clears drag acceptance', async () => {
  await mount();
  const data = await startDrag();
  state.permissions = ['tasks.view'];
  await rerender();
  const event = await drop(data, 'done');
  assert.equal(event.defaultPrevented, false);
  assert.equal(mutations().length, 0);
  assert.equal(card().props.task.status, 'todo');
  assert.equal(dragCard().props.draggable, false);
});

test('dragging across child elements keeps the target active; dragend and unmount stop auto-scroll', async () => {
  await mount();
  const data = await startDrag();
  const target = columnNode('review');
  await act(async () => target.props.onDragOver(dragEvent(data, { clientY: 395 })));
  assert.equal(state.frames.size, 1);
  assert.match(text(columnNode('review')), /Drop here/);
  await act(async () => columnNode('review').props.onDragLeave(dragEvent(data, { currentTarget: { contains: () => true }, relatedTarget: {} })));
  assert.equal(state.frames.size, 1);
  assert.match(text(columnNode('review')), /Drop here/);
  const [id, scroll] = [...state.frames][0];
  state.frames.delete(id);
  await act(async () => scroll());
  assert.equal(state.containers['kanban-dropzone-review'].scrollTop, 108);
  await act(async () => window.dispatchEvent(new Event('dragend')));
  assert.equal(state.frames.size, 0);
  assert.doesNotMatch(text(columnNode('review')), /Drop here/);
  await act(async () => columnNode('review').props.onDragOver(dragEvent(data, { clientY: 105 })));
  assert.equal(state.frames.size, 1);
  await act(async () => columnNode('review').props.onDragLeave(dragEvent(data)));
  assert.equal(state.frames.size, 0);
  await act(async () => columnNode('review').props.onDragOver(dragEvent(data, { clientY: 105 })));
  await act(async () => mounted.unmount());
  mounted = undefined;
  assert.equal(state.frames.size, 0);
  assert.equal(mutations().length, 0);
});

test('mobile move menu is always visible, touch-sized, and follows the same status-only save path', async () => {
  state.isMobile = true;
  state.api.updateTaskStatus = async (id, status) => ({ id, status });
  await mount();
  const trigger = card().findByProps({ 'aria-label': 'Actions for Roof task a' });
  assert.equal(trigger.type, 'button');
  assert.match(trigger.props.className, /h-11 w-11/);
  assert.doesNotMatch(trigger.props.className, /opacity-0/);
  const move = card().findAllByType(component('DropdownMenuItem')).find((node) => text(node).trim() === 'Move to Done');
  await act(async () => move.props.onClick());
  assert.deepEqual(mutations(), [{ key: 'updateTaskStatus', args: ['a', 'DONE'] }]);
  assert.equal(card().props.task.status, 'done');
});

test('demo native drag remains local and emits completion only for a real stage change', async () => {
  state.path = '/demo/kanban';
  state.permissions = [];
  await mount();
  await drop(await startDrag('demo-k-1'), 'in-progress');
  assert.equal(card('demo-k-1').props.task.status, 'in-progress');
  assert.equal(cards().length, 8);
  await drop(await startDrag('demo-k-1'), 'in-progress');
  assert.deepEqual(state.signals, ['kanban.moved']);
  assert.equal(state.calls.length, 0);
});

const formDialog = () => mounted.root.findByType(kanban.TaskDialog);
const changeField = async (node, value) => act(async () => node.props.onChange({ target: { value } }));
const submitForm = async () => act(async () => mounted.root.findByType('form').props.onSubmit({ preventDefault() {} }));
for (const mode of ['create', 'edit']) {
  test(`failed ${mode} retains form values; successful retry uses backend title and closes once`, async () => {
    const apiKey = mode === 'create' ? 'createTask' : 'updateTask';
    state.api[apiKey] = async () => { throw new Error('Write unavailable'); };
    await mount();
    if (mode === 'create') await act(async () => mounted.root.findAllByType(kanban.KanbanColumnComponent)[0].props.onAddTask());
    else await act(async () => card().props.onEdit());
    await changeField(mounted.root.findByProps({ placeholder: 'Enter task title...' }), '  New roof title  ');
    await changeField(mounted.root.findByProps({ placeholder: 'Add a description...' }), 'Keep these details');
    await submitForm();
    assert.equal(formDialog().props.isOpen, true);
    assert.equal(mounted.root.findByProps({ placeholder: 'Enter task title...' }).props.value, '  New roof title  ');
    assert.equal(mounted.root.findByProps({ placeholder: 'Add a description...' }).props.value, 'Keep these details');
    assert.match(text(mounted.root.findByProps({ role: 'alert' })), /not saved/);
    assert.equal(cards().length, 2);
    assert.equal(card().props.task.title, 'Roof task a');
    const firstPayload = mutations()[0].args.at(-1);
    assert.equal(firstPayload.title, 'New roof title');
    assert.equal('taskTitle' in firstPayload, false);
    state.api[apiKey] = async (...args) => ({ id: mode === 'create' ? 'created' : 'a', ...args.at(-1) });
    await submitForm();
    assert.equal(formDialog().props.isOpen, false);
    assert.equal(card(mode === 'create' ? 'created' : 'a').props.task.title, 'New roof title');
    assert.equal(cards().length, mode === 'create' ? 3 : 2);
  });
}

test('create submit is single-flight and cannot dismiss while pending', async () => {
  const pending = deferred();
  state.api.createTask = () => pending.promise;
  await mount();
  await act(async () => mounted.root.findAllByType(kanban.KanbanColumnComponent)[0].props.onAddTask());
  await changeField(mounted.root.findByProps({ placeholder: 'Enter task title...' }), 'Pending title');
  const onSubmit = mounted.root.findByType('form').props.onSubmit;
  let saving;
  await act(async () => {
    saving = onSubmit({ preventDefault() {} });
    void onSubmit({ preventDefault() {} });
  });
  assert.equal(mutations().length, 1);
  assert.equal(mounted.root.findByType('form').props['aria-busy'], true);
  assert.equal(mounted.root.findByType('fieldset').props.disabled, true);
  assert.equal(formDialog().findAllByType('button').find((node) => text(node).trim() === 'Cancel').props.disabled, true);
  await act(async () => mounted.root.findByType(component('Dialog')).props.onOpenChange(false));
  assert.equal(formDialog().props.isOpen, true);
  await act(async () => { pending.resolve({ id: 'created', title: 'Pending title', status: 'TODO' }); await saving; });
  assert.equal(formDialog().props.isOpen, false);
  assert.equal(cards().length, 3);
});

test('edit date input accepts ISO dates and explicitly clears the backend due date', async () => {
  state.api.getKanbanTasks = async () => [{ status: 'TODO', tasks: [{ ...task('a'), dueDate: '2026-10-12T00:00:00.000Z' }] }];
  state.api.updateTask = async (id, payload) => ({ id, ...payload });
  await mount();
  await act(async () => card().props.onEdit());
  const date = mounted.root.findAllByType('input').find((node) => node.props.type === 'date');
  assert.equal(date.props.value, '2026-10-12');
  await changeField(date, '');
  await submitForm();
  assert.equal(mutations()[0].args[1].dueDate, null);
  assert.equal(card().props.task.dueDate, '');
});

test('production assignee is read-only while demo keeps its local editable assignment', async () => {
  await mount();
  await act(async () => card().props.onEdit());
  assert.equal(mounted.root.findByProps({ placeholder: 'Unassigned' }).props.readOnly, true);
  await act(async () => formDialog().props.onClose());
  state.path = '/demo/kanban';
  await rerender();
  await act(async () => card('demo-k-1').props.onEdit());
  const assignee = mounted.root.findByProps({ placeholder: 'Enter name...' });
  assert.equal(assignee.props.readOnly, false);
  await changeField(assignee, 'Demo roofer');
  await submitForm();
  assert.equal(card('demo-k-1').props.task.assignee, 'Demo roofer');
  assert.equal(mutations().length, 0);
});
