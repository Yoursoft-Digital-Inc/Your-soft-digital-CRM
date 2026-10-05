export {
    getNotifications,
    getAllNotifications,
    updateNotificationState,
    getNotificationById,
    getNotificationCounts,
    markNotificationAsRead,
    markManyAsRead,
    markAllAsRead,
    deleteNotification,
} from "./services/notifications-service";
export type { NotificationEntity, NotificationCounts, NotificationStatePatch } from "./services/notifications-service";
