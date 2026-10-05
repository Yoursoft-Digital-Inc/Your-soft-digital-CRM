import {
  BadRequestError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { twilioVerifyService } from '../../common/services/twilio-verify.service';
import { logger } from '../../common/utils/logger';
import { config } from '../../config';
import { randomInt } from 'crypto';

export type SignupOtpChannel = 'email' | 'sms' | 'whatsapp';

interface SignupOtpRecord {
  email: string;
  phone?: string;
  channel: SignupOtpChannel;
  provider: 'local' | 'twilio-verify';
  otp?: string;
  expiresAt: number;
  createdAt: number;
  deliveredAt?: number;
  verifiedAt?: number;
  sendCount: number;
  attempts: number;
}

const EMAIL_OTP_TTL_MS = 5 * 60 * 1000;
const SMS_VERIFY_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_TTL = 3;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildRecordKey(email: string): string {
  return normalizeEmail(email);
}

function normalizePhone(phone: string): string {
  return phone.trim().replace(/[^\d+]/g, '');
}

function isPhoneOtpChannel(channel: SignupOtpChannel): channel is 'sms' | 'whatsapp' {
  return channel === 'sms' || channel === 'whatsapp';
}

function buildPhoneRecordKey(email: string, phone: string | undefined, channel: 'sms' | 'whatsapp'): string {
  const normalizedPhone = phone ? normalizePhone(phone) : '';
  return `${normalizeEmail(email)}:${normalizedPhone}:${channel}`;
}

function maskEmail(email: string): string {
  const [localPart, domain = ''] = email.split('@');
  if (!localPart) return email;
  const visible = localPart.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(localPart.length - 2, 2))}@${domain}`;
}

function maskPhone(phone: string): string {
  const normalized = normalizePhone(phone);
  if (normalized.length <= 5) return normalized;
  return `${normalized.slice(0, 3)}${'*'.repeat(Math.max(normalized.length - 6, 3))}${normalized.slice(-3)}`;
}

function generateOtp(): string {
  return String(randomInt(100000, 1000000));
}

function isE164Phone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

function getProviderErrorCode(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) {
    return undefined;
  }

  const code = Number((error as { code?: unknown }).code);
  return Number.isFinite(code) ? code : undefined;
}

const SIGNUP_OTP_SUBJECTS = [
  'Your verification code for Zodo CRM',
  'Verify your email address for Zodo CRM',
  'Complete your Zodo CRM email verification',
] as const;

function getSignupOtpSubject(sendCount: number): string {
  return SIGNUP_OTP_SUBJECTS[Math.max(0, (sendCount - 1) % SIGNUP_OTP_SUBJECTS.length)];
}

class SignupOtpService {
  private readonly records = new Map<string, SignupOtpRecord>();

  async sendOtp(params: {
    email: string;
    phone?: string;
    channel?: SignupOtpChannel;
  }): Promise<{
    channel: SignupOtpChannel;
    expiresIn: number;
    destination: string;
    debugCode?: string;
  }> {
    this.cleanupExpiredRecords();

    const email = normalizeEmail(params.email);
    const channel: SignupOtpChannel = params.channel || 'sms';
    const phone = params.phone ? normalizePhone(params.phone) : undefined;

    if (isPhoneOtpChannel(channel) && (!phone || !isE164Phone(phone))) {
      throw new BadRequestError(
        'Enter a valid phone number with its country code, for example +14165550100.'
      );
    }

    if (channel === 'whatsapp' && !config.twilio.verifyWhatsappEnabled) {
      throw new BadRequestError(
        'WhatsApp verification is not available yet. Please choose text message.'
      );
    }

    const ttlMs = isPhoneOtpChannel(channel) ? SMS_VERIFY_TTL_MS : EMAIL_OTP_TTL_MS;
    const key = isPhoneOtpChannel(channel)
      ? buildPhoneRecordKey(email, phone, channel)
      : buildRecordKey(email);
    const now = Date.now();
    const existing = this.records.get(key);

    if (
      existing &&
      existing.expiresAt > now &&
      existing.sendCount >= MAX_SENDS_PER_TTL
    ) {
      throw new ForbiddenError(
        'Too many OTP requests. Please wait a few minutes before trying again.',
        ErrorCodes.AUTH_OTP_RATE_LIMITED
      );
    }

    const otp = channel === 'email' ? generateOtp() : undefined;
    const record: SignupOtpRecord = {
      email,
      phone,
      channel,
      provider: isPhoneOtpChannel(channel) ? 'twilio-verify' : 'local',
      otp,
      createdAt: now,
      expiresAt: now + ttlMs,
      attempts: 0,
      sendCount: (existing?.expiresAt || 0) > now ? existing!.sendCount + 1 : 1,
    };

    this.records.set(key, record);
    const discardFailedSend = () => {
      if (this.records.get(key) === record) this.records.delete(key);
    };

    if (isPhoneOtpChannel(channel)) {
      if (!twilioVerifyService.isConfigured()) {
        discardFailedSend();
        logger.error('[Signup OTP] Twilio Verify is not configured', {
          email,
          phone: maskPhone(phone!),
        });
        throw new ServiceUnavailableError(
          'Phone verification is temporarily unavailable. Please try again later.'
        );
      }

      try {
        await twilioVerifyService.sendVerification(phone!, channel);
      } catch (error) {
        discardFailedSend();
        logger.error('[Signup OTP] Twilio Verify failed to start verification', {
          email,
          phone: maskPhone(phone!),
          providerCode: getProviderErrorCode(error),
        });
        throw new ServiceUnavailableError(
          `${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} verification could not be sent right now. Please check the phone number and try again.`
        );
      }

      record.deliveredAt = Date.now();

      logger.info('[Signup OTP] Twilio Verify challenge started', {
        email,
        phone: maskPhone(phone!),
        channel,
        expiresInSeconds: Math.ceil(SMS_VERIFY_TTL_MS / 1000),
      });

      return {
        channel,
        expiresIn: Math.ceil(ttlMs / 1000),
        destination: maskPhone(phone!),
      };
    }

    try {
      const delivery = await tenantMailerService.sendSignupEmail({
        to: email,
        subject: getSignupOtpSubject(record.sendCount),
        html: this.buildEmailTemplate(otp!),
        text: `Your Zodo CRM verification code is ${otp!}. It expires in 5 minutes.`,
      });
      if (!delivery.sent) throw new Error('Delivery failed');
      record.deliveredAt = Date.now();
    } catch {
      discardFailedSend();
      logger.error('[Signup OTP] Failed to send email OTP', { destination: maskEmail(email) });
      throw new ServiceUnavailableError(
        'Verification email could not be sent right now. Please try again later.'
      );
    }

    logger.info('[Signup OTP] Email OTP delivered', {
      email,
      expiresInSeconds: Math.ceil(EMAIL_OTP_TTL_MS / 1000),
    });

    return {
      channel,
      expiresIn: Math.ceil(ttlMs / 1000),
      destination: maskEmail(email),
      ...(config.app.isDevelopment ? { debugCode: otp! } : {}),
    };
  }

  async verifyOtp(params: {
    email: string;
    phone?: string;
    channel?: SignupOtpChannel;
    otp: string;
  }): Promise<{ verified: true; expiresIn: number }> {
    this.cleanupExpiredRecords();

    const email = normalizeEmail(params.email);
    const channel: SignupOtpChannel = params.channel || 'sms';
    const phone = params.phone ? normalizePhone(params.phone) : undefined;
    const key = isPhoneOtpChannel(channel)
      ? buildPhoneRecordKey(email, phone, channel)
      : buildRecordKey(email);
    const record = this.records.get(key);

    if (!record || record.deliveredAt === undefined) {
      throw new BadRequestError(
        'OTP not found or expired. Please request a new code.',
        ErrorCodes.AUTH_OTP_EXPIRED
      );
    }

    if (record.expiresAt <= Date.now()) {
      this.records.delete(key);
      throw new BadRequestError(
        'OTP has expired. Please request a new code.',
        ErrorCodes.AUTH_OTP_EXPIRED
      );
    }

    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
      this.records.delete(key);
      throw new ForbiddenError(
        'Too many invalid OTP attempts. Please request a new code.',
        ErrorCodes.AUTH_OTP_RATE_LIMITED
      );
    }

    const providedOtp = params.otp.trim();

    if (record.provider === 'twilio-verify') {
      let verification: { approved: boolean; status: string };

      try {
        verification = await twilioVerifyService.checkVerification(record.phone!, providedOtp);
      } catch (error) {
        const providerCode = getProviderErrorCode(error);

        if (providerCode === 20404) {
          if (this.records.get(key) === record) this.records.delete(key);
          throw new BadRequestError(
            'OTP has expired. Please request a new code.',
            ErrorCodes.AUTH_OTP_EXPIRED
          );
        }

        logger.error('[Signup OTP] Twilio Verify failed to check verification', {
          email,
          phone: maskPhone(record.phone!),
          providerCode,
        });
        throw new ServiceUnavailableError(
          'Phone verification could not be checked right now. Please try again.'
        );
      }

      if (this.records.get(key) !== record || record.expiresAt <= Date.now()) {
        throw new BadRequestError('OTP not found or expired. Please request a new code.', ErrorCodes.AUTH_OTP_EXPIRED);
      }

      if (!verification.approved) {
        record.attempts += 1;
        this.records.set(key, record);
        throw new BadRequestError('Invalid OTP. Please try again.', ErrorCodes.AUTH_OTP_INVALID);
      }
    } else if (record.otp !== providedOtp) {
      record.attempts += 1;
      this.records.set(key, record);
      throw new BadRequestError('Invalid OTP. Please try again.', ErrorCodes.AUTH_OTP_INVALID);
    }

    record.verifiedAt = Date.now();
    record.attempts = 0;
    this.records.set(key, record);

    return {
      verified: true,
      expiresIn: Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000)),
    };
  }

  assertVerified(email: string, phone?: string): void {
    this.cleanupExpiredRecords();

    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = phone ? normalizePhone(phone) : undefined;
    const now = Date.now();

    const verifiedRecord = Array.from(this.records.values()).find((record) => {
      if (!record.verifiedAt || record.expiresAt <= now) {
        return false;
      }

      if (record.email !== normalizedEmail) {
        return false;
      }

      if (normalizedPhone && record.phone !== normalizedPhone) {
        return false;
      }

      return true;
    });

    if (!verifiedRecord) {
      throw new ForbiddenError(
        'OTP verification is required before creating your account.',
        ErrorCodes.AUTH_OTP_REQUIRED
      );
    }
  }

  consumeVerification(email: string, phone?: string): void {
    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = phone ? normalizePhone(phone) : undefined;

    for (const [key, record] of this.records.entries()) {
      if (record.email !== normalizedEmail) {
        continue;
      }

      if (normalizedPhone && record.phone !== normalizedPhone) {
        continue;
      }

      this.records.delete(key);
    }
  }

  private cleanupExpiredRecords(): void {
    const now = Date.now();

    for (const [key, record] of this.records.entries()) {
      if (record.expiresAt <= now) {
        this.records.delete(key);
      }
    }
  }

  private buildEmailTemplate(otp: string): string {
    return `
      <div style="font-family: Arial, sans-serif; background: #f8fafc; padding: 32px;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 32px; border: 1px solid #e2e8f0;">
          <p style="margin: 0; font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; color: #64748b;">
            Zodo CRM Signup
          </p>
          <h1 style="margin: 16px 0 12px; font-size: 28px; color: #0f172a;">
            Verify your email
          </h1>
          <p style="margin: 0 0 24px; font-size: 15px; line-height: 1.7; color: #475569;">
            Use the verification code below to continue creating your workspace. This code expires in 5 minutes.
          </p>
          <div style="margin: 0 0 24px; padding: 18px 20px; border-radius: 16px; background: #0f172a; color: #ffffff; font-size: 32px; font-weight: 700; letter-spacing: 0.35em; text-align: center;">
            ${otp}
          </div>
          <p style="margin: 0; font-size: 14px; line-height: 1.7; color: #64748b;">
            If you did not request this code, you can safely ignore this email.
          </p>
        </div>
      </div>
    `;
  }
}

export const signupOtpService = new SignupOtpService();
