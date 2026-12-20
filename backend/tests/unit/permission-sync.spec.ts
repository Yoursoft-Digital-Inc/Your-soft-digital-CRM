jest.mock('../../src/config/database', () => ({
  prisma: {
    permission: { findMany: jest.fn(), createMany: jest.fn(), update: jest.fn() },
    role: { findMany: jest.fn() },
    rolePermission: { findMany: jest.fn(), createMany: jest.fn() },
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { PERMISSION_DEFINITIONS } from '../../src/common/constants/permissions';
import { PermissionSyncService } from '../../src/common/services/permission-sync.service';

const db = prisma as any;
const catalog = PERMISSION_DEFINITIONS.map((definition, index) => ({ id: `p${index}`, ...definition }));

describe('#98 permission sync does not undo Roles page edits on restart', () => {
  it('re-grants nothing when every permission already exists', async () => {
    db.permission.findMany.mockResolvedValue(catalog);
    // A built-in Admin role stripped to one permission and a custom role without support access.
    db.role.findMany.mockResolvedValue([
      { id: 'admin', name: 'Admin', tenantId: 't', isDefault: false },
      { id: 'custom', name: 'Estimators', tenantId: 't', isDefault: false },
    ]);
    db.rolePermission.findMany.mockResolvedValue([
      { roleId: 'admin', permission: { code: catalog[0].code } },
    ]);

    await new PermissionSyncService().sync();

    expect(db.permission.createMany).not.toHaveBeenCalled();
    expect(db.rolePermission.createMany).not.toHaveBeenCalled();
  });

  it('still grants a newly introduced permission to the built-in roles that should have it', async () => {
    const newCode = 'support.view';
    db.permission.findMany
      .mockResolvedValueOnce(catalog.filter((permission) => permission.code !== newCode))
      .mockResolvedValueOnce(catalog);
    db.role.findMany.mockResolvedValue([{ id: 'emp', name: 'Employee', tenantId: 't', isDefault: true }]);
    db.rolePermission.findMany.mockResolvedValue([]);

    await new PermissionSyncService().sync();

    const granted = db.rolePermission.createMany.mock.calls.flatMap((call: any[]) => call[0].data);
    const newId = catalog.find((permission) => permission.code === newCode)!.id;
    expect(granted).toContainEqual({ roleId: 'emp', permissionId: newId });
    expect(granted.every((row: any) => row.permissionId === newId)).toBe(true);
  });
});
