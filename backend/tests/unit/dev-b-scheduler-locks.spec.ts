jest.mock('../../src/common/utils/advisory-lock', () => ({
  withAdvisoryLock: jest.fn(async (_name: string, fn: () => Promise<unknown>) => ({ acquired: true, result: await fn() })),
}));
jest.mock('../../src/modules/lead-sources/lead-source-sync.service', () => ({
  leadSourceSyncService: { syncConnectedSources: jest.fn().mockResolvedValue({ synced: 0 }) },
}));
jest.mock('../../src/config/database', () => ({ prisma: {} }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { withAdvisoryLock } from '../../src/common/utils/advisory-lock';
import { leadSourceSyncScheduler } from '../../src/modules/lead-sources/lead-source-sync.scheduler';
import { leadSourceSyncService } from '../../src/modules/lead-sources/lead-source-sync.service';
import { demoSmsScheduler, demoSmsService } from '../../src/modules/public/demo-sms.service';
import { demoWhatsAppScheduler, demoWhatsAppService } from '../../src/modules/public/demo-whatsapp.service';

const lock = withAdvisoryLock as jest.Mock;
beforeEach(() => lock.mockClear());

describe('schedulers run under an advisory lock (one process per tick)', () => {
  it('lead source sync', async () => {
    await (leadSourceSyncScheduler as any).runTick();
    expect(lock).toHaveBeenCalledWith('lead-source-sync', expect.any(Function), expect.anything());
    expect(leadSourceSyncService.syncConnectedSources).toHaveBeenCalled();
  });

  it('demo SMS and WhatsApp reminders', async () => {
    const sms = jest.spyOn(demoSmsService, 'processDueNotifications').mockResolvedValue(undefined as any);
    const wa = jest.spyOn(demoWhatsAppService, 'processDueNotifications').mockResolvedValue(undefined as any);
    await (demoSmsScheduler as any).run();
    await (demoWhatsAppScheduler as any).run();
    expect(lock.mock.calls.map(([name]) => name)).toEqual(['demo-sms-reminders', 'demo-whatsapp-reminders']);
    expect(sms).toHaveBeenCalled();
    expect(wa).toHaveBeenCalled();
  });

  it('a process that loses the lock does not sync', async () => {
    lock.mockResolvedValueOnce({ acquired: false });
    (leadSourceSyncService.syncConnectedSources as jest.Mock).mockClear();
    await (leadSourceSyncScheduler as any).runTick();
    expect(leadSourceSyncService.syncConnectedSources).not.toHaveBeenCalled();
  });
});
