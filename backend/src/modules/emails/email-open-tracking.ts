import { randomBytes } from 'node:crypto';
import { config } from '../../config';

export function createOpenTrackingToken(): string {
    return randomBytes(32).toString('hex');
}

export function withOpenTrackingPixel(bodyHtml: string | undefined, bodyText: string | undefined, token: string): string {
    const base = config.publicApiUrl;
    const url = new URL(`/api/${config.app.apiVersion}/public/emails/open/${token}.gif`, base);
    const html = bodyHtml?.trim() || (bodyText || '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char] || char).replace(/\r?\n/g, '<br>');
    return `${html}<img src="${url.toString()}" width="1" height="1" alt="" style="width:1px;height:1px;border:0" />`;
}
