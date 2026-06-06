import { Router } from "express";
import { PERMISSIONS } from "../../common/constants/permissions";
import { authenticate, loadEmployee } from "../../common/middleware/auth.middleware";
import { requirePermission } from "../../common/middleware/permission.middleware";
import { validate } from "../../common/middleware/validate.middleware";
import { paymentsController } from "./payments.controller";
import {
  createPaymentSchema,
  paymentIdSchema,
  paymentQuerySchema,
  updatePaymentSchema,
} from "./payments.validators";

const router = Router();
router.use(authenticate);
router.use(loadEmployee);

router.get("/", requirePermission(PERMISSIONS.INVOICES_VIEW), validate(paymentQuerySchema), paymentsController.getMany.bind(paymentsController));
router.post("/", requirePermission(PERMISSIONS.INVOICES_MARK_PAID), validate(createPaymentSchema), paymentsController.create.bind(paymentsController));
router.get("/:id", requirePermission(PERMISSIONS.INVOICES_VIEW), validate(paymentIdSchema), paymentsController.getById.bind(paymentsController));
router.put("/:id", requirePermission(PERMISSIONS.INVOICES_UPDATE), validate(paymentIdSchema), validate(updatePaymentSchema), paymentsController.update.bind(paymentsController));
router.delete("/:id", requirePermission(PERMISSIONS.INVOICES_DELETE), validate(paymentIdSchema), paymentsController.delete.bind(paymentsController));

export default router;
