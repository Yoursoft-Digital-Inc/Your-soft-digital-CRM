import { logger } from '../utils/logger';
import { config } from '../../config';
import twilio from 'twilio';

/**
 * SMS Service backed by Twilio Programmable Messaging when configured.
 */
class SmsService {
    private readonly client?: ReturnType<typeof twilio>;

    constructor() {
        const { accountSid, authToken, phoneNumber } = config.twilio;

        if (accountSid && authToken && phoneNumber) {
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
        try {
            // Strip non-numeric from phone for validation
            const cleanPhone = opts.to.replace(/[^+\d]/g, '');
            if (!cleanPhone || cleanPhone.length < 7) {
                logger.warn('[SMS] Invalid phone number, skipping', { to: opts.to });
                return false;
            }

            if (!this.client || !config.twilio.phoneNumber) {
                logger.error('[SMS] Twilio is not configured. Missing TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_PHONE_NUMBER.');
                return false;
            }

            await this.client.messages.create({
                to: cleanPhone,
                from: config.twilio.phoneNumber,
                body: opts.message,
            });

            logger.info('📱 SMS sent via Twilio', {
                to: cleanPhone,
                messageLength: opts.message.length,
                tenantId: opts.tenantId,
            });

            return true;
        } catch (err: any) {
            logger.error('[SMS] Twilio send failed:', {
                to: opts.to,
                error: err.message,
                code: err.code,
                status: err.status,
            });
            return false;
        }
    }
}

export const smsService = new SmsService();
