import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const readSource = (path) => read(`../src/${path}`);

function evaluate(source, stubs = {}, globals = {}) {
  const module = { exports: {} };
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  }).outputText;
  const mockRequire = (name) => {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    assert.ok(!name.startsWith('@/') && !name.startsWith('@contracts/'), `Unexpected app dependency: ${name}`);
    return require(name);
  };
  new Function('require', 'module', 'exports', ...Object.keys(globals), compiled)(
    mockRequire, module, module.exports, ...Object.values(globals),
  );
  return module.exports;
}

// Load actual pure helpers and handlers without initializing auth, routing, or providers.
function loadFunctions(path, names, globals = {}) {
  const ast = ts.createSourceFile(path, readSource(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = [];
  const visit = (node) => {
    if ((ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
      || (ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => (
        ts.isIdentifier(declaration.name) && names.includes(declaration.name.text)
      )))) declarations.push(node);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.equal(declarations.length, names.length);
  return evaluate(`${declarations.map((node) => node.getText(ast)).join('\n')}\nexport { ${names.join(', ')} };`, {}, globals);
}

const apiTypes = evaluate(readSource('types/api.ts'));
const enums = evaluate(read('../../packages/contracts/enums.ts'));
const pagination = evaluate(readSource('services/api/pagination.ts'), { '@/types/api': apiTypes });

function leadService(respond) {
  const calls = [];
  const api = Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, async (url, body) => {
    calls.push({ method, url, body });
    return { data: respond(method, url, body) };
  }]));
  return {
    calls,
    ...evaluate(readSource('features/leads/services/leads-service.ts'), {
      '@/lib/axios': api, '@/types/api': apiTypes, '@/services/api/pagination': pagination,
      '@contracts/enums': enums,
    }),
  };
}

const leadId = '00000000-0000-4000-8000-000000000001';
const clientId = '00000000-0000-4000-8000-000000000002';
const contactId = '00000000-0000-4000-8000-000000000003';
const lead = {
  id: leadId, firstName: 'Roof', lastName: 'Owner', fullName: 'Roof Owner',
  status: 'CONTACTED', temperature: 'HOT', potentialValue: 0, leadScore: 7,
  location: 'Austin', tags: [{ id: 'tag-1', name: 'Inspection', color: '#123456' }],
  leadSource: { id: 'source-1', name: 'Referral' },
  assignedTo: { id: 'employee-1', userId: 'user-1', user: { firstName: 'Team', lastName: 'Member', email: 'team@example.test' } },
  createdAt: '2026-10-01T12:00:00.000Z', updatedAt: '2026-10-05T12:00:00.000Z',
  followUpDateTime: '2026-10-06T12:00:00.000Z',
};

test('LeadEntity mirrors backend DTO fields, optionality, and JSON date types', () => {
  const backend = ts.createSourceFile('leads.dto.ts', read('../../backend/src/modules/leads/leads.dto.ts'), ts.ScriptTarget.Latest, true);
  const frontend = ts.createSourceFile('leads-service.ts', readSource('features/leads/services/leads-service.ts'), ts.ScriptTarget.Latest, true);
  const dto = backend.statements.find((node) => ts.isInterfaceDeclaration(node) && node.name.text === 'LeadResponseDto');
  const entity = frontend.statements.find((node) => ts.isTypeAliasDeclaration(node) && node.name.text === 'LeadEntity');
  assert.ok(dto && entity && ts.isTypeLiteralNode(entity.type));
  const shape = (members, ast) => members.map((member) => {
    assert.ok(ts.isPropertySignature(member), 'Lead response must not have an unknown index signature');
    return [member.name.getText(ast), Boolean(member.questionToken), member.type.getText(ast)
      .replace(/\bDate\b/g, 'string').replace(/\s|;/g, '')
      .replace('EstimationMethod', "'PHYSICAL_INSPECTION'|'AI_ESTIMATION'|'BOTH'")];
  }).sort(([left], [right]) => left.localeCompare(right));
  assert.deepEqual(shape(entity.type.members, frontend), shape(dto.members, backend));
});

test('lead read and update preserve flat DTO tags and relation IDs in bare and enveloped responses', async () => {
  for (const response of [lead, { success: true, data: lead }]) {
    const service = leadService(() => response);
    assert.deepEqual(await service.getLeadById(leadId), lead);
    assert.deepEqual(await service.updateLead(leadId, { notes: 'Updated' }), lead);
    assert.deepEqual(service.calls[1], { method: 'put', url: `/leads/${leadId}`, body: { notes: 'Updated' } });
  }
});

test('status mutations accept contract values and reject invalid values before sending', async () => {
  const service = leadService(() => ({ data: lead }));
  for (const status of enums.LeadStatusValues) {
    await service.updateLeadStatus(leadId, status, { closureReason: 'Reviewed' });
    assert.deepEqual(service.calls.at(-1).body, { status, closureReason: 'Reviewed' });
  }
  const count = service.calls.length;
  for (const status of ['qualified', 'INVALID', '', null, {}, '__proto__']) {
    await assert.rejects(service.updateLeadStatus(leadId, status));
  }
  assert.equal(service.calls.length, count);
});

test('conversion returns validated client/contact IDs from either response envelope', async () => {
  for (const response of [{ clientId }, { data: { clientId, contactId } }]) {
    const service = leadService(() => response);
    const result = await service.convertLead(leadId, { clientType: 'INDIVIDUAL', createContact: true });
    assert.equal(result.clientId, clientId);
    assert.equal(result.contactId, response.data?.contactId);
  }
  for (const response of [{}, { clientId: 42 }, { clientId: 'undefined' }, { data: { clientId, contactId: {} } }]) {
    const service = leadService(() => response);
    await assert.rejects(service.convertLead(leadId, { clientType: 'INDIVIDUAL' }));
  }
});

test('lead list and pipeline mappers retain source, assignment, tags, score, and follow-up fields', () => {
  const { mapApiLead } = loadFunctions('pages/Leads/AllLeads.tsx', ['mapApiLead']);
  const { mapApiLeadToPipeline, mapApiLeadToDialogLead } = loadFunctions('pages/Leads/Pipeline.tsx', ['mapApiLeadToPipeline', 'mapApiLeadToDialogLead']);
  for (const result of [mapApiLead(lead), mapApiLeadToDialogLead(lead)]) {
    assert.equal(result.leadSourceId, 'source-1');
    assert.equal(result.assignedToId, 'employee-1');
    assert.deepEqual(result.tags, ['Inspection']);
    assert.equal(result.displayScore, 70);
    assert.equal(result.potentialValue, 0);
    assert.equal(result.nextFollowUp, lead.followUpDateTime);
  }
  const pipelineLead = mapApiLeadToPipeline(lead);
  assert.equal(pipelineLead.score, 70);
  assert.equal(pipelineLead.temperature, 'hot');
  assert.equal(pipelineLead.location, 'Austin');
  assert.equal(pipelineLead.value, 0);
});

test('sparse lead records do not crash list or pipeline detail mapping', () => {
  const { mapApiLead } = loadFunctions('pages/Leads/AllLeads.tsx', ['mapApiLead']);
  const { mapApiLeadToDialogLead } = loadFunctions('pages/Leads/Pipeline.tsx', ['mapApiLeadToDialogLead']);
  for (const tags of [undefined, null, []]) {
    for (const map of [mapApiLead, mapApiLeadToDialogLead]) {
      assert.deepEqual(map({ ...lead, tags }).tags, []);
    }
  }
});

test('demo lead creation preserves zero amounts and leaves unentered fields empty', async () => {
  let saved = [];
  const signals = [];
  const { handleAddLead } = loadFunctions('pages/Leads/AllLeads.tsx', ['handleAddLead'], {
    canCreateLeads: true, demoMode: true,
    normalizeWhitespace: (value) => String(value || '').trim(),
    normalizeEmailAddress: (value) => value.trim().toLowerCase(),
    LeadStatus: { NEW: 'NEW' }, LeadTemperature: { WARM: 'WARM' },
    setLeads: (update) => { saved = update(saved); },
    demoActionCompleted: (signal) => signals.push(signal), toast: () => {},
  });
  assert.equal(await handleAddLead({ firstName: 'Demo', lastName: 'Test', potentialValue: 0, leadSourceName: 'Website', leadScore: 7 }), true);
  assert.equal(saved[0].potentialValue, 0);
  assert.equal(saved[0].displayScore, 70);
  // Source names are kept as entered (UI-094); icons/labels normalise on display.
  assert.equal(saved[0].leadSourceName, 'Website');
  for (const key of ['jobTitle', 'location', 'assignedTo', 'assignedToName', 'serviceType']) assert.equal(saved[0][key], '');
  assert.deepEqual(saved[0].tags, []);
  assert.deepEqual(signals, ['lead.created']);
});

test('demo lead responses preserve production DTO relation shapes without network access', () => {
  const { demoReadData, demoEnvelope } = loadFunctions('services/api/http-client.ts', ['demoReadData', 'demoEnvelope'], {
    nowIso: () => '2026-08-31T14:00:00.000Z',
    demoDate: () => '2026-08-31T14:00:00.000Z',
  });
  const { mapApiLead } = loadFunctions('pages/Leads/AllLeads.tsx', ['mapApiLead']);
  const records = demoReadData('/leads').data;
  assert.equal(records.length, 4);
  for (const record of records) {
    assert.ok(Array.isArray(record.tags));
    assert.equal(record.fullName, `${record.firstName} ${record.lastName}`);
    assert.ok(record.leadSource.name);
    assert.ok(record.leadScore <= 10);
    assert.ok(mapApiLead(record).firstName);
    assert.equal(demoReadData(`/leads/${record.id}`).data.id, record.id);
  }
  assert.equal(demoEnvelope([]).success, true);
});

test('pipeline stage mapping accepts only explicit stages', () => {
  const { stageIdToStatus } = loadFunctions('pages/Leads/Pipeline.tsx', ['stageIdToStatus']);
  assert.equal(stageIdToStatus.get('new'), 'NEW');
  assert.equal(stageIdToStatus.get('qualified'), 'QUALIFIED');
  for (const key of ['toString', '__proto__', 'invalid']) assert.equal(stageIdToStatus.get(key), undefined);
  for (const value of stageIdToStatus.values()) assert.ok(enums.LeadStatusSchema.safeParse(value).success);
});

test('tag parsing rejects malformed IDs/names instead of persisting coerced values', () => {
  const { parseTagOption } = loadFunctions('pages/Leads/AllLeads.tsx', ['parseTagOption']);
  assert.deepEqual(parseTagOption({ id: 'tag-1', name: 'Roofing' }), { id: 'tag-1', name: 'Roofing', color: null });
  for (const value of [null, {}, { id: undefined, name: 'Roofing' }, { id: 42, name: 'Roofing' }, { id: 'tag-1', name: {} }, { id: '', name: 'Roofing' }]) {
    assert.throws(() => parseTagOption(value), /invalid lead tag/);
  }
});

test('tag resolution reuses existing names, creates missing tags, and returns string IDs', async () => {
  const { parseTagOption } = loadFunctions('pages/Leads/AllLeads.tsx', ['parseTagOption']);
  const created = [];
  let options;
  const { resolveTagIdsByNames } = loadFunctions('pages/Leads/AllLeads.tsx', ['resolveTagIdsByNames'], {
    useCallback: (fn) => fn,
    ensureTagOptionsLoaded: async () => [{ id: 'existing', name: 'Roofing' }],
    normalizeLookupKey: (value) => value.trim().toLowerCase(),
    parseTagOption, extractApiData: apiTypes.extractApiData, pickTagColor: () => '#123456',
    setAvailableTags: (value) => { options = value; },
    api: { post: async (url, body) => { created.push({ url, body }); return { data: { data: { id: 'new-tag', ...body } } }; } },
  });
  assert.deepEqual(await resolveTagIdsByNames([' roofing ', 'Inspection', 'Inspection', '']), ['existing', 'new-tag']);
  assert.equal(created.length, 1);
  assert.equal(created[0].url, '/tags');
  assert.equal(options.length, 2);
});

test('service payload uses basePrice and rejects blank, nonfinite, negative, or partial numeric input', () => {
  const { buildServicePayload } = loadFunctions('pages/Services.tsx', ['buildServicePayload']);
  assert.deepEqual(buildServicePayload({ name: ' Roof inspection ', basePrice: '125.50', durationMinutes: '45' }), {
    name: 'Roof inspection', basePrice: 125.5, durationMinutes: 45,
  });
  assert.equal(buildServicePayload({ name: 'Free inspection', basePrice: '0', durationMinutes: '0' }).basePrice, 0);
  for (const basePrice of ['', ' ', '-1', 'Infinity', '10 dollars', 'NaN']) {
    assert.throws(() => buildServicePayload({ name: 'Inspection', basePrice, durationMinutes: '30' }), /price/);
  }
  for (const durationMinutes of ['', '-1', '30.5', 'Infinity', '30min']) {
    assert.throws(() => buildServicePayload({ name: 'Inspection', basePrice: '125', durationMinutes }), /duration/);
  }
  for (const name of ['', ' ', 'a'.repeat(256)]) {
    assert.throws(() => buildServicePayload({ name, basePrice: '125', durationMinutes: '30' }), /name/);
  }
});

test('Services displays and saves the actual API rate field', async () => {
  const saved = [];
  const api = {
    getServices: async () => [{ id: 'service-1', name: 'Roof inspection', basePrice: 125.5, durationMinutes: 45 }],
    createService: async (payload) => { saved.push(payload); },
    deleteService: async () => {},
  };
  const { default: Services } = evaluate(readSource('pages/Services.tsx'), { '@/features/services': api }, { alert: () => {} });
  let renderer;
  const button = (text) => renderer.root.findAllByType('button').find((node) => node.children.some((child) => typeof child === 'string' && child.includes(text)));
  try {
    await act(async () => { renderer = create(React.createElement(Services)); });
    assert.match(JSON.stringify(renderer.toJSON()), /\$125\.50/);
    act(() => button('Add Service').props.onClick());
    act(() => renderer.root.findAllByType('input')[0].props.onChange({ target: { value: 'New inspection' } }));
    act(() => renderer.root.findAllByType('input')[1].props.onChange({ target: { value: '75.25' } }));
    await act(async () => button('Save Service').props.onClick());
    assert.deepEqual(saved, [{ name: 'New inspection', basePrice: 75.25, durationMinutes: 30 }]);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});

test('demo finance renders client labels and payment fallback without touching providers', () => {
  const data = evaluate(readSource('features/demo/demo-data.ts'));
  const blocked = [];
  const { Finance } = loadFunctions('features/demo/DemoWorkspace.tsx', ['Finance'], {
    ...data, useDemo: () => ({ guardAction: (value) => blocked.push(value) }),
    DataTable: ({ children }) => React.createElement('div', null, children),
    Button: ({ children, ...props }) => React.createElement('button', props, children),
    DollarSign: () => null, Eye: () => null, money: (value) => `$${value}`,
  });
  for (const type of ['estimates', 'invoices', 'payments']) {
    let renderer;
    try {
      act(() => { renderer = create(React.createElement(Finance, { type })); });
      const text = JSON.stringify(renderer.toJSON());
      assert.match(text, type === 'payments' ? /Sample customer/ : /Sarah Johnson/);
      if (type === 'payments') act(() => renderer.root.findAllByType('button')[0].props.onClick());
    } finally {
      if (renderer) act(() => renderer.unmount());
    }
  }
  assert.deepEqual(blocked, ['Payment blocked']);
});

test('pricing comparison rows have stable string labels and boolean feature flags', () => {
  const { comparisonRows } = loadFunctions('pages/PricingPage.tsx', ['comparisonRows']);
  assert.equal(new Set(comparisonRows.map(([label]) => label)).size, comparisonRows.length);
  for (const [label, ...features] of comparisonRows) {
    assert.equal(typeof label, 'string');
    assert.equal(features.length, 3);
    assert.ok(features.every((value) => typeof value === 'boolean'));
  }
});

function documentDownloadButton(downloadFile, toasts) {
  return loadFunctions('pages/Leads/LeadDetailPage.tsx', ['LeadDocumentDownloadButton'], {
    useState: React.useState, useToast: () => ({ toast: (value) => toasts.push(value) }), downloadFile,
    Button: ({ children, variant, size, ...props }) => React.createElement('button', props, children),
    Loader2: (props) => React.createElement('svg', props),
    Download: (props) => React.createElement('svg', props),
  }).LeadDocumentDownloadButton;
}

test('lead PDF download uses the authenticated helper with an accessible label and busy state', async () => {
  const calls = [];
  const toasts = [];
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const Button = documentDownloadButton(async (...args) => { calls.push(args); await pending; }, toasts);
  let renderer;
  let download;
  try {
    act(() => { renderer = create(React.createElement(Button, { file: { id: 'inspection-pdf', name: 'stored.pdf', originalName: 'Roof inspection report.pdf' } })); });
    const control = () => renderer.root.findByType('button');
    assert.equal(control().props.type, 'button');
    assert.equal(control().props['aria-label'], 'Download Roof inspection report.pdf');
    assert.equal(control().props.title, 'Download Roof inspection report.pdf');
    assert.equal(renderer.root.findAllByType('a').length, 0);
    assert.equal(control().props.href, undefined);
    act(() => { download = control().props.onClick(); });
    assert.deepEqual(calls, [['inspection-pdf', 'Roof inspection report.pdf']]);
    assert.equal(control().props.disabled, true);
    assert.equal(control().props['aria-busy'], true);
    await act(async () => control().props.onClick());
    assert.equal(calls.length, 1);
    await act(async () => { finish(); await download; });
    assert.equal(control().props.disabled, false);
    assert.equal(control().props['aria-busy'], false);
    assert.deepEqual(toasts, []);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});

test('failed lead downloads show an error and allow retry with a fallback filename', async () => {
  const toasts = [];
  let attempts = 0;
  const Button = documentDownloadButton(async (id, name) => {
    assert.equal(id, 'file-1');
    assert.equal(name, 'inspection.pdf');
    if (++attempts === 1) throw new Error('Mock download failure');
  }, toasts);
  let renderer;
  try {
    act(() => { renderer = create(React.createElement(Button, { file: { id: 'file-1', name: 'inspection.pdf', originalName: '' } })); });
    const control = () => renderer.root.findByType('button');
    await act(async () => control().props.onClick());
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].variant, 'destructive');
    assert.match(toasts[0].description, /inspection\.pdf/);
    assert.equal(control().props.disabled, false);
    assert.equal(control().props['aria-busy'], false);
    await act(async () => control().props.onClick());
    assert.equal(attempts, 2);
    assert.equal(toasts.length, 1);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});

test('shared file download fetches through the API client and saves a blob URL', async () => {
  const calls = [];
  const anchors = [];
  const revoked = [];
  const removed = [];
  let downloadedBlob;
  const { downloadFile } = evaluate(readSource('features/files/services/files-service.ts'), {
    '@/lib/axios': { get: async (url, options) => {
      calls.push({ url, options });
      return { data: new Blob(['%PDF-1.7 mock']) };
    } },
  }, {
    window: { URL: {
      createObjectURL: (blob) => { downloadedBlob = blob; return 'blob:authenticated-pdf'; },
      revokeObjectURL: (url) => revoked.push(url),
    } },
    document: {
      createElement: (tag) => { assert.equal(tag, 'a'); return { click() { this.clicked = true; } }; },
      body: { appendChild: (node) => anchors.push(node), removeChild: (node) => removed.push(node) },
    },
  });
  await downloadFile('inspection-pdf', 'Inspection report.pdf');
  assert.deepEqual(calls, [{ url: '/files/inspection-pdf/download', options: { responseType: 'blob' } }]);
  assert.equal(await downloadedBlob.text(), '%PDF-1.7 mock');
  assert.equal(anchors[0].href, 'blob:authenticated-pdf');
  assert.equal(anchors[0].download, 'Inspection report.pdf');
  assert.equal(anchors[0].clicked, true);
  assert.deepEqual(revoked, ['blob:authenticated-pdf']);
  assert.deepEqual(removed, anchors);

  const source = readSource('pages/Leads/LeadDetailPage.tsx');
  assert.doesNotMatch(source, /getDownloadUrl/);
  assert.match(source, /import \{ getFiles, downloadFile, type FileResponse \} from "@\/features\/files\/services\/files-service"/);
});

test('insurance claim controls have stable, unique visible labels and retain save behavior', async () => {
  const passthrough = ({ children }) => React.createElement('div', null, children);
  const { InsuranceClaimFormDialog } = loadFunctions('pages/Leads/LeadDetailPage.tsx', ['InsuranceClaimFormDialog'], {
    useState: React.useState, useId: React.useId,
    Dialog: passthrough, DialogContent: passthrough, DialogHeader: passthrough,
    DialogTitle: passthrough, DialogDescription: passthrough, DialogFooter: passthrough,
    Label: 'label', Input: 'input', Textarea: 'textarea',
    Switch: ({ checked, onCheckedChange, ...props }) => React.createElement('button', {
      ...props, role: 'switch', 'aria-checked': checked, onClick: () => onCheckedChange(!checked),
    }),
    AddressAutocompleteInput: ({ onValueChange, onSelectAddress, ...props }) => React.createElement('input', {
      ...props, onChange: (event) => onValueChange(event.target.value),
    }),
    Button: ({ children, variant, ...props }) => React.createElement('button', props, children),
    Loader2: () => null,
  });
  const saved = [];
  let renderer;
  try {
    act(() => { renderer = create(React.createElement(React.Fragment, null,
      React.createElement(InsuranceClaimFormDialog, { open: true, onClose: () => {}, onSave: (value) => saved.push(value) }),
      React.createElement(InsuranceClaimFormDialog, { open: true, onClose: () => {}, onSave: () => {}, claim: { id: 'claim-2', claimNumber: 'Existing' } }),
    )); });
    const controls = () => renderer.root.findAll((node) => (
      ['input', 'textarea', 'select'].includes(node.type) || (node.type === 'button' && node.props.role === 'switch')
    ));
    const labels = () => renderer.root.findAllByType('label');
    assert.equal(controls().length, 26);
    assert.equal(labels().length, 26);
    const ids = controls().map((control) => control.props.id);
    assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0));
    assert.equal(new Set(ids).size, ids.length);
    for (const control of controls()) {
      const associatedLabels = labels().filter((label) => label.props.htmlFor === control.props.id);
      assert.equal(associatedLabels.length, 1);
      assert.ok(associatedLabels[0].children.join('').trim());
    }
    const byLabel = (text) => {
      const label = labels().find((node) => node.children.join('') === text);
      return controls().find((control) => control.props.id === label.props.htmlFor);
    };
    act(() => byLabel('Claim Number').props.onChange({ target: { value: 'QA-claim' } }));
    act(() => byLabel('Insurance Estimate (ACV) $').props.onChange({ target: { value: '0' } }));
    act(() => byLabel('Claim Status').props.onChange({ target: { value: 'Open' } }));
    act(() => byLabel('Mortgage Company Address').props.onChange({ target: { value: '123 Main St' } }));
    act(() => byLabel('Supplement Needed').props.onClick());
    act(() => byLabel('Claim Notes').props.onChange({ target: { value: 'QA note' } }));
    assert.deepEqual(controls().map((control) => control.props.id), ids);
    const saveButton = renderer.root.findAllByType('button').find((node) => node.children.join('') === 'Create Claim');
    await act(async () => saveButton.props.onClick());
    assert.deepEqual(saved, [{
      claimNumber: 'QA-claim', insuranceEstimateACV: 0, claimStatus: 'Open',
      mortgageCompanyAddress: '123 Main St', supplementNeeded: true, claimNotes: 'QA note',
    }]);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});
