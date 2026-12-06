import { Router } from 'express';
import { invoicesController } from './invoices.controller';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { createInvoiceSchema, updateInvoiceSchema, invoiceQuerySchema, invoiceIdSchema, recordInvoicePaymentSchema, sendInvoiceSchema } from './invoices.validators';

import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { requireFinanceAccess } from '../invoices/finance-access';

const router = Router();
router.use(authenticate);
router.use(loadEmployee);
router.use(loadDataAccess);

router.get('/', requirePermission(PERMISSIONS.INVOICES_VIEW), validate(invoiceQuerySchema), invoicesController.getMany.bind(invoicesController));
router.post('/', requirePermission(PERMISSIONS.INVOICES_CREATE), validate(createInvoiceSchema), invoicesController.create.bind(invoicesController));
router.get('/:id', requirePermission(PERMISSIONS.INVOICES_VIEW), validate(invoiceIdSchema), requireFinanceAccess('invoice'), invoicesController.getById.bind(invoicesController));
router.get('/:id/pdf', requirePermission(PERMISSIONS.INVOICES_VIEW), validate(invoiceIdSchema), requireFinanceAccess('invoice'), invoicesController.downloadPdf.bind(invoicesController));
router.put('/:id', requirePermission(PERMISSIONS.INVOICES_UPDATE), validate(invoiceIdSchema), validate(updateInvoiceSchema), requireFinanceAccess('invoice'), invoicesController.update.bind(invoicesController));
router.post('/:id/send', requirePermission(PERMISSIONS.INVOICES_UPDATE), validate(invoiceIdSchema), validate(sendInvoiceSchema), requireFinanceAccess('invoice'), invoicesController.send.bind(invoicesController));
router.post('/:id/payments', requirePermission(PERMISSIONS.INVOICES_MARK_PAID), validate(invoiceIdSchema), validate(recordInvoicePaymentSchema), requireFinanceAccess('invoice'), invoicesController.recordPayment.bind(invoicesController));
router.patch('/:id/paid', requirePermission(PERMISSIONS.INVOICES_MARK_PAID), validate(invoiceIdSchema), requireFinanceAccess('invoice'), invoicesController.markAsPaid.bind(invoicesController));
router.delete('/:id', requirePermission(PERMISSIONS.INVOICES_DELETE), validate(invoiceIdSchema), requireFinanceAccess('invoice'), invoicesController.delete.bind(invoicesController));

export default router;
