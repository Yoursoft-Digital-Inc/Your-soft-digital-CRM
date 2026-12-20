import { readFileSync } from 'fs';
import path from 'path';

it('file viewers may list folders (File Manager no longer fails for them)', () => {
  const routes = readFileSync(path.join(__dirname, '../../src/modules/folders/folders.routes.ts'), 'utf8');
  expect(routes).toMatch(/router\.get\('\/', requireAnyPermission\(\[PERMISSIONS\.FOLDERS_VIEW, PERMISSIONS\.FILES_VIEW\]\)/);
  expect(routes).toMatch(/router\.post\('\/', requirePermission\(PERMISSIONS\.FOLDERS_CREATE\)/);
});
