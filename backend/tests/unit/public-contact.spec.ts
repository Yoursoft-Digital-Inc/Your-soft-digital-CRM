jest.mock('../../src/common/middleware/rateLimiter.middleware', () => ({ rateLimiter: () => (_req: unknown, _res: unknown, next: () => void) => next() }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { sendSignupEmail: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { error: jest.fn() } }));

import router from '../../src/modules/public/public-contact.routes';
import type { Request, Response, NextFunction } from 'express';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';

const routeHandler = router.stack.find(layer => layer.route?.path === '/contact')!.route!.stack.at(-1)!.handle;
const handler = (req: {body: unknown}, res: ReturnType<typeof response>, next: NextFunction) => routeHandler(req as Request, res as unknown as Response, next);
const send = tenantMailerService.sendSignupEmail as jest.Mock;
const input = { firstName: 'Local', lastName: 'Test', email: 'local@example.test', topic: 'careers', message: 'A mocked career enquiry.', consent: 'on', website: '' };
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() });

beforeEach(() => { send.mockReset(); send.mockResolvedValue({ sent: true }); });

describe('public careers and support contact delivery', () => {
  it.each(['careers', 'support'])('delivers %s through the existing mailer', async topic => {
    const res = response();
    await handler({ body: { ...input, topic } }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(202);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'support@zodo.ca', subject: expect.stringContaining(topic), text: expect.stringContaining(input.email) }));
  });
  it.each([{ consent: false }, { email: 'invalid' }, { message: 'x' }, { topic: 'unknown' }])('rejects invalid input %s without mailing', async changes => {
    const res=response();
    await handler({body:{...input,...changes}},res,jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(send).not.toHaveBeenCalled();
  });
  it('silently discards honeypot submissions', async () => {
    const res=response();
    await handler({body:{...input,website:'spam'}},res,jest.fn());
    expect(res.status).toHaveBeenCalledWith(202);
    expect(send).not.toHaveBeenCalled();
  });
  it('reports delivery failure and escapes user content', async () => {
    send.mockResolvedValue({sent:false,error:'Mock failure'});
    const res=response();
    await handler({body:{...input,message:'<script>test</script>'}},res,jest.fn());
    expect(res.status).toHaveBeenCalledWith(503);
    expect(send.mock.calls[0][0].html).toContain('&lt;script&gt;');
    expect(send.mock.calls[0][0].html).not.toContain('<script>');
  });
});
