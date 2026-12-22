import { clientLifecycleNotificationText, clientLifecycleStageLabel } from '../../src/common/utils/lifecycle-labels';

describe('client lifecycle notification text', () => {
  it('uses human stage labels instead of raw enum values', () => {
    const text = clientLifecycleNotificationText({ clientName: 'Chaintwo', previousStage: 'NEW_CUSTOMER', newStage: 'ONBOARDING' });
    expect(text.title).toBe('Client onboarding started');
    expect(text.message).toBe('"Chaintwo" moved from New customer to Onboarding.');
    expect(text.message).not.toMatch(/[A-Z]+_[A-Z]+|→/);
  });

  it('has no emoji in titles (the notification list draws its own icon)', () => {
    for (const newStage of ['VIP', 'AT_RISK', 'CHURNED', 'ONBOARDING', 'RE_ENGAGED']) {
      expect(clientLifecycleNotificationText({ newStage }).title).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('labels unknown or missing stages readably', () => {
    expect(clientLifecycleStageLabel('AT_RISK')).toBe('At risk');
    expect(clientLifecycleStageLabel('SOME_NEW_STAGE')).toBe('Some new stage');
    expect(clientLifecycleStageLabel(null)).toBe('Unknown');
  });
});
