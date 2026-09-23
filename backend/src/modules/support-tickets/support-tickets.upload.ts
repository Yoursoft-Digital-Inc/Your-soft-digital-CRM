import fs from 'fs/promises';
import type { RequestHandler } from 'express';
import { BadRequestError } from '../../common/errors/HttpErrors';
import { uploadSupportAttachments } from '../../common/middleware/multer.config';

export const supportTicketUpload: RequestHandler = (req, res, next) => {
  // Files rejected by validation/authorization must not be left in the uploads directory.
  res.once('finish', () => {
    if (res.locals.supportUploadsCommitted || res.statusCode < 400) return;
    const files = Array.isArray(req.files) ? req.files : [];
    void Promise.all(files.map(file => fs.unlink(file.path).catch(error => {
      if (error.code !== 'ENOENT') console.warn('Failed to clean up rejected support attachment');
    })));
  });
  uploadSupportAttachments(req, res, error => {
    if (error) {
      next(new BadRequestError(error.code === 'LIMIT_FILE_SIZE'
        ? 'Each attachment must be 50MB or smaller.'
        : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Attach at most 10 files.' : error.message));
      return;
    }
    next();
  });
};
