import { toUserResponseDto } from '../../src/modules/users/users.dto';

const member = {
  id: 'user', email: 'user@example.test', firstName: 'Test', lastName: 'User',
  avatar: null, phone: null, status: 'ACTIVE' as const, emailVerified: true,
  lastLoginAt: null, createdAt: new Date(), updatedAt: new Date(),
  employees: [{ id: 'employee', isActive: true, department: null, position: null,
    role: { id: 'role', name: 'Staff' } }],
};

it('does not invent an invitation for an active employee without login history', () => {
  expect(toUserResponseDto(member)).toMatchObject({ status: 'ACTIVE', membershipStatus: 'active' });
});

it('retains the legacy invited label only for actual pending verification', () => {
  expect(toUserResponseDto({ ...member, status: 'PENDING_VERIFICATION' }).membershipStatus).toBe('invited');
});

it('does not treat inactive memberships or suspended accounts as invitations', () => {
  expect(toUserResponseDto({ ...member, employees: [{ ...member.employees[0], isActive: false }] }))
    .toMatchObject({ status: 'SUSPENDED', membershipStatus: 'suspended' });
  expect(toUserResponseDto({ ...member, status: 'SUSPENDED' }).membershipStatus).toBe('suspended');
});
