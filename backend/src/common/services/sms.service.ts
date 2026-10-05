import { logger } from '../utils/logger';
import { config } from '../../config';
import twilio from 'twilio';

export type SmsDeliveryResult = {
    sent: boolean;
    sid?: string;
    status?: string;
    error?: string;
    errorCode?: string;
};

export const normalizeSmsPhone = (phone: string): string | null => {
    const trimmed = phone.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (!trimmed.startsWith('+') || !/^[1-9]\d{7,14}$/.test(digits)) {
        return null;
    }
    return `+${digits}`;
};

const maskPhone = (phone: string): string => phone.length > 4
    ? `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`
    : '****';

/**
 * SMS Service backed by Twilio Programmable Messaging when configured.
 */
class SmsService {
    private readonly client?: ReturnType<typeof twilio>;

    constructor() {
        const { accountSid, authToken } = config.twilio;

        if (accountSid && authToken) {
            this.client = twilio(accountSid, authToken);
            logger.info('📱 SMS service initialized with Twilio');
            return;
        }

        logger.warn('📱 SMS service initialized without Twilio credentials');
    }

    /**
     * Send an SMS message.
     */
    async sendSms(opts: {
        to: string;
        message: string;
        tenantId?: string;
    }): Promise<boolean> {
        const result = await this.sendSmsDetailed({
            ...opts,
            from: config.twilio.phoneNumber,
            messagingServiceSid: config.twilio.messagingServiceSid,
            statusCallback: config.twilio.statusCallbackUrl,
            requireE164: false,
        });
        return result.sent;
    }

    async sendSmsDetailed(opts: {
        to: string;
        message: string;
        tenantId?: string;
        from?: string;
        messagingServiceSid?: string;
        statusCallback?: string;
        requireE164?: boolean;
    }): Promise<SmsDeliveryResult> {
        try {
            const cleanPhone = opts.requireE164 === false
                ? opts.to.replace(/[^+\d]/g, '')
                : normalizeSmsPhone(opts.to);
            if (!cleanPhone || cleanPhone.length < 7) {
                logger.warn('[SMS] Invalid E.164 phone number, skipping', { to: maskPhone(opts.to) });
                return { sent: false, error: 'Invalid E.164 phone number' };
            }

            const messagingServiceSid = opts.messagingServiceSid;
            const from = opts.from;
            if (!this.client || (!messagingServiceSid && !from)) {
                logger.error('[SMS] Twilio is not configured with credentials and an eligible sender.');
                return { sent: false, error: 'Twilio credentials or sender are not configured' };
            }

            const message = await this.client.messages.create({
                to: cleanPhone,
                body: opts.message,
                ...(messagingServiceSid ? { messagingServiceSid } : { from }),
                ...(opts.statusCallback ? { statusCallback: opts.statusCallback } : {}),
            });

            const failed = ['failed', 'undelivered', 'canceled'].includes(message.status);
            logger.info('SMS provider response received', {
                to: maskPhone(cleanPhone),
                sid: message.sid,
                status: message.status,
                messageLength: opts.message.length,
                tenantId: opts.tenantId,
            });

            return {
                sent: !failed,
                sid: message.sid,
                status: message.status,
                ...(failed ? {
                    error: 'The SMS provider rejected or could not deliver the message.',
                    errorCode: message.errorCode ? String(message.errorCode) : undefined,
                } : {}),
            };
        } catch (err: any) {
            const providerCode = Number(err?.code);
            const errorCode = Number.isInteger(providerCode) && providerCode > 0 ? String(providerCode) : undefined;
            logger.error('[SMS] Twilio send failed:', {
                to: maskPhone(opts.to),
                code: errorCode,
            });
            return {
                sent: false,
                error: 'Twilio SMS delivery failed. Check the provider status before retrying.',
                errorCode,
            };
        }
    }
}

export const smsService = new SmsService();
