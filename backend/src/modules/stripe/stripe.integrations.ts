import type { ConnectedInvoiceHooks } from './stripe.types';
import { ServiceUnavailableError } from '../../common/errors/HttpErrors';

let invoiceHooks: ConnectedInvoiceHooks | undefined;

export function registerConnectedInvoiceHooks(hooks: ConnectedInvoiceHooks): void {
  invoiceHooks = hooks;
}

export function getConnectedInvoiceHooks(): ConnectedInvoiceHooks {
  if (!invoiceHooks) throw new ServiceUnavailableError('Connected invoice settlement is not available');
  return invoiceHooks;
}
