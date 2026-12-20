// File Manager: every folder page is loaded, and a folders 403 does not hide the files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

function loadGetAllFolders(api) {
  const source = src('features/files/services/files-service.ts');
  const ast = ts.createSourceFile('f.ts', source, ts.ScriptTarget.Latest, true);
  const parts = [];
  ts.forEachChild(ast, (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'getAllFolders') parts.push(node.getText(ast));
  });
  const js = ts.transpileModule(`${parts.join('\n')}\nexport { getAllFolders };`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'api', 'extract', js)(module, module.exports, api, (res) => res.data.data);
  return module.exports.getAllFolders;
}

test('getAllFolders follows hasNextPage until every folder is loaded', async () => {
  const total = 230;
  const calls = [];
  const api = { get: async (url, { params }) => {
    calls.push(params);
    const start = (params.page - 1) * params.limit;
    const data = Array.from({ length: Math.max(0, Math.min(params.limit, total - start)) }, (_, i) => ({ id: `f${start + i}` }));
    return { data: { data, meta: { hasNextPage: start + params.limit < total } } };
  } };
  const folders = await loadGetAllFolders(api)({ parentId: 'p1' });
  assert.equal(folders.length, 230);
  assert.deepEqual(calls.map((c) => c.page), [1, 2, 3]);
  assert.ok(calls.every((c) => c.limit === 100 && c.parentId === 'p1'));
});

test('FileManager keeps files when the folder list is refused', () => {
  const page = src('pages/FileManager.tsx');
  assert.match(page, /await Promise\.allSettled\(\[\s*getFiles\(/);
  assert.match(page, /apiFolders = foldersRes\.status === "fulfilled" \? foldersRes\.value : \[\];/);
});
