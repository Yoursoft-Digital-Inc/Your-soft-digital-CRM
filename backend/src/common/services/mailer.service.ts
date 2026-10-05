import { config } from '../../config';
import { getSmtpTransportGuidance, normalizeSmtpTransportConfig } from '../utils/email-transport';

export interface MailDeliveryResult {
    // SMTP acceptance is not proof of inbox delivery. Keep the existing boolean API.
    sent: boolean;
    error?: string;
    messageId?: string;
    outcome?: 'accepted' | 'partial' | 'rejected' | 'unknown' | 'not_attempted';
    acceptedCount?: number;
    rejectedCount?: number;
}

// Dynamic import to prevent crash if nodemailer is not installed
let nodemailer: any;
try {
    nodemailer = require('nodemailer');
} catch {
    console.warn('⚠️ nodemailer not installed — emails will be skipped');
}

class MailerService {
    private transporter: any = null;
    private ready = false;

    constructor() {
        if (!nodemailer) return;
        const { host, port, user, pass } = config.email;
        if (host && user && pass) {
            this._createTransport(host, port ?? 587, user, pass);
        } else {
            console.warn('⚠️ SMTP not configured via env — will use tenant settings when available');
        }
    }

    private _createTransport(host: string, port: number, user: string, pass: string) {
        if (!nodemailer) return;
        this.ready = false;
        const configurationError = this.getConfigurationError({ host, port, user, pass });
        if (configurationError) {
            console.warn(configurationError);
            return;
        }
        const normalized = normalizeSmtpTransportConfig({ host, port });
        this.transporter = nodemailer.createTransport({
            host: host.trim(),
            port,
            secure: normalized.encryption === 'SSL/TLS',
            requireTLS: normalized.encryption === 'STARTTLS',
            auth: { user, pass },
            connectionTimeout: 15000,
            greetingTimeout: 15000,
            socketTimeout: 15000,
        });
        const transport = this.transporter;
        transport.verify()
            .then(() => {
                this.ready = true;
                console.log('SMTP connection verified');
            })
            .catch((err: any) => {
                this.ready = false;
                console.warn('SMTP connection unavailable:', this.formatErrorMessage(err));
            })
            .finally(() => transport.close());
    }

    private formatErrorMessage(error: any): string {
        // SMTP diagnostics can echo AUTH payloads or recipient data; never expose them.
        if (error?.code === 'EAUTH' || error?.responseCode === 535) {
            return 'SMTP authentication failed. Check the configured username and password.';
        }
        if (error?.code === 'ETIMEDOUT') return 'SMTP connection timed out.';
        if (['ECONNECTION', 'ECONNREFUSED', 'EDNS', 'ENOTFOUND', 'ESOCKET'].includes(error?.code)) {
            return 'SMTP connection failed. Check the host, port, and encryption settings.';
        }
        if (error?.code === 'EENVELOPE') return 'SMTP rejected the sender or recipient address.';
        if (error?.code === 'EMESSAGE') return 'SMTP rejected the email content.';
        return 'SMTP delivery failed. Check the mail provider configuration.';
    }

    private getConfigurationError(smtp: { host: string; port?: number; user: string; pass: string }): string | undefined {
        if (!smtp.host?.trim() || !smtp.user?.trim() || !smtp.pass) {
            return 'SMTP is not configured: host, username and password are required.';
        }
        if (smtp.port !== undefined && (!Number.isInteger(smtp.port) || smtp.port < 1 || smtp.port > 65535)) {
            return 'SMTP port must be an integer between 1 and 65535.';
        }
        return undefined;
    }

    private getGlobalSmtpConfig(overrides?: { senderName?: string; senderEmail?: string }) {
        return {
            host: config.email.host || '',
            port: config.email.port ?? 587,
            user: config.email.user || '',
            pass: config.email.pass || '',
            senderName: overrides?.senderName || 'ZODO CRM',
            senderEmail: overrides?.senderEmail || config.email.from || config.email.user || 'no-reply@zodo.ca',
        };
    }

    /**
     * Reconfigure SMTP transport at runtime (called when tenant updates SMTP settings).
     */
    reconfigure(smtpConfig: { host: string; port: number; user: string; pass: string }): void {
        if (!nodemailer) return;
        if (smtpConfig.host && smtpConfig.user && smtpConfig.pass) {
            this._createTransport(smtpConfig.host, smtpConfig.port ?? 587, smtpConfig.user, smtpConfig.pass);
        }
    }

    /**
     * Send email using a specific SMTP config (per-tenant), falling back to default transporter.
     */
    async sendMailWithConfig(
        smtpConfig: { host: string; port: number; user: string; pass: string; encryption?: string; senderName?: string; senderEmail?: string },
        opts: {
            to: string | string[];
            cc?: string | string[];
            bcc?: string | string[];
            replyTo?: string;
            subject: string;
            html: string;
            text?: string;
            attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
        }
    ): Promise<boolean> {
        const result = await this.sendMailWithConfigDetailed(smtpConfig, opts);
        return result.sent;
    }

    async sendMailWithConfigDetailed(
        smtpConfig: { host: string; port: number; user: string; pass: string; encryption?: string; senderName?: string; senderEmail?: string },
        opts: {
            to: string | string[];
            cc?: string | string[];
            bcc?: string | string[];
            replyTo?: string;
            subject: string;
            html: string;
            text?: string;
            messageId?: string;
            attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
        }
    ): Promise<MailDeliveryResult> {
        if (!nodemailer) {
            console.warn('⚠️ Skipping email — nodemailer not available');
            return { sent: false, outcome: 'not_attempted', error: 'nodemailer is not installed' };
        }

        const configurationError = this.getConfigurationError(smtpConfig);
        if (configurationError) return { sent: false, outcome: 'not_attempted', error: configurationError };

        let transport: any;
        try {
            const normalizedConfig = normalizeSmtpTransportConfig(smtpConfig);
            const encryption = normalizedConfig.encryption;
            transport = nodemailer.createTransport({
                host: normalizedConfig.host.trim(),
                port: normalizedConfig.port || 587,
                secure: encryption === 'SSL/TLS',
                requireTLS: encryption === 'STARTTLS',
                ignoreTLS: encryption === 'NONE',
                auth: { user: normalizedConfig.user, pass: normalizedConfig.pass },
                connectionTimeout: 30000,
                greetingTimeout: 30000,
                dnsTimeout: 30000,
                socketTimeout: 30000,
                tls: {
                    servername: normalizedConfig.host,
                },
            });

            const fromName = normalizedConfig.senderName || 'ZODO CRM';
            const fromEmail = normalizedConfig.senderEmail || normalizedConfig.user;

            const info = await transport.sendMail({
                from: { name: fromName, address: fromEmail },
                to: Array.isArray(opts.to) ? opts.to.join(', ') : opts.to,
                cc: Array.isArray(opts.cc) ? opts.cc.join(', ') : opts.cc,
                bcc: Array.isArray(opts.bcc) ? opts.bcc.join(', ') : opts.bcc,
                replyTo: opts.replyTo,
                subject: opts.subject,
                html: opts.html,
                text: opts.text,
                messageId: opts.messageId,
                attachments: opts.attachments?.map((a) => ({
                    filename: a.filename,
                    content: a.content,
                    contentType: a.contentType || 'application/pdf',
                })),
            });
            // Nodemailer can resolve after accepting only some RCPT commands.
            // Its envelope covers To, Cc and Bcc, including parsed/group addresses.
            const accepted = new Set<string>(Array.isArray(info?.accepted) ? info.accepted : []);
            const rejected = Array.isArray(info?.rejected) ? info.rejected : [];
            const recipients: string[] = Array.isArray(info?.envelope?.to) ? info.envelope.to : [];
            const allAccepted = recipients.length > 0
                && Array.isArray(info?.rejected) && rejected.length === 0
                && !info?.pending?.length
                && recipients.every(recipient => accepted.has(recipient));
            const outcome = allAccepted ? 'accepted' : accepted.size > 0 ? 'partial' : rejected.length > 0 ? 'rejected' : 'unknown';
            console.log('SMTP acceptance outcome:', outcome);
            return {
                sent: allAccepted,
                outcome,
                messageId: typeof info?.messageId === 'string' ? info.messageId : undefined,
                acceptedCount: accepted.size,
                rejectedCount: rejected.length,
                ...(!allAccepted && { error: outcome === 'partial'
                    ? 'SMTP accepted only some recipients. Do not resend to all recipients; review provider records first.'
                    : outcome === 'rejected'
                        ? 'SMTP rejected the recipient addresses.'
                        : 'SMTP acceptance is unconfirmed. Check provider records before retrying to avoid duplicate emails.' }),
            };
        } catch (err: any) {
            const errorMessage = this.formatErrorMessage(err);
            const guidance = getSmtpTransportGuidance(normalizeSmtpTransportConfig(smtpConfig).port || 587);
            console.error('❌ Email send failed:', errorMessage);
            const outcome = ['EAUTH', 'EENVELOPE', 'EMESSAGE'].includes(err?.code) || err?.responseCode === 535
                ? 'rejected' : 'unknown';
            const retryWarning = outcome === 'unknown'
                ? ' SMTP acceptance is unconfirmed. Check provider records before retrying to avoid duplicate emails.' : '';
            return { sent: false, outcome, error: `${errorMessage}${/timed out/i.test(errorMessage) ? ` ${guidance}` : ''}${retryWarning}` };
        } finally {
            transport?.close();
        }
    }

    /**
     * Test SMTP connection by verifying transport without sending an email.
     * Returns { ok: true } on success, or { ok: false, error: '...' } on failure.
     */
    async testSmtpConnection(
        smtpConfig: { host: string; port: number; user: string; pass: string; encryption?: string }
    ): Promise<{ ok: boolean; error?: string }> {
        if (!nodemailer) {
            return { ok: false, error: 'nodemailer is not installed' };
        }
        const configurationError = this.getConfigurationError(smtpConfig);
        if (configurationError) return { ok: false, error: configurationError };
        let transport: any;
        try {
            const normalizedConfig = normalizeSmtpTransportConfig(smtpConfig);
            const encryption = normalizedConfig.encryption;
            transport = nodemailer.createTransport({
                host: normalizedConfig.host.trim(),
                port: normalizedConfig.port || 587,
                secure: encryption === 'SSL/TLS',
                requireTLS: encryption === 'STARTTLS',
                ignoreTLS: encryption === 'NONE',
                auth: { user: normalizedConfig.user, pass: normalizedConfig.pass },
                connectionTimeout: 15000,
                greetingTimeout: 15000,
                dnsTimeout: 10000,
                socketTimeout: 15000,
                tls: { servername: normalizedConfig.host },
            });
            await transport.verify();
            console.log('SMTP connection test passed');
            return { ok: true };
        } catch (err: any) {
            const errorMessage = this.formatErrorMessage(err);
            const guidance = getSmtpTransportGuidance(normalizeSmtpTransportConfig(smtpConfig).port || 587);
            console.warn('❌ SMTP connection test failed:', errorMessage);
            if (/timed out/i.test(errorMessage)) {
                return { ok: false, error: `${errorMessage}. ${guidance}` };
            }
            if (/authentication|535|invalid login|username|password/i.test(errorMessage)) {
                return { ok: false, error: `${errorMessage}. Tip: If you use Gmail with 2FA, you need an App Password instead of your regular password.` };
            }
            return { ok: false, error: errorMessage };
        } finally {
            transport?.close();
        }
    }

    get isReady(): boolean {
        return this.ready;
    }

    async sendMail(opts: {
        to: string | string[];
        cc?: string | string[];
        bcc?: string | string[];
        replyTo?: string;
        subject: string;
        html: string;
        text?: string;
        attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
        fromName?: string;
        fromEmail?: string;
    }): Promise<boolean> {
        const result = await this.sendGlobalMailDetailed(opts);
        return result.sent;
    }

    async sendGlobalMailDetailed(opts: {
        to: string | string[];
        cc?: string | string[];
        bcc?: string | string[];
        replyTo?: string;
        subject: string;
        html: string;
        text?: string;
        attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
        fromName?: string;
        fromEmail?: string;
    }): Promise<MailDeliveryResult> {
        const smtpConfig = this.getGlobalSmtpConfig({
            senderName: opts.fromName,
            senderEmail: opts.fromEmail,
        });

        if (!smtpConfig.host || !smtpConfig.user || !smtpConfig.pass) {
            console.warn('⚠️ Global SMTP not configured for mail delivery');
            return {
                sent: false,
                outcome: 'not_attempted',
                error: 'The global signup email service is not configured on the server.',
            };
        }

        return this.sendMailWithConfigDetailed(smtpConfig, {
            to: opts.to,
            cc: opts.cc,
            bcc: opts.bcc,
            replyTo: opts.replyTo,
            subject: opts.subject,
            html: opts.html,
            text: opts.text,
            attachments: opts.attachments,
        });
    }
}

export const mailerService = new MailerService();
