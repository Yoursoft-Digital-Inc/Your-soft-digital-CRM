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
import { config } from '../../src/config';
import { signupOtpService } from '../../src/modules/auth/signup-otp.service';

const verify = twilioVerifyService as jest.Mocked<typeof twilioVerifyService>;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;
const twilioConfig = config.twilio as unknown as { verifyWhatsappEnabled: boolean };
const originalVerifyWhatsappEnabled = twilioConfig.verifyWhatsappEnabled;

describe('SignupOtpService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    twilioConfig.verifyWhatsappEnabled = true;
    verify.isConfigured.mockReturnValue(true);
    verify.sendVerification.mockResolvedValue({ sid: 'VE111', status: 'pending' });
    verify.checkVerification.mockResolvedValue({ approved: true, status: 'approved' });
    mailer.sendSignupEmail.mockResolvedValue({
      sent: true,
      senderEmail: 'no-reply@zodo.ca',
      senderName: 'ZODO',
    });
  });

  afterAll(() => {
    twilioConfig.verifyWhatsappEnabled = originalVerifyWhatsappEnabled;
  });

  it('starts and validates an SMS challenge with Twilio Verify', async () => {
    const email = 'verify-sms@example.com';
    const phone = '+14165550100';

    const sent = await signupOtpService.sendOtp({ email, phone, channel: 'sms' });

    expect(verify.sendVerification).toHaveBeenCalledWith(phone, 'sms');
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

  it('starts a WhatsApp signup challenge through Twilio Verify', async () => {
    const email = 'verify-whatsapp@example.com';
    const phone = '+14165550104';

    const sent = await signupOtpService.sendOtp({ email, phone, channel: 'whatsapp' });

    expect(verify.sendVerification).toHaveBeenCalledWith(phone, 'whatsapp');
    expect(sent).toEqual({
      channel: 'whatsapp',
      expiresIn: 600,
      destination: '+14******104',
    });

    await expect(
      signupOtpService.verifyOtp({ email, phone, channel: 'whatsapp', otp: '123456' })
    ).resolves.toEqual(expect.objectContaining({ verified: true }));
  });

  it('rejects WhatsApp signup challenges while the channel feature is disabled', async () => {
    twilioConfig.verifyWhatsappEnabled = false;

    await expect(signupOtpService.sendOtp({
      email: 'disabled-whatsapp@example.com',
      phone: '+14165550105',
      channel: 'whatsapp',
    })).rejects.toMatchObject({ statusCode: 400 });
    expect(verify.sendVerification).not.toHaveBeenCalled();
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

  it.each(['false', 'throw'])('invalidates an email challenge when delivery returns %s without exposing provider diagnostics', async failure => {
    const email = `delivery-${failure}@example.invalid`;
    if (failure === 'throw') mailer.sendSignupEmail.mockRejectedValue(new Error('Synthetic internal diagnostics'));
    else mailer.sendSignupEmail.mockResolvedValue({ sent: false, error: 'Synthetic internal diagnostics', senderEmail: 'private@example.invalid', senderName: 'Private' });
    await expect(signupOtpService.sendOtp({ email, channel: 'email' })).rejects.toMatchObject({
      statusCode: 503, message: 'Verification email could not be sent right now. Please try again later.',
    });
    const code = mailer.sendSignupEmail.mock.calls[0][0].text!.match(/\d{6}/)![0];
    await expect(signupOtpService.verifyOtp({ email, channel: 'email', otp: code })).rejects.toMatchObject({ code: ErrorCodes.AUTH_OTP_EXPIRED });
  });

  it('does not allow verification while an email send is still pending', async () => {
    let finish!: (value: any) => void;
    mailer.sendSignupEmail.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const email = 'pending@example.invalid';
    const pending = signupOtpService.sendOtp({ email, channel: 'email' });
    const code = mailer.sendSignupEmail.mock.calls[0][0].text!.match(/\d{6}/)![0];
    await expect(signupOtpService.verifyOtp({ email, channel: 'email', otp: code })).rejects.toMatchObject({ code: ErrorCodes.AUTH_OTP_EXPIRED });
    finish({ sent: true, senderEmail: 'sender@example.invalid', senderName: 'QA' });
    await pending;
    await expect(signupOtpService.verifyOtp({ email, channel: 'email', otp: code })).resolves.toMatchObject({ verified: true });
  });

  it.each(['email', 'sms'] as const)('a failed older %s send cannot delete a newer delivered challenge', async channel => {
    let reject!: (error: Error) => void;
    const provider = channel === 'email' ? mailer.sendSignupEmail : verify.sendVerification;
    provider.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }) as never);
    const params = { email: `send-race-${channel}@example.invalid`, phone: '+14165550106', channel };
    const older = signupOtpService.sendOtp(params);
    const handledOlder = expect(older).rejects.toMatchObject({ statusCode: 503 });
    const newer = await signupOtpService.sendOtp(params);
    reject(new Error('Synthetic delayed failure'));
    await handledOlder;
    await expect(signupOtpService.verifyOtp({ ...params, otp: newer.debugCode || '123456' })).resolves.toMatchObject({ verified: true });
  });

  it.each(['approved', 'expired'])('a delayed %s provider check cannot overwrite or delete a replacement challenge', async outcome => {
    const params = { email: `check-race-${outcome}@example.invalid`, phone: '+14165550107', channel: 'sms' as const };
    await signupOtpService.sendOtp(params);
    let finish!: (value: any) => void, fail!: (error: Error) => void;
    verify.checkVerification.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = resolve; fail = reject; }));
    const checking = signupOtpService.verifyOtp({ ...params, otp: '123456' });
    const handled = expect(checking).rejects.toMatchObject({ code: ErrorCodes.AUTH_OTP_EXPIRED });
    await signupOtpService.sendOtp(params);
    if (outcome === 'approved') finish({ approved: true, status: 'approved' });
    else fail(Object.assign(new Error('Synthetic expiry'), { code: 20404 }));
    await handled;
    expect(() => signupOtpService.assertVerified(params.email, params.phone)).toThrow();
    await expect(signupOtpService.verifyOtp({ ...params, otp: '654321' })).resolves.toMatchObject({ verified: true });
  });
});
