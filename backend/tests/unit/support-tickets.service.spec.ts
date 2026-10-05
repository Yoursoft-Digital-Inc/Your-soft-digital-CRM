jest.mock('fs/promises', () => ({
  readFile: jest.fn(),
}));

jest.mock('../../src/modules/support-tickets/support-tickets.repository', () => ({
  supportTicketsRepository: {
    create: jest.fn(),
    updateStatusForRequester: jest.fn(),
  },
}));

jest.mock('../../src/common/services/mailer.service', () => ({
  mailerService: {
    sendMailWithConfig: jest.fn(),
    sendGlobalMailDetailed: jest.fn(),
  },
}));

jest.mock('../../src/config', () => ({ config: { email: {} } }));

jest.mock('../../src/modules/support-tickets/support-tickets.realtime', () => ({
  supportTicketsRealtimeService: {
    publishTicketEvent: jest.fn(),
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
    superAdmin: {
      findMany: jest.fn(),
    },
  },
}));

import { mailerService } from '../../src/common/services/mailer.service';
import { prisma } from '../../src/config/database';
import { supportTicketsRealtimeService } from '../../src/modules/support-tickets/support-tickets.realtime';
import { supportTicketsRepository } from '../../src/modules/support-tickets/support-tickets.repository';
import { supportTicketsService } from '../../src/modules/support-tickets/support-tickets.service';
import fs from 'fs/promises';
import { config } from '../../src/config';

const mockedRepository = supportTicketsRepository as jest.Mocked<typeof supportTicketsRepository>;
const mockedMailerService = mailerService as jest.Mocked<typeof mailerService>;
const mockedRealtimeService = supportTicketsRealtimeService as jest.Mocked<typeof supportTicketsRealtimeService>;
const mockedFs = fs as jest.Mocked<typeof fs>;
const mockedPrisma = prisma as unknown as {
  user: { findUnique: jest.Mock };
  superAdmin: { findMany: jest.Mock };
};

describe('SupportTicketsService', () => {
  beforeEach(() => {
    mockedRepository.create.mockReset();
    mockedRepository.updateStatusForRequester.mockReset();
    mockedMailerService.sendMailWithConfig.mockReset();
    mockedMailerService.sendGlobalMailDetailed.mockReset();
    Object.assign(config.email, { host: 'mail.example.test', user: 'test', pass: 'test-only' });
    mockedRealtimeService.publishTicketEvent.mockReset();
    mockedPrisma.user.findUnique.mockReset();
    mockedPrisma.superAdmin.findMany.mockReset();
    mockedFs.readFile.mockReset();
  });

  it('creates a requester ticket, emails support, and emits realtime updates', async () => {
    const createdAt = new Date('2026-03-19T10:00:00.000Z');
    const ticket = {
      id: 'ticket-1',
      ticketNumber: 'TK-0001',
      subject: 'Need help with sync',
      description: 'My support ticket is not syncing to admin.',
      status: 'OPEN',
      priority: 'HIGH',
      category: 'Technical',
      requesterUserId: 'user-1',
      requesterName: 'Jane Doe',
      requesterEmail: 'jane@example.com',
      assignee: null,
      messagesCount: 0,
      tags: [],
      attachments: [
        {
          name: 'screenshot.png',
          storedName: 'ticket-upload-1.png',
          type: 'image/png',
          url: 'https://crm.zodo.ca/uploads/tenant-1/ticket-upload-1.png',
        },
      ],
      tenantId: 'tenant-1',
      tenant: {
        id: 'tenant-1',
        name: 'Acme Workspace',
        slug: 'acme-workspace',
      },
      messages: [],
      createdAt,
      updatedAt: createdAt,
      resolvedAt: null,
      deletedAt: null,
    };

    mockedPrisma.user.findUnique.mockResolvedValue({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
    });
    mockedPrisma.superAdmin.findMany.mockResolvedValue([
      {
        id: 'admin-1',
        firstName: 'Sam',
        lastName: 'Support',
        email: 'support@zodo.ca',
        role: 'Owner',
      },
    ]);
    mockedRepository.create.mockResolvedValue(ticket as any);
    mockedMailerService.sendGlobalMailDetailed.mockResolvedValue({ sent: true });
    mockedFs.readFile.mockResolvedValue(Buffer.from('image-binary'));

    const result = await supportTicketsService.createTicket(
      'tenant-1',
      { userId: 'user-1', email: 'jane@example.com' },
      {
        subject: 'Need help with sync',
        description: 'My support ticket is not syncing to admin.',
        priority: 'HIGH',
        category: 'Technical',
      }
    );

    expect(mockedRepository.create).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        userId: 'user-1',
        requesterName: 'Jane Doe',
        requesterEmail: 'jane@example.com',
      }),
      expect.objectContaining({
        subject: 'Need help with sync',
        priority: 'HIGH',
      })
    );
    expect(mockedMailerService.sendGlobalMailDetailed).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'support@zodo.ca',
        subject: expect.stringContaining('TK-0001'),
        attachments: [
          expect.objectContaining({
            filename: 'screenshot.png',
            contentType: 'image/png',
          }),
        ],
      })
    );
    expect(mockedRealtimeService.publishTicketEvent).toHaveBeenCalledWith(
      'ticket_created',
      {
        tenantId: 'tenant-1',
        requesterUserId: 'user-1',
        requesterEmail: 'jane@example.com',
      },
      expect.objectContaining({
        admin: expect.objectContaining({
          ticket: expect.objectContaining({
            ticketNumber: 'TK-0001',
            tenant: expect.objectContaining({
              name: 'Acme Workspace',
            }),
          }),
        }),
        requester: expect.objectContaining({
          ticket: expect.objectContaining({
            ticketNumber: 'TK-0001',
            requesterName: 'Jane Doe',
          }),
        }),
      })
    );
    expect(result).toMatchObject({
      ticketNumber: 'TK-0001',
      requesterName: 'Jane Doe',
      workspaceId: 'tenant-1',
    });
    expect(result).not.toHaveProperty('tenant');
  });

  it.each(['host', 'user', 'pass'] as const)('saves without any mail attempt if global SMTP %s is missing', async key => {
    Object.assign(config.email, { [key]: '' });
    const now = new Date();
    mockedRepository.create.mockResolvedValue({
      id: 'ticket', tenantId: 'tenant', requesterUserId: 'user', requesterEmail: 'requester@example.test',
      requesterName: 'Requester', subject: 'Issue', description: 'Example issue details', attachments: [],
      messages: [], createdAt: now, updatedAt: now,
    } as any);
    mockedPrisma.user.findUnique.mockResolvedValue(null);
    mockedPrisma.superAdmin.findMany.mockResolvedValue([]);
    const saved = jest.fn();
    const result = await supportTicketsService.createTicket('tenant', { email: 'requester@example.test' }, {
      subject: 'Issue', description: 'Example issue details',
    }, saved);
    expect(saved).toHaveBeenCalledTimes(1);
    // Assert counts, not call arguments, so a failing regression never prints old credentials.
    expect(mockedMailerService.sendMailWithConfig.mock.calls.length).toBe(0);
    expect(mockedMailerService.sendGlobalMailDetailed.mock.calls.length).toBe(0);
    expect(mockedFs.readFile).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'ticket', emailNotification: {
      sent: false, error: 'Support email notifications are not configured on the server.',
    } });
  });

  it.each(['returned', 'thrown'])('sanitizes %s provider failures without losing a saved ticket', async mode => {
    const now = new Date();
    mockedRepository.create.mockResolvedValue({
      id: 'ticket', tenantId: 'tenant', requesterUserId: 'user', requesterEmail: 'requester@example.test',
      requesterName: 'Requester', subject: 'Issue', description: 'Example issue details', attachments: [],
      messages: [], createdAt: now, updatedAt: now,
    } as any);
    mockedPrisma.user.findUnique.mockResolvedValue(null);
    mockedPrisma.superAdmin.findMany.mockResolvedValue([]);
    if (mode === 'returned') mockedMailerService.sendGlobalMailDetailed.mockResolvedValue({ sent: false, error: 'internal provider details' });
    else mockedMailerService.sendGlobalMailDetailed.mockRejectedValue(new Error('internal provider details'));
    const result = await supportTicketsService.createTicket('tenant', { email: 'requester@example.test' }, {
      subject: 'Issue', description: 'Example issue details',
    });
    expect(result).toMatchObject({ id: 'ticket', emailNotification: {
      sent: false, error: 'Support email notification could not be sent.',
    } });
    expect(mockedRealtimeService.publishTicketEvent).toHaveBeenCalledTimes(1);
  });

  it('reopens a requester ticket with its explanatory comment and publishes the update', async () => {
    const updatedAt = new Date('2026-09-18T10:00:00.000Z');
    const ticket = {
      id: 'ticket-1',
      ticketNumber: 'TK-0001',
      subject: 'Need help with sync',
      description: 'My support ticket is not syncing to admin.',
      status: 'OPEN',
      priority: 'HIGH',
      category: 'Technical',
      requesterUserId: 'user-1',
      requesterName: 'Jane Doe',
      requesterEmail: 'jane@example.com',
      assignee: null,
      messagesCount: 2,
      tags: [],
      attachments: [],
      tenantId: 'tenant-1',
      tenant: { id: 'tenant-1', name: 'Acme Workspace', slug: 'acme-workspace' },
      messages: [],
      createdAt: updatedAt,
      updatedAt,
      resolvedAt: null,
      deletedAt: null,
    };
    const comment = 'The issue is still happening after the proposed fix.';
    const details = { pageUrl: 'https://roofing.zodo.ca/tasks', attachments: [{ name: 'issue.png' }] };

    mockedRepository.updateStatusForRequester.mockResolvedValue(ticket as any);
    mockedPrisma.superAdmin.findMany.mockResolvedValue([]);

    const result = await supportTicketsService.updateRequesterStatus(
      'ticket-1',
      'tenant-1',
      { userId: 'user-1', email: 'jane@example.com' },
      'OPEN',
      'Jane Doe',
      comment,
      details
    );

    expect(mockedRepository.updateStatusForRequester).toHaveBeenCalledWith(
      'ticket-1',
      'tenant-1',
      { userId: 'user-1', email: 'jane@example.com' },
      'OPEN',
      'Jane Doe',
      comment,
      details
    );
    expect(mockedRealtimeService.publishTicketEvent).toHaveBeenCalledWith(
      'ticket_updated',
      expect.objectContaining({ tenantId: 'tenant-1', requesterUserId: 'user-1' }),
      expect.any(Object)
    );
    expect(result).toMatchObject({ ticketNumber: 'TK-0001', status: 'OPEN' });
  });
});
