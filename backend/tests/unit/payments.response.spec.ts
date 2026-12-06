jest.mock('../../src/modules/invoices/invoices.service', () => ({ invoicesService: { recordPayment: jest.fn() } }));
jest.mock('../../src/modules/payments/payments.repository', () => ({ paymentsRepository: { findById: jest.fn(), findMany: jest.fn() } }));

import { invoicesService } from '../../src/modules/invoices/invoices.service';
import { paymentsRepository } from '../../src/modules/payments/payments.repository';
import { PaymentsService } from '../../src/modules/payments/payments.service';

it('returns the payment created by this request, never the newest concurrent payment', async () => {
  const recorded = new Map<string, any>();
  (invoicesService.recordPayment as jest.Mock).mockImplementation(async (_invoice, _tenant, data, _actor, id) => {
    recorded.set(id, { id, amount: data.amount, reference: data.reference });
  });
  (paymentsRepository.findById as jest.Mock).mockImplementation(async id => recorded.get(id));
  const service = new PaymentsService();
  const first = await service.create('tenant-1', { invoiceId: 'invoice-1', amount: 10, paymentMethod: 'OTHER', reference: 'first' });
  const second = await service.create('tenant-1', { invoiceId: 'invoice-1', amount: 20, paymentMethod: 'OTHER', reference: 'second' });
  expect(first).toMatchObject({ amount: 10, reference: 'first' });
  expect(second).toMatchObject({ amount: 20, reference: 'second' });
  expect(first.id).not.toBe(second.id);
  expect(paymentsRepository.findMany).not.toHaveBeenCalled();
  expect(paymentsRepository.findById).toHaveBeenNthCalledWith(1, first.id, 'tenant-1');
});
