import { NextFunction, Request, Response } from "express";
import { sanitizeBody } from "../../common/utils/sanitize-body";
import { sendCreated, sendNoContent, sendSuccess } from "../../common/utils/responseFormatter";
import { paymentsService } from "./payments.service";

export class PaymentsController {
  async getMany(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await paymentsService.getMany(req.context.tenantId, req.query as any, req.dataAccess);
      sendSuccess(res, result.data, undefined, 200, result.meta);
    } catch (error) { next(error); }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      sendSuccess(res, await paymentsService.getById(req.params.id, req.context.tenantId));
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payment = await paymentsService.create(
        req.context.tenantId,
        sanitizeBody(req.body),
        req.user?.userId,
      );
      sendCreated(res, payment, "Payment recorded");
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      sendSuccess(
        res,
        await paymentsService.update(req.params.id, req.context.tenantId, sanitizeBody(req.body)),
        "Payment updated",
      );
    } catch (error) { next(error); }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      await paymentsService.delete(req.params.id, req.context.tenantId);
      sendNoContent(res);
    } catch (error) { next(error); }
  }
}

export const paymentsController = new PaymentsController();
