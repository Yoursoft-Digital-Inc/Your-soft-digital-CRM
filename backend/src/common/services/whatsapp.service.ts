import twilio from 'twilio';
import { config } from '../../config';
import { logger } from '../utils/logger';
import { normalizeSmsPhone } from './sms.service';

export type WhatsAppDeliveryResult = {
  sent: boolean;
  sid?: string;
  status?: string;
  error?: string;
  errorCode?: string;
};

export const normalizeWhatsAppAddress = (value: string): string | null => {
  const phone = normalizeSmsPhone(value.replace(/^whatsapp:/i, ''));
  return phone ? `whatsapp:${phone}` : null;
};

const maskWhatsAppAddress = (value: string): string => {
  const normalized = normalizeWhatsAppAddress(value);
  if (!normalized) return 'whatsapp:****';
  return `${normalized.slice(0, -4).replace(/\d/g, '*')}${normalized.slice(-4)}`;
};

class WhatsAppService {
  private readonly client?: ReturnType<typeof twilio>;

  constructor() {
    const { accountSid, authToken } = config.twilio;
    if (accountSid && authToken) {
      this.client = twilio(accountSid, authToken);
    }
  }

  async sendTemplate(options: {
    to: string;
    contentSid: string;
    contentVariables: Record<string, string>;
    messagingServiceSid?: string;
    statusCallback?: string;
  }): Promise<WhatsAppDeliveryResult> {
    const to = normalizeWhatsAppAddress(options.to);
    if (!to) {
      return { sent: false, error: 'Invalid WhatsApp phone number' };
    }

    if (!this.client || !options.messagingServiceSid || !options.contentSid) {
      logger.error('[WhatsApp] Twilio sender or approved content template is not configured');
      return { sent: false, error: 'WhatsApp sender or content template is not configured' };
    }

    try {
      const message = await this.client.messages.create({
        to,
        messagingServiceSid: options.messagingServiceSid,
        contentSid: options.contentSid,
        contentVariables: JSON.stringify(options.contentVariables),
        ...(options.statusCallback ? { statusCallback: options.statusCallback } : {}),
      });

      logger.info('[WhatsApp] Approved template queued through Twilio', {
        to: maskWhatsAppAddress(to),
        sid: message.sid,
        status: message.status,
        contentSid: options.contentSid,
      });

      return { sent: true, sid: message.sid, status: message.status };
    } catch (error: any) {
      logger.error('[WhatsApp] Twilio template send failed', {
        to: maskWhatsAppAddress(to),
        error: error.message,
        code: error.code,
        status: error.status,
      });
      return {
        sent: false,
        error: error.message || 'Twilio WhatsApp delivery failed',
        errorCode: error.code ? String(error.code) : undefined,
      };
    }
  }
}

export const whatsappService = new WhatsAppService();
