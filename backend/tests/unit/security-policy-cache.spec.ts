import { cachedSecurityPolicy, forgetSecurityPolicy } from '../../src/modules/settings/security-policy-cache';

const TTL = 5_000;

describe('security policy cache', () => {
  beforeEach(() => forgetSecurityPolicy());

  it('shares one load between concurrent requests for a tenant', async () => {
    let loads = 0;
    const load = async () => { loads++; return { enforce2FA: false, sessionTimeoutMinutes: 30 }; };
    const results = await Promise.all(Array.from({ length: 18 }, () => cachedSecurityPolicy('t1', load, 1_000, TTL)));
    expect(loads).toBe(1);
    expect(results.every((policy) => policy.sessionTimeoutMinutes === 30)).toBe(true);
  });

  it('reloads after the short TTL and keeps tenants apart', async () => {
    let loads = 0;
    const load = async () => ++loads;
    await cachedSecurityPolicy('t1', load, 0, TTL);
    await cachedSecurityPolicy('t2', load, 0, TTL);
    expect(await cachedSecurityPolicy('t1', load, 4_999, TTL)).toBe(1);
    expect(await cachedSecurityPolicy('t1', load, 5_000, TTL)).toBe(3);
  });

  it('drops an entry when the policy changes or a load fails', async () => {
    let loads = 0;
    await cachedSecurityPolicy('t1', async () => ++loads, 0, TTL);
    forgetSecurityPolicy('t1');
    expect(await cachedSecurityPolicy('t1', async () => ++loads, 1, TTL)).toBe(2);

    await expect(cachedSecurityPolicy('t3', async () => { throw new Error('db down'); }, 0, TTL)).rejects.toThrow('db down');
    await Promise.resolve();
    expect(await cachedSecurityPolicy('t3', async () => 'ok', 1, TTL)).toBe('ok');
  });
});
