jest.mock('dotenv', () => ({ __esModule: true, default: { config: jest.fn() } }));

describe.each([
  ['ROOF_ESTIMATOR_PAID_USAGE_ENABLED', (config: any) => config.integrations.paidEstimatorUsageEnabled],
  ['COPILOT_PAID_USAGE_ENABLED', (config: any) => config.ai.paidUsageEnabled],
] as const)('Paid release configuration: %s', (flag, readFlag) => {
  const previous = process.env[flag];
  afterAll(() => {
    if (previous === undefined) delete process.env[flag];
    else process.env[flag] = previous;
  });

  test.each([
    [undefined, false], ['', false], ['false', false], ['TRUE', false],
    ['1', false], ['yes', false], [' true ', false], ['true', true],
  ])('only exact explicit true enables the gate: %s -> %s', (value, enabled) => {
    if (value === undefined) delete process.env[flag];
    else process.env[flag] = value;
    jest.isolateModules(() => {
      const { config } = require('../../src/config');
      expect(readFlag(config)).toBe(enabled);
    });
  });
});
