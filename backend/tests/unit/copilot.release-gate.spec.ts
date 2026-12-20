jest.mock('../../src/config', () => ({ config: { ai: {
  openaiApiKey: 'synthetic-test-key', openaiModel: 'synthetic-model', paidUsageEnabled: false,
} } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: {
  debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(),
} }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ loadEmployee: jest.fn() }));
jest.mock('../../src/common/middleware/data-access.middleware', () => ({ loadDataAccess: jest.fn() }));
jest.mock('../../src/modules/copilot/copilot.controller', () => ({ copilotController: {
  ask: jest.fn(), clearHistory: jest.fn(),
} }));

import { config } from '../../src/config';
import router from '../../src/modules/copilot/copilot.routes';
import { copilotController } from '../../src/modules/copilot/copilot.controller';
import { llmAdapterService } from '../../src/modules/copilot/llm-adapter.service';
import { requirePaidCopilotUsage } from '../../src/modules/copilot/paid-provider-access';

describe('Copilot paid-provider release gate', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();
  const options = { systemPrompt: 'Synthetic test', userMessage: 'Synthetic request' };

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    fetchMock.mockRejectedValue(new Error('Unexpected provider request'));
    (config.ai as any).paidUsageEnabled = false;
    (config.ai as any).openaiApiKey = 'synthetic-test-key';
  });
  afterAll(() => { global.fetch = originalFetch; });

  test.each([undefined, false, 'true', 1, null])('fails closed for runtime flag %s', async value => {
    (config.ai as any).paidUsageEnabled = value;
    const next = jest.fn();
    requirePaidCopilotUsage({ body: { paidUsageEnabled: true } } as any, {} as any, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
    await expect(llmAdapterService.generate(options)).rejects.toMatchObject({ statusCode: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('POST ask rejects before the controller or any provider call', () => {
    const route = router.stack.find(layer => layer.route?.path === '/ask')!.route!;
    expect(route.stack[0].handle).toBe(requirePaidCopilotUsage);
    const next = jest.fn();
    route.stack[0].handle({ body: { COPILOT_PAID_USAGE_ENABLED: 'true' } } as any, {} as any, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
    expect(copilotController.ask).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('history management is not gated', () => {
    const route = router.stack.find(layer => layer.route?.path === '/history')!.route!;
    expect(route.stack.some(layer => layer.handle === requirePaidCopilotUsage)).toBe(false);
  });

  test.each([undefined, '', '   '])('preserves no-key deterministic mode: %s', key => {
    (config.ai as any).openaiApiKey = key;
    const next = jest.fn();
    requirePaidCopilotUsage({} as any, {} as any, next);
    expect(next).toHaveBeenCalledWith();
    jest.isolateModules(() => {
      const { llmAdapterService: noKeyAdapter } = require('../../src/modules/copilot/llm-adapter.service');
      expect(noKeyAdapter.isAvailable()).toBe(false);
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('explicit enablement preserves the existing mocked provider capability', async () => {
    (config.ai as any).paidUsageEnabled = true;
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({
      choices: [{ message: { content: 'Synthetic answer' } }], usage: { total_tokens: 12 },
    }) });
    await expect(llmAdapterService.generate(options)).resolves.toMatchObject({ text: 'Synthetic answer', tokensUsed: 12 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
