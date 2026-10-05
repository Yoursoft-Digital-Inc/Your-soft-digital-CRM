import { Request, Response, NextFunction } from 'express';
import { notificationsService } from './notifications.service';
import { sendSuccess, sendNoContent } from '../../common/utils/responseFormatter';
import { NotificationQueryDto } from './notifications.dto';

export class NotificationsController {
  async updateState(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { notificationIds, starred, archived, isRead } = req.body;
      const notifications = await notificationsService.updateState(
        notificationIds, req.user!.userId, req.context.tenantId, { starred, archived, isRead }
      );
      sendSuccess(res, notifications);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications
   */
  async getNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;

      const result = await notificationsService.getNotifications(userId, tenantId, req.query as unknown as NotificationQueryDto);

      sendSuccess(res, result.data, undefined, 200, result.meta);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications/counts
   */
  async getCounts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;

      const counts = await notificationsService.getCounts(userId, tenantId);

      sendSuccess(res, counts);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications/:id
   */
  async getNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;
      const { id } = req.params;

      const notification = await notificationsService.getNotification(id, userId, tenantId);

      sendSuccess(res, notification);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /notifications/:id/read
   */
  async markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;
      const { id } = req.params;

      await notificationsService.markAsRead(id, userId, tenantId);

      sendNoContent(res);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /notifications/read
   */
  async markManyAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;
      const { notificationIds } = req.body;

      const count = await notificationsService.markManyAsRead(notificationIds, userId, tenantId);

      sendSuccess(res, { markedCount: count }, 'Notifications marked as read');
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /notifications/read-all
   */
  async markAllAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;

      const count = await notificationsService.markAllAsRead(userId, tenantId);

      sendSuccess(res, { markedCount: count }, 'All notifications marked as read');
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /notifications/:id
   */
  async deleteNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.userId;
      const tenantId = req.context.tenantId;
      const { id } = req.params;

      await notificationsService.delete(id, userId, tenantId);

      sendNoContent(res);
    } catch (error) {
      next(error);
    }
  }
}

export const notificationsController = new NotificationsController();
