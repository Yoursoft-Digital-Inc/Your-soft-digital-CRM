import { Router } from 'express';
import { calendarController } from './calendar.controller';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../../common/middleware/permission.middleware';
import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { createCalendarEventSchema, updateCalendarEventSchema, calendarEventQuerySchema, calendarEventIdSchema } from './calendar.validators';

// calendar.manage ("change or delete anyone's events") is enough to edit,
// complete or delete an event, without also holding calendar.update/delete.
const router = Router();
router.use(authenticate);
router.use(loadEmployee);
// Own/assigned record scope for listing and opening events.
router.use(loadDataAccess);

router.get('/', requirePermission(PERMISSIONS.CALENDAR_VIEW), validate(calendarEventQuerySchema), calendarController.getMany.bind(calendarController));
router.post('/', requirePermission(PERMISSIONS.CALENDAR_CREATE), validate(createCalendarEventSchema), calendarController.create.bind(calendarController));
router.get('/:id', requirePermission(PERMISSIONS.CALENDAR_VIEW), validate(calendarEventIdSchema), calendarController.getById.bind(calendarController));
router.put('/:id', requireAnyPermission([PERMISSIONS.CALENDAR_UPDATE, PERMISSIONS.CALENDAR_MANAGE]), validate(calendarEventIdSchema), validate(updateCalendarEventSchema), calendarController.update.bind(calendarController));
router.delete('/:id', requireAnyPermission([PERMISSIONS.CALENDAR_DELETE, PERMISSIONS.CALENDAR_MANAGE]), validate(calendarEventIdSchema), calendarController.delete.bind(calendarController));
router.patch('/:id/status', requireAnyPermission([PERMISSIONS.CALENDAR_UPDATE, PERMISSIONS.CALENDAR_MANAGE]), calendarController.updateStatus.bind(calendarController));

export default router;
