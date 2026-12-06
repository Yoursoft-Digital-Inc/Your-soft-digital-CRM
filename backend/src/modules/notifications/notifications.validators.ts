import { z } from 'zod';
import { NotificationType } from '@prisma/client';

export const notificationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    isRead: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined)),
    type: z.nativeEnum(NotificationType).optional(),
  }),
});

export const markReadSchema = z.object({
  body: z.object({
    notificationIds: z.array(z.string().uuid()).min(1, 'At least one notification ID required'),
  }),
});

export const notificationStateSchema = z.object({
  body: z.object({
    notificationIds: z.array(z.string().uuid()).min(1).max(100),
    starred: z.boolean().optional(),
    archived: z.boolean().optional(),
    isRead: z.boolean().optional(),
  }).strict().refine(
    (body) => body.starred !== undefined || body.archived !== undefined || body.isRead !== undefined,
    'At least one notification state change is required'
  ),
});

export const notificationIdSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid notification ID'),
  }),
});

export type NotificationQueryInput = z.infer<typeof notificationQuerySchema>['query'];
export type MarkReadInput = z.infer<typeof markReadSchema>['body'];
