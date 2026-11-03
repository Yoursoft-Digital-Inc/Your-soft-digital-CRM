import { createOpenTrackingToken, withOpenTrackingPixel } from '../../src/modules/emails/email-open-tracking';
import { config } from '../../src/config';

describe('email open tracking', () => {
    it('creates opaque, unique URL tokens', () => {
        const first = createOpenTrackingToken();
        const second = createOpenTrackingToken();
        expect(first).toMatch(/^[a-f0-9]{64}$/);
        expect(second).not.toBe(first);
    });

    it('adds a pixel to HTML using the configured public origin', () => {
        const html = withOpenTrackingPixel('<p>Hello</p>', 'Hello', 'a'.repeat(64));
        expect(html).toContain('<p>Hello</p>');
        expect(html).toContain(`src="${new URL(config.publicApiUrl).origin}/api/v1/public/emails/open/`);
        expect(html).toContain(`${'a'.repeat(64)}.gif`);
        expect(html.match(/<img /g)).toHaveLength(1);
    });

    it('escapes text-only messages before creating tracked HTML', () => {
        const html = withOpenTrackingPixel(undefined, 'Hello <script>\n& goodbye', 'b'.repeat(64));
        expect(html).toContain('Hello &lt;script&gt;<br>&amp; goodbye');
        expect(html).not.toContain('<script>');
    });
});
