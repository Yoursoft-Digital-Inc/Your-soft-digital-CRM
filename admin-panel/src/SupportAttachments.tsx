import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { ArrowUpRight, Download, Paperclip, X } from 'lucide-react';
import { getSupportAttachment, type SupportAttachment } from './supportAttachmentApi';

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp']);
interface Props { ticket: { id: string; tenant?: { id?: string } | null }; attachments: SupportAttachment[] }

export default function SupportAttachments({ ticket, attachments }: Props) {
  const [preview, setPreview] = useState<{ name: string; url: string; type: string } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const release = () => {
    request.current?.abort();
    request.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  };
  useEffect(() => () => {
    request.current?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  const open = async (attachment: SupportAttachment) => {
    release();
    setPreview(null); setError(''); setLoading(attachment.name);
    const controller = new AbortController();
    request.current = controller;
    try {
      const blob = await getSupportAttachment(ticket, attachment, controller.signal);
      if (controller.signal.aborted) return;
      const type = blob.type.split(';')[0].toLowerCase();
      const canPreview = imageTypes.has(type);
      // Documents are download-only. Never run uploaded content as an admin-origin document.
      const url = URL.createObjectURL(canPreview ? blob : new Blob([blob], { type: 'application/octet-stream' }));
      objectUrl.current = url;
      setPreview({ name: attachment.name, url, type });
      if (!canPreview) {
        const link = document.createElement('a');
        link.href = url; link.download = attachment.name; link.click();
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
      setError(status === 404 ? 'This attachment could not be found. It may have been removed.'
        : status === 403 ? 'Your account does not have access to this attachment.'
        : 'Unable to open this attachment. Please try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(null);
    }
  };

  return <div className="support-attachments">
    {attachments.map((attachment) => <button type="button" key={`${attachment.url}-${attachment.name}`} className="support-attachment-open" aria-label={`Open ${attachment.name}`} disabled={loading === attachment.name} onClick={() => void open(attachment)}><Paperclip size={15} /><span>{attachment.name}</span><small>{loading === attachment.name ? 'Opening…' : attachment.size || 'Open'}</small><ArrowUpRight size={14} /></button>)}
    {loading && <p role="status">Opening {loading}…</p>}
    {error && <p className="support-error" role="alert">{error}</p>}
    {preview && <section className="support-attachment-preview" aria-label={`Attachment preview: ${preview.name}`}>
      <header><strong>{preview.name}</strong><a href={preview.url} download={preview.name} aria-label={`Download ${preview.name}`}><Download size={15} />Download</a><button type="button" className="support-icon-button" aria-label="Close attachment preview" onClick={() => { release(); setPreview(null); }}><X size={18} /></button></header>
      {imageTypes.has(preview.type) ? <img src={preview.url} alt={preview.name} /> : <p>Your file is ready to download.</p>}
    </section>}
  </div>;
}
