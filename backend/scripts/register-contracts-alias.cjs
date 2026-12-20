/**
 * Lets `npm run dev` (ts-node-dev) resolve the `@contracts/*` path alias from
 * tsconfig.json, which plain Node/ts-node do not understand. The production
 * build rewrites the alias with tsc-alias instead.
 *
 * Also makes `zod` imported from packages/contracts resolve to the backend's
 * copy, mirroring the `zod` path mapping in tsconfig.json.
 */
const Module = require('module');
const path = require('path');

const backendDir = path.resolve(__dirname, '..');
const contractsDir = path.resolve(backendDir, '../packages/contracts');
const originalResolve = Module._resolveFilename;

Module._resolveFilename = function resolveWithContractsAlias(request, parent, ...rest) {
  if (request.startsWith('@contracts/')) {
    return originalResolve.call(this, path.join(contractsDir, request.slice('@contracts/'.length)), parent, ...rest);
  }
  if ((request === 'zod' || request.startsWith('zod/')) && parent?.filename?.startsWith(contractsDir + path.sep)) {
    return require.resolve(request, { paths: [backendDir] });
  }
  return originalResolve.call(this, request, parent, ...rest);
};
