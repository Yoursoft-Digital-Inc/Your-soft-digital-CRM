import { Prisma } from '@prisma/client';
import { NotificationStateDto } from './notifications.dto';

function jsonObject(value: Prisma.JsonValue | undefined): Prisma.JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function notificationState(metadata: Prisma.JsonValue | undefined) {
  const state = jsonObject(jsonObject(metadata)._notificationState);
  return { starred: state.starred === true, archived: state.archived === true };
}

export function withNotificationState(metadata: Prisma.JsonValue, patch: NotificationStateDto): Prisma.InputJsonObject {
  const object = jsonObject(metadata);
  return {
    ...object,
    _notificationState: {
      ...jsonObject(object._notificationState),
      ...(patch.starred !== undefined && { starred: patch.starred }),
      ...(patch.archived !== undefined && { archived: patch.archived }),
    },
  };
}
