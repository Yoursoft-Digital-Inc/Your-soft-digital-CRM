jest.mock('../../src/common/services/twilio-verify.service', () => ({
  twilioVerifyService: {
    isConfigured: jest.fn(),
    sendVerification: jest.fn(),
    checkVerification: jest.fn(),
  },
}));

jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: {
    sendSignupEmail: jest.fn(),
  },
}));

jest.mock('../../src/common/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

import { ErrorCodes } from '../../src/common/errors/errorCodes';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { twilioVerifyService } from '../../src/common/services/twilio-verify.service';
import { signupOtpService } from '../../src/modules/auth/signup-otp.service';

const verify = twilioVerifyService as jest.Mocked<typeof twilioVerifyService>;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;

describe('SignupOtpService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    verify.isConfigured.mockReturnValue(true);
    verify.sendVerification.mockResolvedValue({ sid: 'VE111', status: 'pending' });
    verify.checkVerification.mockResolvedValue({ approved: true, status: 'approved' });
    mailer.sendSignupEmail.mockResolvedValue({
      sent: true,
      senderEmail: 'no-reply@zodo.ca',
      senderName: 'ZODO',
    });
  });

  it('starts and validates an SMS challenge with Twilio Verify', async () => {
    const email = 'verify-sms@example.com';
    const phone = '+14165550100';

    const sent = await signupOtpService.sendOtp({ email, phone, channel: 'sms' });

    expect(verify.sendVerification).toHaveBeenCalledWith(phone);
    expect(sent).toEqual({
      channel: 'sms',
      expiresIn: 600,
      destination: '+14******100',
    });

    await expect(
      signupOtpService.verifyOtp({ email, phone, channel: 'sms', otp: '123456' })
    ).resolves.toEqual(expect.objectContaining({ verified: true }));
    expect(verify.checkVerification).toHaveBeenCalledWith(phone, '123456');
    expect(() => signupOtpService.assertVerified(email, phone)).not.toThrow();
  });

  it('does not mark a rejected Verify code as approved', async () => {
    const email = 'invalid-sms@example.com';
    const phone = '+14165550101';
    verify.checkVerification.mockResolvedValue({ approved: false, status: 'pending' });

    await signupOtpService.sendOtp({ email, phone, channel: 'sms' });

    await expect(
      signupOtpService.verifyOtp({ email, phone, channel: 'sms', otp: '000000' })
    ).rejects.toMatchObject({ code: ErrorCodes.AUTH_OTP_INVALID });
    expect(() => signupOtpService.assertVerified(email, phone)).toThrow(
      'OTP verification is required before creating your account.'
    );
  });

  it('fails closed when Twilio Verify is unavailable', async () => {
    const email = 'unavailable-sms@example.com';
    const phone = '+14165550102';
    verify.sendVerification.mockRejectedValue(Object.assign(new Error('Twilio unavailable'), { code: 20500 }));

    await expect(
      signupOtpService.sendOtp({ email, phone, channel: 'sms' })
    ).rejects.toMatchObject({ statusCode: 503 });
    await expect(
      signupOtpService.verifyOtp({ email, phone, channel: 'sms', otp: '123456' })
    ).rejects.toMatchObject({ code: ErrorCodes.AUTH_OTP_EXPIRED });
  });

  it('keeps email OTP on the existing local email flow', async () => {
    const email = 'verify-email@example.com';
    const phone = '+14165550103';

    const sent = await signupOtpService.sendOtp({ email, phone, channel: 'email' });

    expect(verify.sendVerification).not.toHaveBeenCalled();
    expect(mailer.sendSignupEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: email,
      text: expect.stringMatching(/verification code is \d{6}/),
    }));
    expect(sent.debugCode).toMatch(/^\d{6}$/);

    await expect(
      signupOtpService.verifyOtp({
        email,
        phone,
        channel: 'email',
        otp: sent.debugCode!,
      })
    ).resolves.toEqual(expect.objectContaining({ verified: true }));
  });

  it('requires E.164 phone numbers for SMS verification', async () => {
    await expect(
      signupOtpService.sendOtp({
        email: 'bad-phone@example.com',
        phone: '416-555-0100',
        channel: 'sms',
      })
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(verify.sendVerification).not.toHaveBeenCalled();
  });
});
