jest.mock('../../src/config', () => ({
  config: {
    jwt: { accessSecret: '12345678901234567890123456789012' },
    frontend: { url: 'https://roofing.zodo.ca' },
    oauth: {
      redirectBaseUrl: 'https://api.zodo.ca/api/v1/auth/oauth',
      google: { clientId: 'google-client', clientSecret: 'google-secret' },
      microsoft: { clientId: 'microsoft-client', clientSecret: 'microsoft-secret' },
      apple: { clientId: 'apple-client', clientSecret: 'apple-secret' },
    },
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    oAuthLoginCode: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock('../../src/modules/auth/auth.service', () => ({
  authService: { loginWithSocialEmail: jest.fn() },
}));

import { prisma } from '../../src/config/database';
import { authService } from '../../src/modules/auth/auth.service';
import { socialAuthService } from '../../src/modules/auth/social-auth.service';

const database = prisma as jest.Mocked<typeof prisma>;
const auth = authService as jest.Mocked<typeof authService>;

describe('SocialAuthService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('exposes configured providers and creates a provider-bound authorization URL', () => {
    expect(socialAuthService.getProviderAvailability()).toEqual({
      google: true,
      microsoft: true,
      apple: true,
    });

    const authorizationUrl = new URL(socialAuthService.getAuthorizationUrl('google'));
    expect(authorizationUrl.origin).toBe('https://accounts.google.com');
    expect(authorizationUrl.searchParams.get('client_id')).toBe('google-client');
    expect(authorizationUrl.searchParams.get('redirect_uri')).toBe('https://api.zodo.ca/api/v1/auth/oauth/google/callback');
    expect(authorizationUrl.searchParams.get('state')).toBeTruthy();
  });

  it('returns an auth payload only after atomically consuming a one-time code', async () => {
    const payload = { accessToken: 'access', refreshToken: 'refresh' };
    auth.loginWithSocialEmail.mockResolvedValue(payload as never);
    (database.$transaction as jest.Mock).mockImplementation(async (callback) => callback({
      oAuthLoginCode: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'oauth-code-1',
          payload: { email: 'owner@example.com', metadata: { ipAddress: '203.0.113.4' } },
          usedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    }));

    await expect(socialAuthService.exchangeOneTimeCode('browser-code')).resolves.toEqual(payload);
    expect(auth.loginWithSocialEmail).toHaveBeenCalledWith('owner@example.com', { ipAddress: '203.0.113.4' });
  });

  it('rejects a replay when atomic code consumption loses the race', async () => {
    (database.$transaction as jest.Mock).mockImplementation(async (callback) => callback({
      oAuthLoginCode: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'oauth-code-1',
          payload: {},
          usedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    }));

    await expect(socialAuthService.exchangeOneTimeCode('replayed-code')).rejects.toMatchObject({
      statusCode: 400,
      message: 'The social sign-in code was already used',
    });
  });
});
