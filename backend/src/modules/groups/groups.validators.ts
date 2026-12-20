import { z } from 'zod';

// Stored as hex so every screen (and exports) can use it; no CSS variables.
const groupColor = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must be a hex value like #3B82F6').optional().nullable();

export const GROUP_TYPES = ['segment', 'tier', 'industry', 'region', 'custom'] as const;

export const createGroupSchema = z.object({
    body: z.object({
        name: z.string().min(1).max(100),
        description: z.string().max(500).optional().nullable(),
        color: groupColor,
        type: z.enum(GROUP_TYPES).default('custom'),
        autoUpdateEnabled: z.boolean().default(false),
        autoUpdateRules: z.record(z.unknown()).optional(),
    }),
});

export const updateGroupSchema = z.object({
    body: z.object({
        name: z.string().min(1).max(100).optional(),
        description: z.string().max(500).optional().nullable(),
        color: groupColor,
        type: z.enum(GROUP_TYPES).optional(),
        autoUpdateEnabled: z.boolean().optional(),
        autoUpdateRules: z.record(z.unknown()).optional(),
    }),
});

export const groupQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().optional(),
        sortBy: z.enum(['name', 'createdAt']).default('name'),
        sortOrder: z.enum(['asc', 'desc']).default('asc'),
    }),
});

export const groupIdSchema = z.object({
    params: z.object({ id: z.string().uuid() }),
});

export const addMembersSchema = z.object({
    body: z.object({
        clientIds: z.array(z.string().uuid()).min(1),
    }),
});

export const removeMembersSchema = z.object({
    params: z.object({
        id: z.string().uuid(),
        clientId: z.string().uuid(),
    }),
});
