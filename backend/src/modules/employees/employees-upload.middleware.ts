import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { NextFunction, Request, Response } from 'express';
import { BadRequestError } from '../../common/errors/HttpErrors';

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
// No SVG: it can carry script and is served from our origin.
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dll', '.com', '.vbs',
  '.js', '.jar', '.scr', '.pif', '.hta', '.cpl', '.inf', '.reg',
]);

const storage = multer.diskStorage({
  destination: (req: Request, _file, cb) => {
    const tenantId = (req as Request & { context?: { tenantId?: string } }).context?.tenantId || 'unknown';
    const uploadDir = path.join(process.cwd(), 'uploads', tenantId, 'employees');
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname) || '.png';
    cb(null, `${uuidv4()}${extension.toLowerCase()}`);
  },
});

const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    // A 400 with the reason, not a plain Error (which the error handler turns into 500).
    cb(new BadRequestError('Only PNG, JPG or WEBP employee photos are allowed. SVG is not accepted.'));
    return;
  }

  cb(null, true);
};

export const uploadEmployeeAvatar = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_AVATAR_SIZE,
  },
}).single('avatar');

/** Identify PNG / JPEG / WEBP by their leading bytes; anything else is not an allowed image. */
export function detectImageType(header: Buffer): 'png' | 'jpeg' | 'webp' | null {
  if (header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'jpeg';
  if (header.length >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * The browser-declared MIME type is just the file name's extension, so a text
 * file renamed to .png passes multer's filter. Check the actual file content
 * and discard anything that is not really an image.
 */
export async function verifyEmployeeAvatarContent(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const file = (req as Request & { file?: Express.Multer.File }).file;
  if (!file?.path) {
    next();
    return;
  }

  try {
    const handle = await fs.promises.open(file.path, 'r');
    const header = Buffer.alloc(12);
    try {
      await handle.read(header, 0, 12, 0);
    } finally {
      await handle.close();
    }

    if (!detectImageType(header)) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      next(new BadRequestError('The uploaded file is not a PNG, JPG or WEBP image'));
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

const documentStorage = multer.diskStorage({
  destination: (req: Request, _file, cb) => {
    const tenantId = (req as Request & { context?: { tenantId?: string } }).context?.tenantId || 'unknown';
    const uploadDir = path.join(process.cwd(), 'uploads', tenantId, 'employees', 'documents');
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname) || '';
    cb(null, `${uuidv4()}${extension.toLowerCase()}`);
  },
});

const documentFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(extension)) {
    cb(new BadRequestError(`File type ${extension} is not allowed for security reasons`));
    return;
  }

  cb(null, true);
};

export const uploadEmployeeDocument = multer({
  storage: documentStorage,
  fileFilter: documentFilter,
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
  },
}).single('file');
