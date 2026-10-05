import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
let requests;
let respond;
const api = {
  get: async (url, { params } = {}) => {
    requests.push({ url, params: { ...params } });
    return { data: await respond(url, params) };
  },
};

async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
    external: ['@/lib/axios', '@contracts/enums'],
  });
  const module = { exports: {} };
  const mockRequire = (name) => {
    if (name === '@/lib/axios') return api;
    if (name === '@contracts/enums') return { ProjectStatusValues: [] };
    return require(name);
  };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockRequire, module, module.exports);
  return module.exports;
}

const clients = await compile('src/features/clients/services/clients-service.ts');
const invoices = await compile('src/features/invoices/services/invoice-service.ts');
const quotes = await compile('src/features/quotes/services/quotes-service.ts');
const projects = await compile('src/features/projects/services/projects-service.ts');
const leads = await compile('src/features/leads/services/leads-service.ts');
const { collectApiPages } = await compile('src/services/api/pagination.ts');

beforeEach(() => {
  requests = [];
  respond = () => { throw new Error('Unmocked API request'); };
});

const fixtures = (count) => Array.from({ length: count }, (_, index) => ({ id: `record-${index}`, name: `Record ${index}` }));
function paginatedResponse(records, params) {
  const { page = 1, limit = 20 } = params;
  return {
    data: records.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total: records.length, totalPages: Math.ceil(records.length / limit), hasNextPage: page * limit < records.length },
  };
}

for (const [name, fetch, endpoint, limit] of [
  ['clients', clients.getClients, '/clients', 100],
  ['invoices', invoices.getAllInvoices, '/invoices', 100],
  ['quotes', quotes.getAllQuotes, '/quotes', 200],
  ['projects', projects.getAllProjects, '/projects', 200],
  ['default leads', leads.getLeads, '/leads', 200],
]) {
  test(`${name} collection fetch loads beyond two server pages in order`, async () => {
    const records = fixtures(limit * 2 + 5);
    respond = (url, params) => {
      assert.equal(url, endpoint);
      assert.equal(params.limit, limit);
      return paginatedResponse(records, params);
    };
    assert.deepEqual(await fetch(), records);
    assert.deepEqual(requests.map((request) => request.params.page), [1, 2, 3]);
  });
}

for (const [name, fetch] of [
  ['invoices', invoices.getAllInvoices], ['quotes', quotes.getAllQuotes], ['projects', projects.getAllProjects],
  ['leads', leads.getAllLeads],
]) {
  test(`${name} preserves filters and sorting on every page without mutating the query`, async () => {
    const query = Object.freeze({ clientId: 'client-a', search: 'roof', sortBy: 'createdAt', sortOrder: 'asc' });
    respond = (_url, params) => {
      for (const [key, value] of Object.entries(query)) assert.equal(params[key], value);
      return { data: [{ id: `page-${params.page}` }], meta: { page: params.page, totalPages: 2 } };
    };
    assert.equal((await fetch(query)).length, 2);
    assert.equal(requests.length, 2);
    assert.equal('page' in query, false);
  });
}

test('explicit paginated methods remain bounded and retain quote metadata', async () => {
  const records = fixtures(5);
  respond = (_url, params) => paginatedResponse(records, params);
  const query = { page: 2, limit: 1 };
  assert.deepEqual(await invoices.getInvoices(query), [records[1]]);
  assert.deepEqual(await projects.getProjects({ limit: 1 }), [records[0]]);
  const result = await quotes.getQuotes(query);
  assert.deepEqual(result.data, [records[1]]);
  assert.equal(result.meta.page, 2);
  assert.equal(result.meta.total, 5);
  assert.deepEqual(await leads.getLeads({ limit: 1, convertedToClientId: 'client-a' }), [records[0]]);
  assert.equal(requests.length, 4);
});

test('legacy arrays and envelopes without metadata are complete after one request', async () => {
  const records = fixtures(100);
  for (const response of [records, { data: records }]) {
    requests = [];
    respond = () => response;
    assert.deepEqual(await clients.getClients(), records);
    assert.equal(requests.length, 1);
  }
});

test('empty datasets do not fetch an extra page', async () => {
  respond = (_url, params) => paginatedResponse([], params);
  assert.deepEqual(await invoices.getAllInvoices(), []);
  assert.equal(requests.length, 1);
});

test('overlapping IDs are deduplicated without losing later records', async () => {
  const result = await collectApiPages(async (page) => ({
    data: page === 1 ? [{ id: 'a' }, { id: 'b' }] : [{ id: 'b' }, { id: 'c' }],
    meta: { page, hasNextPage: page === 1 },
  }));
  assert.deepEqual(result, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
});

test('a later API failure rejects the collection instead of returning partial results', async () => {
  respond = (_url, params) => {
    if (params.page === 2) throw new Error('Mock page failure');
    return { data: [{ id: 'a' }], meta: { page: 1, hasNextPage: true } };
  };
  await assert.rejects(clients.getClients(), /Mock page failure/);
  assert.equal(requests.length, 2);
});

test('non-advancing and repeated pages fail instead of looping or silently truncating', async () => {
  await assert.rejects(collectApiPages(async () => ({ data: [{ id: 'a' }], meta: { page: 1, hasNextPage: true } })), /did not advance/);
  await assert.rejects(collectApiPages(async (page) => ({ data: [{ id: 'a' }], meta: { page, hasNextPage: true } })), /repeated a page/);
  await assert.rejects(collectApiPages(async () => ({ data: [], meta: { hasNextPage: true } })), /expected page was empty/);
});
