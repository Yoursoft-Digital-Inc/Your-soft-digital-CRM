import { Router } from 'express';
import { foldersController } from './folders.controller';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requireAnyPermission, requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { createFolderSchema, updateFolderSchema, folderQuerySchema, folderIdSchema } from './folders.validators';

const router = Router();
router.use(authenticate);
router.use(loadEmployee);

// Collection routes (before :id)
router.get('/tree', requirePermission(PERMISSIONS.FOLDERS_VIEW), foldersController.getTree.bind(foldersController));
router.get('/trash', requirePermission(PERMISSIONS.FOLDERS_VIEW), foldersController.getTrash.bind(foldersController));
// Anyone who may view files may list the folders they sit in (File Manager).
// Without folders.view the list is limited to folders holding a file the user
// can see, so folder names of other people's records are not exposed.
router.get('/', requireAnyPermission([PERMISSIONS.FOLDERS_VIEW, PERMISSIONS.FILES_VIEW]), loadDataAccess, validate(folderQuerySchema), foldersController.getMany.bind(foldersController));
router.post('/', requirePermission(PERMISSIONS.FOLDERS_CREATE), validate(createFolderSchema), foldersController.create.bind(foldersController));

// Single folder routes
router.get('/:id', requirePermission(PERMISSIONS.FOLDERS_VIEW), validate(folderIdSchema), foldersController.getById.bind(foldersController));
router.put('/:id', requirePermission(PERMISSIONS.FOLDERS_UPDATE), validate(folderIdSchema), validate(updateFolderSchema), foldersController.update.bind(foldersController));
router.delete('/:id', requirePermission(PERMISSIONS.FOLDERS_DELETE), validate(folderIdSchema), foldersController.delete.bind(foldersController));
router.put('/:id/star', requirePermission(PERMISSIONS.FOLDERS_UPDATE), validate(folderIdSchema), foldersController.toggleStar.bind(foldersController));
router.put('/:id/restore', requirePermission(PERMISSIONS.FOLDERS_UPDATE), validate(folderIdSchema), foldersController.restore.bind(foldersController));
router.delete('/:id/permanent', requirePermission(PERMISSIONS.FOLDERS_DELETE), validate(folderIdSchema), foldersController.permanentDelete.bind(foldersController));

export default router;
