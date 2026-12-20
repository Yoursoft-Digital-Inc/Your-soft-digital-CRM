// A user without the permission gets 403, not 404: the permission check runs
// before the record-access check on every /:id project and task route. The
// access check still answers 404 for records outside the user's scope.

const tag = (name: string) => Object.assign(function middleware() { /* noop */ }, { tagName: name });
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: tag('auth'), loadEmployee: tag('employee') }));
jest.mock('../../src/common/middleware/data-access.middleware', () => ({ loadDataAccess: tag('dataAccess') }));
jest.mock('../../src/common/middleware/permission.middleware', () => ({
  requirePermission: () => tag('permission'),
  requireAnyPermission: () => tag('permission'),
}));
jest.mock('../../src/common/middleware/entity-access.middleware', () => ({
  requireAccessibleProject: () => tag('access'),
  requireAccessibleTask: () => tag('access'),
}));
jest.mock('../../src/common/middleware/validate.middleware', () => ({ validate: () => tag('validate') }));
jest.mock('../../src/modules/projects/projects.controller', () => ({ projectsController: new Proxy({}, { get: () => () => undefined }) }));
jest.mock('../../src/modules/tasks/tasks.controller', () => ({ tasksController: new Proxy({}, { get: () => () => undefined }) }));

function idRoutes(router: any) {
  const routes = router.stack.filter((layer: any) => layer.route && String(layer.route.path).startsWith('/:id'));
  const unscoped = router.stack.filter((layer: any) => !layer.route && layer.handle?.tagName === 'access');
  return { routes, unscoped };
}

describe.each([
  ['projects', '../../src/modules/projects/projects.routes'],
  ['tasks', '../../src/modules/tasks/tasks.routes'],
])('%s /:id routes', (_name, path) => {
  const router = require(path).default;
  const { routes, unscoped } = idRoutes(router);

  it('has no blanket access check ahead of the permission check', () => {
    expect(unscoped).toHaveLength(0);
    expect(routes.length).toBeGreaterThan(0);
  });

  it('checks the permission, then record access, on every /:id route', () => {
    for (const layer of routes) {
      const names = layer.route.stack.map((s: any) => s.handle.tagName).filter(Boolean);
      const permission = names.indexOf('permission');
      const access = names.indexOf('access');
      expect({ path: layer.route.path, permission: permission >= 0, accessAfter: access > permission }).toEqual({
        path: layer.route.path, permission: true, accessAfter: true,
      });
    }
  });
});

describe('record access still hides out-of-scope records', () => {
  it('answers 404 when the project is not accessible', async () => {
    const actual = jest.requireActual('../../src/common/middleware/entity-access.middleware');
    const db = require('../../src/config/database').prisma;
    jest.spyOn(db.project, 'findFirst').mockResolvedValue(null as any);
    const next = jest.fn();
    await actual.requireAccessibleProject()(
      { params: { id: '11111111-1111-4111-8111-111111111111' }, context: { tenantId: 'other-tenant' }, dataAccess: { hasFullAccess: false, allowedProjectIds: [], allowedClientIds: [], allowedLeadIds: [], allowedTaskIds: [] } } as any,
      {} as any,
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 404 });
  });
});
