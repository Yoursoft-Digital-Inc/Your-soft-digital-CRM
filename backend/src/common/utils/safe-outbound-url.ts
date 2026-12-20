import { lookup } from 'dns/promises';
import net from 'net';
import { BadRequestError } from '../errors/HttpErrors';

/**
 * Guards server-side requests to URLs that customers type in (lead-source API endpoints and similar),
 * so the server cannot be pointed at itself, the private network or cloud metadata services.
 */

function isPrivateIPv4(ip: string): boolean {
    const [a, b] = ip.split('.').map(Number);
    return (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 198 && (b === 18 || b === 19)) ||
        a >= 224
    );
}

/** Expands any IPv6 text form (compressed, with an embedded dotted IPv4 tail) into 8 numeric groups. */
function expandIPv6(ip: string): number[] | null {
    let text = ip.toLowerCase().split('%')[0];
    const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
    if (dotted) {
        const parts = dotted[1].split('.').map(Number);
        if (parts.some((p) => p > 255)) return null;
        text = text.slice(0, -dotted[1].length)
            + ((parts[0] << 8) | parts[1]).toString(16) + ':' + ((parts[2] << 8) | parts[3]).toString(16);
    }
    const halves = text.split('::');
    if (halves.length > 2) return null;
    const head = halves[0] ? halves[0].split(':') : [];
    const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
    const groups = [...head, ...Array(Math.max(fill, 0)).fill('0'), ...tail].map((g) => parseInt(g, 16));
    return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

function isPrivateIPv6(ip: string): boolean {
    const g = expandIPv6(ip);
    if (!g) return true;
    const embeddedV4 = () => `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    const firstFiveZero = g.slice(0, 5).every((x) => x === 0);
    // ::, ::1, IPv4-mapped (::ffff:a.b.c.d in any spelling) and IPv4-compatible (::a.b.c.d) addresses
    if (firstFiveZero && (g[5] === 0xffff || g[5] === 0)) {
        if (g[5] === 0 && g[6] === 0 && g[7] <= 1) return true;
        return isPrivateIPv4(embeddedV4());
    }
    // NAT64 64:ff9b::/96 also reaches the embedded IPv4 address
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPrivateIPv4(embeddedV4());
    const first = g[0];
    return (first & 0xfe00) === 0xfc00 /* fc00::/7 unique local */
        || (first & 0xffc0) === 0xfe80 /* fe80::/10 link local */
        || (first & 0xffc0) === 0xfec0 /* fec0::/10 old site local */
        || (first & 0xff00) === 0xff00 /* multicast */
        || first === 0x2001 && g[1] === 0x0db8; /* documentation */
}

export function isPrivateAddress(ip: string): boolean {
    if (net.isIPv4(ip)) return isPrivateIPv4(ip);
    if (net.isIPv6(ip)) return isPrivateIPv6(ip);
    return true;
}

/** Throws unless `rawUrl` is an http(s) URL whose host resolves only to public addresses. */
export async function assertPublicHttpUrl(rawUrl: string | null | undefined): Promise<URL> {
    if (!rawUrl) throw new BadRequestError('An API endpoint URL is required');
    let url: URL;
    try {
        url = new URL(rawUrl);
    } catch {
        throw new BadRequestError('The API endpoint is not a valid URL');
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new BadRequestError('The API endpoint must start with http:// or https://');
    }
    if (url.username || url.password) {
        throw new BadRequestError('Put credentials in the authentication settings, not in the URL');
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
        throw new BadRequestError('The API endpoint must be a public internet address');
    }
    const addresses = net.isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
    if (addresses.length === 0) {
        throw new BadRequestError('The API endpoint host could not be found');
    }
    if (addresses.some(isPrivateAddress)) {
        throw new BadRequestError('The API endpoint must be a public internet address');
    }
    return url;
}
