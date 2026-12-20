import { ClientGroup } from '@prisma/client';

// ============================================================================
// GROUPS DTOs - Using ClientGroup model (not non-existent "Group")
// ============================================================================

export interface CreateGroupDto {
    name: string;
    description?: string | null;
    color?: string | null;
    type?: string;
    autoUpdateEnabled?: boolean;
    autoUpdateRules?: Record<string, unknown>;
}

export interface UpdateGroupDto extends Partial<CreateGroupDto> { }

export interface GroupQueryDto {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: 'name' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
}

export interface GroupResponseDto {
    id: string;
    name: string;
    description: string | null;
    color: string | null;
    type: string;
    autoUpdateEnabled: boolean;
    autoUpdateRules: Record<string, unknown> | null;
    membersCount: number;
    members: { clientId: string; clientName: string }[];
    createdAt: Date;
    updatedAt: Date;
}

type ClientGroupWithRelations = ClientGroup & {
    _count?: { members: number };
    members?: { clientId: string; client?: { clientName: string } }[];
};

export function toGroupResponseDto(g: ClientGroupWithRelations): GroupResponseDto {
    return {
        id: g.id,
        name: g.name,
        description: g.description,
        color: g.color,
        type: g.type || 'custom',
        autoUpdateEnabled: g.autoUpdateEnabled,
        autoUpdateRules: (g.autoUpdateRules as Record<string, unknown>) || null,
        membersCount: g._count?.members || 0,
        members: (g.members || []).map((member) => ({
            clientId: member.clientId,
            clientName: member.client?.clientName || '',
        })),
        createdAt: g.createdAt,
        updatedAt: g.updatedAt,
    };
}
