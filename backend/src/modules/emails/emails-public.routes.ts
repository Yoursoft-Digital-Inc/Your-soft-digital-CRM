import { Router } from 'express';
import { emailsRepository } from './emails.repository';

const router = Router();
const pixel = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

router.get('/emails/open/:token.gif', (req, res) => {
    if (/^[a-f0-9]{64}$/.test(req.params.token)) {
        void emailsRepository.recordOpen(req.params.token).catch(() => undefined);
    }
    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.send(pixel);
});

export default router;
