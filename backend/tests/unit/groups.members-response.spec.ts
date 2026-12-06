import { toGroupResponseDto } from '../../src/modules/groups/groups.dto';

describe('group member response', () => {
    it('includes member client IDs and names alongside the count', () => {
        const group = {
            id: 'group-1',
            name: 'Preferred Clients',
            description: null,
            color: '#0891B2',
            autoUpdateEnabled: false,
            autoUpdateRules: null,
            _count: { members: 2 },
            members: [
                { clientId: 'client-1', client: { clientName: 'Acme Roofing' } },
                { clientId: 'client-2', client: { clientName: 'Westside Homes' } },
            ],
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        };

        const response = toGroupResponseDto(group as Parameters<typeof toGroupResponseDto>[0]);

        expect(response.membersCount).toBe(2);
        expect(response.members).toEqual([
            { clientId: 'client-1', clientName: 'Acme Roofing' },
            { clientId: 'client-2', clientName: 'Westside Homes' },
        ]);
    });
});
