import { isOriginAllowed } from '../../src/common/middleware/cors.middleware';

describe('CORS native app origins', () => {
  it.each([
    'https://localhost',
    'capacitor://localhost',
  ])('allows the Capacitor origin %s', (origin) => {
    expect(isOriginAllowed(origin)).toBe(true);
  });

  it('continues to reject unrelated origins', () => {
    expect(isOriginAllowed('https://malicious.example')).toBe(false);
  });
});
