import api from "@/lib/axios";
import { extractApiArray } from "@/types/api";
import { collectApiPages } from "@/services/api/pagination";
import { AUTH_STORAGE_KEYS } from "@/features/auth/lib/auth-storage";

export interface NotificationEntity {
    id: string;
    type: string;
    title: string;
    message: string;
    isRead: boolean;
    starred?: boolean;
    archived?: boolean;
    link?: string;
    actionUrl?: string;
    actionLabel?: string;
    metadata?: Record<string, unknown>;
    createdAt: string;
    [key: string]: unknown;
}

export interface NotificationCounts {
    total: number;
    unread: number;
    [key: string]: unknown;
}

export async function getNotifications(params?: Record<string, unknown>): Promise<NotificationEntity[]> {
    const response = await api.get("/notifications", { params });
    return extractApiArray<NotificationEntity>(response.data);
}

export async function getAllNotifications(): Promise<NotificationEntity[]> {
    const accessContext = () => JSON.stringify(Object.values(AUTH_STORAGE_KEYS).map(key => localStorage.getItem(key)));
    const context = accessContext();
    const assertCurrent = () => {
        if (context !== accessContext()) throw new Error("Workspace access changed. Reload notifications.");
    };
    return collectApiPages<NotificationEntity>(async (page) => {
        assertCurrent();
        const response = await api.get("/notifications", { params: { page, limit: 100 } });
        assertCurrent();
        return response.data;
    });
}

export type NotificationStatePatch = { starred?: boolean; archived?: boolean; isRead?: boolean };

export async function updateNotificationState(notificationIds: string[], patch: NotificationStatePatch): Promise<NotificationEntity[]> {
    const response = await api.patch("/notifications/state", { notificationIds, ...patch });
    const notifications = extractApiArray<NotificationEntity>(response.data);
    if (notifications.length !== new Set(notificationIds).size
        || new Set(notifications.map(item => item.id)).size !== notifications.length
        || notifications.some(item => !notificationIds.includes(item.id)
            || Object.entries(patch).some(([key, value]) => value !== undefined && item[key] !== value))) {
        throw new Error("Notification update could not be confirmed");
    }
    return notifications;
}

export async function getNotificationById(id: string): Promise<NotificationEntity> {
    const response = await api.get(`/notifications/${id}`);
    return response.data?.data || response.data;
}

export async function getNotificationCounts(): Promise<NotificationCounts> {
    const response = await api.get("/notifications/counts");
    return response.data?.data || response.data;
}

export async function markNotificationAsRead(id: string): Promise<void> {
    await api.post(`/notifications/${id}/read`);
}

export async function markManyAsRead(ids: string[]): Promise<void> {
    await api.post("/notifications/read", { notificationIds: ids });
}

export async function markAllAsRead(): Promise<void> {
    await api.post("/notifications/read-all");
}

export async function deleteNotification(id: string): Promise<void> {
    await api.delete(`/notifications/${id}`);
}
