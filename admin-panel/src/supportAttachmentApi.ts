import api from './api';
import { currentCrm, currentCrmId } from './crm';

export interface SupportAttachment { name: string; url: string; size?: string; type?: string; storedName?: string }
interface AttachmentTicket { id: string; tenant?: { id?: string } | null }

function safeSegment(value: string | undefined): value is string {
  return Boolean(value && !value.startsWith('.') && !/[\\/%]/.test(value)
    && [...value].every(character => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127));
}

export function supportAttachmentPath(ticket: AttachmentTicket, attachment: SupportAttachment): string {
  let tenantId = ticket.tenant?.id;
  let storedName = attachment.storedName;
  // Older tickets may only have a URL. Read identifiers from known CRM paths,
  // but always send credentials to a URL constructed from our configuration.
  if (!storedName || (currentCrmId === 'roofing' && !tenantId)) {
    const source = new URL(attachment.url, `${currentCrm.assetBaseUrl}/`);
    if (source.origin !== new URL(currentCrm.assetBaseUrl).origin || source.username || source.password || source.search || source.hash) {
      throw new Error('Attachment details are unavailable. Please contact support.');
    }
    const parts = source.pathname.split('/').map(decodeURIComponent);
    if (parts.length === 4 && parts[1] === 'uploads') {
      if (tenantId && tenantId !== parts[2]) throw new Error('Attachment does not belong to this workspace.');
      tenantId = parts[2];
      storedName ||= parts[3];
    } else if (currentCrmId === 'sales' && parts.length === 8
      && parts.slice(0, 5).join('/') === '/api/v1/admin/support-tickets'
      && parts[5] === ticket.id && parts[6] === 'attachments') {
      storedName ||= parts[7];
    }
  }
  if (!safeSegment(storedName) || !/^[a-zA-Z0-9_-]+$/.test(ticket.id)) throw new Error('Attachment details are unavailable. Please contact support.');
  if (currentCrmId === 'sales') return `/support-tickets/${encodeURIComponent(ticket.id)}/attachments/${encodeURIComponent(storedName)}`;
  if (!tenantId || !/^[a-zA-Z0-9_-]+$/.test(tenantId)) throw new Error('Attachment workspace is unavailable. Please contact support.');
  return `${currentCrm.assetBaseUrl}/uploads/admin/${encodeURIComponent(tenantId)}/${encodeURIComponent(storedName)}`;
}

export async function getSupportAttachment(ticket: AttachmentTicket, attachment: SupportAttachment, signal: AbortSignal): Promise<Blob> {
  const response = await api.get<Blob>(supportAttachmentPath(ticket, attachment), { responseType: 'blob', timeout: 60000, signal });
  return response.data;
}
