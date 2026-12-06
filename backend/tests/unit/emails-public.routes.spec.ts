import express from 'express';
import type { Server } from 'node:http';

jest.mock('../../src/modules/emails/emails.repository', () => ({
    emailsRepository: { recordOpen: jest.fn().mockResolvedValue(undefined) },
}));

import router from '../../src/modules/emails/emails-public.routes';
import { emailsRepository } from '../../src/modules/emails/emails.repository';

describe('email open pixel', () => {
    let server: Server;
    let origin: string;

    beforeAll(async () => {
        const app = express();
        app.use('/public', router);
        server = await new Promise<Server>((resolve) => {
            const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
        });
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('Missing test server port');
        origin = `http://127.0.0.1:${address.port}`;
    });

    afterAll(async () => {
        await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    });

    it('serves a non-cacheable GIF and records a valid token', async () => {
        const token = 'a'.repeat(64);
        const response = await fetch(`${origin}/public/emails/open/${token}.gif`);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('image/gif');
        expect(response.headers.get('cache-control')).toContain('no-store');
        expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
        expect(emailsRepository.recordOpen).toHaveBeenCalledWith(token);
    });

    it('does not record a malformed token', async () => {
        const response = await fetch(`${origin}/public/emails/open/invalid.gif`);
        expect(response.status).toBe(200);
        expect(emailsRepository.recordOpen).not.toHaveBeenCalled();
    });
});
