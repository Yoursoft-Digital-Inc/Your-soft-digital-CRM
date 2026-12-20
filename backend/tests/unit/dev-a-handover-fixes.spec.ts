// Handed over from Developer B: #7 calendar privacy, #8 no hand-set
// signed/paid, #15 public proposal link, #133 proposal acceptance once.

const mockProposalPrisma = {
  $transaction: jest.fn(),
  proposal: { updateMany: jest.fn() },
  tenant: { findUnique: jest.fn() },
  lead: { findUnique: jest.fn() },
};
jest.mock('@prisma/client', () => ({
  ...jest.requireActual('@prisma/client'),
  PrismaClient: jest.fn(() => mockProposalPrisma),
}));
jest.mock('../../src/config/database', () => ({
  // Proposals now use the shared client (#135), so it carries the proposal mocks too.
  prisma: Object.assign(mockProposalPrisma, {
    calendarEvent: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
  }),
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/proposals/proposals.repository', () => ({
  proposalsRepository: { findByPublicToken: jest.fn(), findById: jest.fn(), update: jest.fn() },
}));
jest.mock('../../src/modules/quotes/quotes.repository', () => ({
  ...jest.requireActual('../../src/modules/quotes/quotes.repository'),
  quotesRepository: { findById: jest.fn(), update: jest.fn() },
}));
jest.mock('../../src/modules/invoices/invoices.repository', () => ({
  ...jest.requireActual('../../src/modules/invoices/invoices.repository'),
  invoicesRepository: { findById: jest.fn(), update: jest.fn() },
}));

import jwt from 'jsonwebtoken';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { privateEventFilter, calendarRepository } from '../../src/modules/calendar/calendar.repository';
import { assertCanChangeEvent } from '../../src/modules/calendar/calendar.service';
import { proposalsRepository } from '../../src/modules/proposals/proposals.repository';
import { proposalsService } from '../../src/modules/proposals/proposals.service';
import { quotesRepository } from '../../src/modules/quotes/quotes.repository';
import { quotesService } from '../../src/modules/quotes/quotes.service';
import { invoicesRepository } from '../../src/modules/invoices/invoices.repository';
import { invoicesService } from '../../src/modules/invoices/invoices.service';

beforeEach(() => jest.clearAllMocks());

describe('#7 calendar privacy', () => {
  it('lists only public events plus the viewer\'s own / attended private events', async () => {
    await calendarRepository.findMany('t-1', {} as any, 'emp-1');
    const where = (prisma as any).calendarEvent.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([
      { isPrivate: false },
      { createdById: 'emp-1' },
      { attendees: { some: { employeeId: 'emp-1' } } },
    ]);
    expect(privateEventFilter(null)).toEqual({ isPrivate: false });
  });

  it('only the owner or a calendar manager changes a private event', () => {
    const event = { isPrivate: true, createdById: 'emp-1' };
    expect(() => assertCanChangeEvent(event, { employeeId: 'emp-2' })).toThrow('Only the event creator');
    expect(() => assertCanChangeEvent(event, { employeeId: 'emp-1' })).not.toThrow();
    expect(() => assertCanChangeEvent(event, { employeeId: 'emp-2', canManage: true })).not.toThrow();
    // #7: public events are protected too — attendees may edit, not delete.
    const publicEvent = { isPrivate: false, createdById: 'emp-1', attendees: [{ employeeId: 'emp-3' }] };
    expect(() => assertCanChangeEvent(publicEvent, { employeeId: 'emp-2' })).toThrow('Only the event creator');
    expect(() => assertCanChangeEvent(publicEvent, { employeeId: 'emp-3' })).not.toThrow();
    expect(() => assertCanChangeEvent(publicEvent, { employeeId: 'emp-3' }, 'delete')).toThrow('Only the event creator');
    expect(() => assertCanChangeEvent(publicEvent, { employeeId: 'emp-1' }, 'delete')).not.toThrow();
    expect(() => assertCanChangeEvent(publicEvent, { employeeId: 'emp-2', canManage: true }, 'delete')).not.toThrow();
  });
});

describe('#8 signed / accepted / paid only through their flows', () => {
  it('quote edit and status change cannot set SIGNED', async () => {
    (quotesRepository.findById as jest.Mock).mockResolvedValue({ id: 'q-1', status: 'SENT' });
    await expect(quotesService.update('q-1', 't-1', { status: 'SIGNED' } as any)).rejects.toThrow(/signed or accepted/);
    await expect(quotesService.update('q-1', 't-1', { status: 'ACCEPTED' } as any)).rejects.toThrow(/signed or accepted/);
    await expect(quotesService.updateStatus('q-1', 't-1', 'SIGNED')).rejects.toThrow(/e-signature/);
    expect(quotesRepository.update).not.toHaveBeenCalled();
  });

  it('invoice edit cannot mark it paid', async () => {
    (invoicesRepository.findById as jest.Mock).mockResolvedValue({ id: 'i-1', status: 'SENT' });
    await expect(invoicesService.update('i-1', 't-1', { status: 'PAID' } as any)).rejects.toThrow(/Record a payment/);
    expect(invoicesRepository.update).not.toHaveBeenCalled();
  });

  it('proposal edit cannot fake acceptance', async () => {
    (proposalsRepository.findById as jest.Mock).mockResolvedValue({ id: 'p-1', status: 'SENT' });
    await expect(proposalsService.update('p-1', 't-1', { status: 'ACCEPTED' } as any)).rejects.toThrow(/signing flow/);
    await expect(proposalsService.update('p-1', 't-1', { signedByName: 'X' } as any)).rejects.toThrow(/signing flow/);
    expect(proposalsRepository.update).not.toHaveBeenCalled();
  });
});

describe('#15 / #133 public proposal link', () => {
  const token = jwt.sign({ proposalId: 'p-1', leadId: 'l-1', type: 'proposal_access' }, config.jwt.accessSecret, { expiresIn: '30d' });
  const proposal = {
    id: 'p-1', tenantId: 't-1', leadId: 'l-1', status: 'SENT', proposalNumber: 'PROP-1',
    lead: { firstName: 'Pat', lastName: 'Lee', propertyAddress: '1 Main St' },
    quote: { quoteNumber: 'QT-1', currency: 'CAD', items: [{ description: 'Roof', quantity: 1, unitPrice: 100, total: 100 }], subtotal: 100, discountAmount: 0, taxAmount: 13, total: 113 },
    roofEstimate: { address: '1 Main St', roofAreaSqft: 2000, pitch: '6/12', pdfUrl: '/uploads/x.pdf' },
    publicToken: token, createdById: 'emp-1',
  };

  it('returns a minimal DTO without internal ids or file URLs', async () => {
    (proposalsRepository.findByPublicToken as jest.Mock).mockResolvedValue(proposal);
    mockProposalPrisma.tenant.findUnique.mockResolvedValue({ name: 'Acme Roofing' });
    const dto: any = await proposalsService.getByPublicToken(token);
    expect(dto.companyName).toBe('Acme Roofing');
    expect(dto.quote.total).toBe(113);
    const text = JSON.stringify(dto);
    expect(text).not.toMatch(/p-1|t-1|l-1|emp-1|pdfUrl|uploads|publicToken/);
  });

  it('rejects an expired or tampered token', async () => {
    const expired = jwt.sign({ proposalId: 'p-1', type: 'proposal_access' }, config.jwt.accessSecret, { expiresIn: -10 });
    (proposalsRepository.findByPublicToken as jest.Mock).mockResolvedValue({ ...proposal, publicToken: expired });
    await expect(proposalsService.getByPublicToken(expired)).rejects.toThrow(/expired/);
    await expect(proposalsService.getByPublicToken('not-a-jwt')).rejects.toThrow(/expired/);
  });

  it('a repeated acceptance is a 409 no-op', async () => {
    (proposalsRepository.findByPublicToken as jest.Mock).mockResolvedValue(proposal);
    const tx = { proposal: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) }, signedContract: { create: jest.fn() } };
    mockProposalPrisma.$transaction.mockImplementation((fn: any) => fn(tx));
    await expect(proposalsService.signProposal(token, { signedByName: 'Pat Lee' })).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.signedContract.create).not.toHaveBeenCalled();
  });
});
