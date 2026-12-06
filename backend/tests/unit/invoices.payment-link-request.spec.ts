jest.mock('../../src/modules/invoices/invoices.service', () => ({ invoicesService: { sendInvoice: jest.fn() } }));
import { invoicesController } from '../../src/modules/invoices/invoices.controller';
import { invoicesService } from '../../src/modules/invoices/invoices.service';
import { sendInvoiceSchema } from '../../src/modules/invoices/invoices.validators';

describe('Optional invoice email payment link request', () => {
  beforeEach(() => jest.clearAllMocks());

  test('manual send remains the default', async () => {
    expect(sendInvoiceSchema.parse({ body: {} }).body.includePaymentLink).toBe(false);
    const req: any = { body: {}, params: { id: 'invoice-a' }, context: { tenantId: 'tenant-a' }, user: { userId: 'user-a' } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    await invoicesController.send(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(invoicesService.sendInvoice).toHaveBeenCalledWith('invoice-a', 'tenant-a', undefined, 'user-a', expect.objectContaining({ includePaymentLink: false }));
  });

  test.each([undefined, '', 'short', 'unsafe key', ['one', 'two']])('rejects payment links with an invalid retry key: %s', async key => {
    const next = jest.fn();
    await invoicesController.send({ body: { includePaymentLink: true }, headers: { 'idempotency-key': key } } as any, {} as any, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
    expect(invoicesService.sendInvoice).not.toHaveBeenCalled();
  });

  test.each([{ paymentUrl: 'https://untrusted.example' }, { includePaymentLink: 'true' }, { recipientEmail: 'invalid' }])('rejects untrusted send input %s', body => {
    expect(sendInvoiceSchema.safeParse({ body }).success).toBe(false);
  });

  test('passes tenant/user/access and the stable key, without accepting a client URL', async () => {
    const next = jest.fn();
    const access = { hasFullAccess: false, employeeId: 'employee-a' };
    const req: any = { body: { includePaymentLink: true }, headers: { 'idempotency-key': 'invoice-retry-123' }, params: { id: 'invoice-a' }, context: { tenantId: 'tenant-a' }, user: { userId: 'user-a' }, dataAccess: access };
    (invoicesService.sendInvoice as jest.Mock).mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { statusCode: 503 }));
    await invoicesController.send(req, {} as any, next);
    expect(invoicesService.sendInvoice).toHaveBeenCalledWith('invoice-a', 'tenant-a', undefined, 'user-a', { includePaymentLink: true, idempotencyKey: 'invoice-retry-123', dataAccess: access });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
  });
});
