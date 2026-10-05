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

import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { requireFinanceAccess } from '../invoices/finance-access';

const router = Router();
router.use(authenticate);
router.use(loadEmployee);
router.use(loadDataAccess);

router.get("/", requirePermission(PERMISSIONS.INVOICES_VIEW), validate(paymentQuerySchema), paymentsController.getMany.bind(paymentsController));
router.post("/", requirePermission(PERMISSIONS.INVOICES_MARK_PAID), validate(createPaymentSchema), requireFinanceAccess('invoice', 'body', 'invoiceId'), paymentsController.create.bind(paymentsController));
router.get("/:id", requirePermission(PERMISSIONS.INVOICES_VIEW), validate(paymentIdSchema), requireFinanceAccess('payment'), paymentsController.getById.bind(paymentsController));
router.put("/:id", requirePermission(PERMISSIONS.INVOICES_UPDATE), validate(paymentIdSchema), validate(updatePaymentSchema), requireFinanceAccess('payment'), paymentsController.update.bind(paymentsController));
router.delete("/:id", requirePermission(PERMISSIONS.INVOICES_DELETE), validate(paymentIdSchema), requireFinanceAccess('payment'), paymentsController.delete.bind(paymentsController));

export default router;
