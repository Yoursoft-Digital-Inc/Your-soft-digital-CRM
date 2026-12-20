import { config } from '../../config';

/**
 * Public URL that a lead source posts to. Built from the configured public API
 * base URL (PUBLIC_API_URL, or the older API_BASE_URL). Without one, only a
 * production server falls back to the live API; local and test servers use the
 * request's own origin (or localhost), never production.
 */
export function buildLeadWebhookUrl(sourceId: string, requestOrigin?: string): string {
    const configured = process.env.PUBLIC_API_URL || process.env.API_BASE_URL;
    let base: string;
    if (configured) base = configured;
    else if (config.app.isProduction) base = config.publicApiUrl;
    else base = requestOrigin || `http://localhost:${config.app.port}`;
    return `${base.replace(/\/+$/, '').replace(/\/api(\/v\d+)?$/i, '')}/api/v1/webhooks/leads/${sourceId}`;
}
