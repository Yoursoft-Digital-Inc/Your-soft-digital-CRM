import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';
import { prisma } from '../config/database';
import { ForbiddenError, NotFoundError } from '../common/errors/HttpErrors';
import { authenticate, loadEmployee } from '../common/middleware/auth.middleware';
import { tenantContext } from '../common/middleware/tenant.middleware';
import { PERMISSIONS } from '../common/constants/permissions';
import { adminAuthenticate } from '../modules/super-admin/admin.middleware';

const publicImageExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

function uploadTarget(req: Request) {
  const tenantId = req.params.tenantId;
  const parts = (req.params.filename || req.params[0] || '').split('/');
  if (!/^[a-zA-Z0-9_-]+$/.test(tenantId)
    || parts.some(part => !part || part.startsWith('.') || /[\\\x00-\x1f\x7f]/.test(part))) {
    throw new NotFoundError('Upload not found');
  }
  const relativePath = [tenantId, ...parts].join('/');
  return {
    tenantId, parts,
    publicPath: `/uploads/${relativePath}`,
    absolutePath: path.resolve(config.upload.uploadPath, tenantId, ...parts),
  };
}

async function sendUpload(
  req: Request, res: Response, next: NextFunction,
  options: { publicImage?: boolean; name?: string } = {}
) {
  const target = uploadTarget(req);
  let realPath: string;
  try {
    const realRoot = await fs.realpath(path.resolve(config.upload.uploadPath));
    realPath = await fs.realpath(target.absolutePath);
    // Uploaded files must not alias a different path, tenant, or directory through symlinks.
    if (realPath !== path.join(realRoot, target.tenantId, ...target.parts)) {
      throw new NotFoundError('Upload not found');
    }
  } catch {
    throw new NotFoundError('Upload not found');
  }
  if (!options.publicImage) {
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(options.name || target.parts[target.parts.length - 1])}"`);
  }
  res.sendFile(path.basename(realPath), { root: path.dirname(realPath), cacheControl: false, dotfiles: 'deny' }, error => {
    if (error) next(error);
  });
}

export const uploadsRouter = Router();
uploadsRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.vary('Authorization');
  next();
});

uploadsRouter.get('/admin/:tenantId/:filename', adminAuthenticate, async (req, res, next) => {
  try {
    const target = uploadTarget(req);
    const admin = await prisma.superAdmin.findFirst({
      where: { id: req.admin!.adminId, isActive: true, role: { in: ['SUPER_ADMIN', 'MANAGER'] } },
      select: { id: true },
    });
    if (!admin) throw new ForbiddenError('Support administrator access is unavailable');
    const ticket = await prisma.supportTicket.findFirst({
      where: { tenantId: target.tenantId, deletedAt: null, attachments: { array_contains: [{ storedName: target.parts[0] }] } },
      select: { id: true },
    });
    if (!ticket) throw new NotFoundError('Upload not found');
    await sendUpload(req, res, next);
  } catch (error) { next(error); }
});

uploadsRouter.get('/:tenantId/*', async (req, res, next) => {
  try {
    const target = uploadTarget(req);
    const [directory, filename] = target.parts;
    if (target.parts.length === 2 && publicImageExtensions.has(path.extname(filename).toLowerCase())) {
      // Public exceptions are exact, currently registered display images, never whole directories.
      const image = directory === 'settings'
        ? await prisma.tenant.findFirst({
          where: { id: target.tenantId, logo: target.publicPath, status: { in: ['ACTIVE', 'TRIAL'] } },
          select: { id: true },
        })
        : directory === 'employees'
          ? await prisma.employee.findFirst({
            where: { tenantId: target.tenantId, isActive: true,
              user: { avatar: target.publicPath, status: 'ACTIVE' },
              tenant: { status: { in: ['ACTIVE', 'TRIAL'] } } },
            select: { id: true },
          }) : null;
      if (image) {
        await sendUpload(req, res, next, { publicImage: true });
        return;
      }
    }
    next();
  } catch (error) { next(error); }
}, authenticate, tenantContext, loadEmployee, async (req, res, next) => {
  try {
    const target = uploadTarget(req);
    const role = req.employee?.role as (NonNullable<Request['employee']>['role'] & { tenantId?: string }) | undefined;
    if (target.tenantId !== req.context.tenantId
      || req.employee?.tenantId !== req.context.tenantId
      || req.employee?.userId !== req.user?.userId
      || role?.tenantId !== req.context.tenantId) {
      throw new ForbiddenError('You do not have access to this upload');
    }
    const permissions = req.permissions || [];
    if (target.parts.length === 1) {
      const ticket = await prisma.supportTicket.findFirst({
        where: { tenantId: target.tenantId, attachments: { array_contains: [{ storedName: target.parts[0] }] } },
        select: { id: true, requesterUserId: true, requesterEmail: true, deletedAt: true },
      });
      if (ticket) {
        const ownsTicket = ticket.requesterUserId === req.user?.userId
          || Boolean(req.user?.email && ticket.requesterEmail.toLowerCase() === req.user.email.trim().toLowerCase());
        if (ticket.deletedAt || !ownsTicket || !permissions.includes(PERMISSIONS.SUPPORT_VIEW)) {
          throw new NotFoundError('Upload not found');
        }
        await sendUpload(req, res, next);
        return;
      }
    }
    if (target.parts[0] === 'employees' && target.parts[1] === 'documents') {
      const document = await prisma.employeeDocument.findFirst({
        where: { tenantId: target.tenantId, fileUrl: target.publicPath },
        select: { employeeId: true, name: true },
      });
      if (!document || (document.employeeId !== req.employee?.id && !permissions.includes(PERMISSIONS.EMPLOYEES_VIEW))) {
        throw new NotFoundError('Upload not found');
      }
      await sendUpload(req, res, next, { name: document.name });
      return;
    }
    if (permissions.includes(PERMISSIONS.FILES_VIEW)) {
      const relativePath = path.relative(process.cwd(), target.absolutePath);
      const file = await prisma.file.findFirst({
        where: { tenantId: target.tenantId, deletedAt: null,
          path: { in: [target.absolutePath, relativePath, `.${path.sep}${relativePath}`] } },
        select: { id: true, originalName: true },
      });
      if (file) {
        await sendUpload(req, res, next, { name: file.originalName });
        return;
      }
    }
    throw new NotFoundError('Upload not found');
  } catch (error) { next(error); }
});
