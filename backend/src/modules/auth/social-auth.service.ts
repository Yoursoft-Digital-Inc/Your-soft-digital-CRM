import axios from 'axios';
import { createHash, createPublicKey, randomBytes, verify as verifySignature } from 'crypto';
import { sign, verify } from 'jsonwebtoken';
import { prisma } from '../../config/database';
import { config } from '../../config';
import { BadRequestError, ServiceUnavailableError, UnauthorizedError } from '../../common/errors/HttpErrors';
import { authService } from './auth.service';
import type { AuthResponse } from './auth.types';

export type SocialProvider = 'google' | 'microsoft' | 'apple';

type ProviderProfile = {
  email: string;
};

type AppleJsonWebKey = {
  kid?: string;
  kty?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
};

const providers: SocialProvider[] = ['google', 'microsoft', 'apple'];

const parseJsonSegment = <T>(value: string): T => JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T;

class SocialAuthService {
  isProvider(value: string): value is SocialProvider {
    return providers.includes(value as SocialProvider);
  }

  getProviderAvailability(): Record<SocialProvider, boolean> {
    return {
      google: Boolean(config.oauth.google.clientId && config.oauth.google.clientSecret),
      microsoft: Boolean(config.oauth.microsoft.clientId && config.oauth.microsoft.clientSecret),
      apple: Boolean(config.oauth.apple.clientId && config.oauth.apple.clientSecret),
    };
  }

  getAuthorizationUrl(provider: SocialProvider): string {
    if (!this.getProviderAvailability()[provider]) {
      throw new ServiceUnavailableError(`${provider} sign-in is not configured`);
    }

    const state = sign(
      { purpose: 'social-login', provider, nonce: randomBytes(16).toString('hex') },
      config.jwt.accessSecret,
      { expiresIn: '10m', issuer: 'zodo-auth', audience: 'zodo-oauth' },
    );
    const redirectUri = this.getRedirectUri(provider);

    if (provider === 'google') {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: config.oauth.google.clientId!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        state,
      }).toString();
      return url.toString();
    }

    if (provider === 'microsoft') {
      const url = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
      url.search = new URLSearchParams({
        client_id: config.oauth.microsoft.clientId!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile User.Read',
        prompt: 'select_account',
        state,
      }).toString();
      return url.toString();
    }

    const url = new URL('https://appleid.apple.com/auth/authorize');
    url.search = new URLSearchParams({
      client_id: config.oauth.apple.clientId!,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'form_post',
      scope: 'name email',
      state,
    }).toString();
    return url.toString();
  }

  async completeAuthorization(
    provider: SocialProvider,
    code: string,
    state: string,
    metadata: { userAgent?: string; ipAddress?: string },
  ): Promise<string> {
    let statePayload: { purpose?: string; provider?: string };
    try {
      statePayload = verify(state, config.jwt.accessSecret, {
        issuer: 'zodo-auth',
        audience: 'zodo-oauth',
      }) as { purpose?: string; provider?: string };
    } catch {
      throw new BadRequestError('The social sign-in request is invalid or expired');
    }
    if (statePayload.purpose !== 'social-login' || statePayload.provider !== provider) {
      throw new BadRequestError('The social sign-in state does not match the provider');
    }

    const profile = await this.exchangeProfile(provider, code);
    const oneTimeCode = randomBytes(32).toString('base64url');
    const codeHash = createHash('sha256').update(oneTimeCode).digest('hex');
    await prisma.oAuthLoginCode.create({
      data: {
        codeHash,
        provider,
        payload: { email: profile.email, metadata } as any,
        expiresAt: new Date(Date.now() + 2 * 60 * 1000),
      },
    });
    return oneTimeCode;
  }

  async exchangeOneTimeCode(code: string): Promise<AuthResponse | import('./two-step.service').TwoStepRequired> {
    const codeHash = createHash('sha256').update(code).digest('hex');
    const loginContext = await prisma.$transaction(async (tx) => {
      const record = await tx.oAuthLoginCode.findUnique({ where: { codeHash } });
      if (!record || record.usedAt || record.expiresAt <= new Date()) {
        throw new BadRequestError('The social sign-in code is invalid or expired');
      }
      const updated = await tx.oAuthLoginCode.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (updated.count !== 1) throw new BadRequestError('The social sign-in code was already used');
      return record.payload as unknown as {
        email?: string;
        metadata?: { userAgent?: string; ipAddress?: string };
      };
    });
    if (!loginContext.email) throw new BadRequestError('The social sign-in code payload is invalid');
    return authService.loginWithSocialEmail(loginContext.email, loginContext.metadata || {});
  }

  private getRedirectUri(provider: SocialProvider): string {
    const configured = config.oauth.redirectBaseUrl?.replace(/\/$/, '');
    const base = configured || new URL('/api/v1/auth/oauth', config.frontend.url).toString().replace(/\/$/, '');
    return `${base}/${provider}/callback`;
  }

  private async exchangeProfile(provider: SocialProvider, code: string): Promise<ProviderProfile> {
    const redirectUri = this.getRedirectUri(provider);
    if (provider === 'google') {
      const token = await axios.post('https://oauth2.googleapis.com/token', new URLSearchParams({
        code,
        client_id: config.oauth.google.clientId!,
        client_secret: config.oauth.google.clientSecret!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const profile = await axios.get('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${token.data.access_token}` },
      });
      if (!profile.data.email || profile.data.email_verified === false) throw new UnauthorizedError('Google did not return a verified email');
      return { email: String(profile.data.email).toLowerCase() };
    }

    if (provider === 'microsoft') {
      const token = await axios.post('https://login.microsoftonline.com/common/oauth2/v2.0/token', new URLSearchParams({
        code,
        client_id: config.oauth.microsoft.clientId!,
        client_secret: config.oauth.microsoft.clientSecret!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        scope: 'openid email profile User.Read',
      }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const profile = await axios.get('https://graph.microsoft.com/oidc/userinfo', {
        headers: { Authorization: `Bearer ${token.data.access_token}` },
      });
      const email = profile.data.email || profile.data.preferred_username;
      if (!email) throw new UnauthorizedError('Microsoft did not return an email address');
      return { email: String(email).toLowerCase() };
    }

    const token = await axios.post('https://appleid.apple.com/auth/token', new URLSearchParams({
      code,
      client_id: config.oauth.apple.clientId!,
      client_secret: config.oauth.apple.clientSecret!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    return this.verifyAppleIdentityToken(String(token.data.id_token || ''));
  }

  private async verifyAppleIdentityToken(token: string): Promise<ProviderProfile> {
    const [encodedHeader, encodedPayload, encodedSignature] = token.split('.');
    if (!encodedHeader || !encodedPayload || !encodedSignature) throw new UnauthorizedError('Apple returned an invalid identity token');
    const header = parseJsonSegment<{ kid?: string; alg?: string }>(encodedHeader);
    const payload = parseJsonSegment<{ iss?: string; aud?: string | string[]; exp?: number; email?: string; email_verified?: boolean | string }>(encodedPayload);
    const keysResponse = await axios.get<{ keys: AppleJsonWebKey[] }>('https://appleid.apple.com/auth/keys');
    const jwk = keysResponse.data.keys.find((key) => key.kid === header.kid);
    if (!jwk || header.alg !== 'RS256') throw new UnauthorizedError('Apple identity signing key was not found');
    const publicKey = createPublicKey({ key: jwk as any, format: 'jwk' });
    const validSignature = verifySignature(
      'RSA-SHA256',
      Buffer.from(`${encodedHeader}.${encodedPayload}`),
      publicKey,
      Buffer.from(encodedSignature, 'base64url'),
    );
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (
      !validSignature ||
      payload.iss !== 'https://appleid.apple.com' ||
      !audiences.includes(config.oauth.apple.clientId) ||
      !payload.exp || payload.exp * 1000 <= Date.now() ||
      !payload.email || String(payload.email_verified) !== 'true'
    ) {
      throw new UnauthorizedError('Apple identity verification failed');
    }
    return { email: payload.email.toLowerCase() };
  }
}

export const socialAuthService = new SocialAuthService();
