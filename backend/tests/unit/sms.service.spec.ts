jest.mock('../../src/config', () => ({ config: { twilio: {
  accountSid: 'AC00000000000000000000000000000000', authToken: 'synthetic-only',
  messagingServiceSid: 'MG00000000000000000000000000000000',
  statusCallbackUrl: 'https://callback.example.invalid/status', phoneNumber: undefined,
} } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('twilio', () => ({ __esModule: true, default: jest.fn(() => ({ messages: { create: jest.fn() } })) }));

import twilio from 'twilio';
import { config } from '../../src/config';
import { smsService } from '../../src/common/services/sms.service';

const create = (twilio as unknown as jest.Mock).mock.results[0].value.messages.create as jest.Mock;
beforeEach(() => { create.mockResolvedValue({ sid: 'SM-synthetic', status: 'queued' }); });

it('general SMS sends honor a configured Messaging Service sender and status callback', async () => {
  await expect(smsService.sendSms({ to: '+14165550100', message: 'Synthetic QA' })).resolves.toBe(true);
  expect(create).toHaveBeenCalledWith({ to: '+14165550100', body: 'Synthetic QA',
    messagingServiceSid: config.twilio.messagingServiceSid, statusCallback: config.twilio.statusCallbackUrl });
});

it.each(['failed', 'undelivered', 'canceled'])('does not report terminal provider status %s as sent', async status => {
  create.mockResolvedValue({ sid: 'SM-synthetic', status, errorCode: 30003, errorMessage: 'Synthetic provider failure' });
  const result = await smsService.sendSmsDetailed({ to: '+14165550100', message: 'Test', from: '+14165550101' });
  expect(result).toMatchObject({ sent: false, sid: 'SM-synthetic', status, errorCode: '30003' });
});

it.each(['accepted', 'queued', 'sending', 'sent', 'delivered'])('preserves accepted provider status %s without claiming final delivery', async status => {
  create.mockResolvedValue({ sid: 'SM-synthetic', status });
  await expect(smsService.sendSmsDetailed({ to: '+14165550100', message: 'Test', from: '+14165550101' }))
    .resolves.toMatchObject({ sent: true, status });
  expect(create).toHaveBeenCalledTimes(1);
});

it('invalid phone or missing sender fails before contacting the provider', async () => {
  await expect(smsService.sendSmsDetailed({ to: 'not a phone', message: 'Test', from: '+14165550101' })).resolves.toMatchObject({ sent: false });
  await expect(smsService.sendSmsDetailed({ to: '+14165550100', message: 'Test' })).resolves.toMatchObject({ sent: false });
  expect(create).not.toHaveBeenCalled();
});

it('does not automatically retry an ambiguous provider exception', async () => {
  create.mockRejectedValue(Object.assign(new Error('Synthetic timeout'), { code: 20429 }));
  await expect(smsService.sendSmsDetailed({ to: '+14165550100', message: 'Test', from: '+14165550101' })).resolves.toMatchObject({ sent: false, errorCode: '20429' });
  expect(create).toHaveBeenCalledTimes(1);
});
