import { Prisma, CalendarEventType } from '@prisma/client';
import { CreateCalendarEventDto, UpdateCalendarEventDto, CalendarEventQueryDto } from './calendar.dto';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors/HttpErrors';
import { buildClientAccessWhere, buildLeadAccessWhere, DataAccessContext } from '../../common/access/data-access';
const calendarEventInclude = {
    attendees: {
        include: {
            employee: {
                include: {
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                            avatar: true,
                        },
                    },
                },
            },
        },
    },
    createdBy: { include: { user: { select: { firstName: true, lastName: true } } } },
};

/**
 * Own/assigned data scope for people without calendar.manage or full data access:
 * events they created, attend, or that are linked to a lead or client they can see.
 * Returns undefined when no restriction applies.
 */
export function calendarScopeFilter(
    viewer: { employeeId?: string | null; canManage?: boolean; dataAccess?: DataAccessContext } | undefined,
): Prisma.CalendarEventWhereInput | undefined {
    if (!viewer || viewer.canManage || !viewer.dataAccess || viewer.dataAccess.hasFullAccess) return undefined;
    const me = viewer.employeeId;
    const or: Prisma.CalendarEventWhereInput[] = [
        { leadId: { not: null }, lead: buildLeadAccessWhere(viewer.dataAccess) },
        { clientId: { not: null }, client: buildClientAccessWhere(viewer.dataAccess) },
    ];
    if (me) {
        or.unshift({ createdById: me }, { attendees: { some: { employeeId: me } } });
    }
    return { OR: or };
}

/**
 * Private events are visible only to their owner and attendees. Pass the
 * viewer's employee id (null when the caller has no employee record).
 */
export function privateEventFilter(viewerEmployeeId: string | null): Prisma.CalendarEventWhereInput {
    if (!viewerEmployeeId) return { isPrivate: false };
    return {
        OR: [
            { isPrivate: false },
            { createdById: viewerEmployeeId },
            { attendees: { some: { employeeId: viewerEmployeeId } } },
        ],
    };
}

export class CalendarRepository {
    async create(tenantId: string, data: CreateCalendarEventDto, createdById?: string) {
        return prisma.calendarEvent.create({
            data: {
                tenantId,
                title: data.title,
                description: data.description,
                location: data.location,
                eventType: data.eventType || 'MEETING',
                color: data.color,
                startTime: new Date(data.startTime),
                endTime: new Date(data.endTime),
                isAllDay: data.isAllDay || false,
                timezone: data.timezone || 'UTC',
                recurrence: data.recurrence || 'NONE',
                recurrenceRule: data.recurrenceRule,
                recurrenceEndDate: data.recurrenceEndDate ? new Date(data.recurrenceEndDate) : null,
                reminderMinutes: data.reminderMinutes,
                meetingLink: data.meetingLink,
                priority: data.priority || 'MEDIUM',
                isPrivate: data.isPrivate || false,
                notes: data.notes,
                category: data.category,
                clientId: data.clientId || null,
                leadId: data.leadId || null,
                createdById,
                ...(data.attendeeIds?.length && {
                    attendees: {
                        create: data.attendeeIds.map((employeeId) => ({
                            tenantId,
                            employeeId,
                        })),
                    },
                }),
            },
            include: calendarEventInclude,
        });
    }

    async findById(id: string, tenantId: string, viewerEmployeeId?: string | null, scope?: Prisma.CalendarEventWhereInput) {
        return prisma.calendarEvent.findFirst({
            where: { id, tenantId, ...(viewerEmployeeId !== undefined && privateEventFilter(viewerEmployeeId)), ...(scope && { AND: [scope] }) },
            include: calendarEventInclude,
        });
    }

    async findMany(tenantId: string, query: CalendarEventQueryDto, viewerEmployeeId?: string | null, scope?: Prisma.CalendarEventWhereInput) {
        const { page = 1, limit = 50, startDate, endDate, eventType, category, priority, sortBy = 'startTime', sortOrder = 'asc' } = query;
        const where: Prisma.CalendarEventWhereInput = {
            tenantId,
            ...(eventType && { eventType }),
            ...(category && { category }),
            ...(priority && { priority }),
            ...(startDate && { startTime: { gte: new Date(startDate) } }),
            ...(endDate && { endTime: { lte: new Date(endDate) } }),
            ...(viewerEmployeeId !== undefined && privateEventFilter(viewerEmployeeId)),
            ...(scope && { AND: [scope] }),
        };
        const [data, total] = await Promise.all([
            prisma.calendarEvent.findMany({ where, include: calendarEventInclude, orderBy: { [sortBy]: sortOrder }, skip: (page - 1) * limit, take: limit }),
            prisma.calendarEvent.count({ where }),
        ]);
        return { data, total };
    }

    async update(id: string, tenantId: string, data: UpdateCalendarEventDto) {
        // Verify tenant ownership
        const existing = await prisma.calendarEvent.findFirst({ where: { id, tenantId } });
        if (!existing) throw new NotFoundError('Calendar event not found');

        if (data.attendeeIds) {
            await prisma.calendarEventAttendee.deleteMany({ where: { eventId: id, tenantId } });
        }

        return prisma.calendarEvent.update({
            where: { id_tenantId: { id, tenantId } },
            data: {
                ...(data.title !== undefined && { title: data.title }),
                ...(data.description !== undefined && { description: data.description }),
                ...(data.location !== undefined && { location: data.location }),
                ...(data.eventType !== undefined && { eventType: data.eventType }),
                ...(data.color !== undefined && { color: data.color }),
                ...(data.startTime !== undefined && { startTime: new Date(data.startTime) }),
                ...(data.endTime !== undefined && { endTime: new Date(data.endTime) }),
                ...(data.isAllDay !== undefined && { isAllDay: data.isAllDay }),
                ...(data.timezone !== undefined && { timezone: data.timezone }),
                ...(data.recurrence !== undefined && { recurrence: data.recurrence }),
                ...(data.recurrenceRule !== undefined && { recurrenceRule: data.recurrenceRule }),
                ...(data.recurrenceEndDate !== undefined && { recurrenceEndDate: data.recurrenceEndDate ? new Date(data.recurrenceEndDate) : null }),
                ...(data.reminderMinutes !== undefined && { reminderMinutes: data.reminderMinutes }),
                ...(data.meetingLink !== undefined && { meetingLink: data.meetingLink }),
                ...(data.priority !== undefined && { priority: data.priority }),
                ...(data.isPrivate !== undefined && { isPrivate: data.isPrivate }),
                ...(data.notes !== undefined && { notes: data.notes }),
                ...(data.category !== undefined && { category: data.category }),
                ...(data.clientId !== undefined && { clientId: data.clientId || null }),
                ...(data.leadId !== undefined && { leadId: data.leadId || null }),
                ...(data.attendeeIds && {
                    attendees: {
                        create: data.attendeeIds.map((employeeId) => ({
                            tenantId,
                            employeeId,
                        })),
                    },
                }),
            },
            include: calendarEventInclude,
        });
    }

    async updateStatus(id: string, tenantId: string, status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED') {
        const existing = await prisma.calendarEvent.findFirst({ where: { id, tenantId } });
        if (!existing) throw new NotFoundError('Calendar event not found');

        return prisma.calendarEvent.update({
            where: { id_tenantId: { id, tenantId } },
            data: { status },
            include: calendarEventInclude,
        });
    }

    async delete(id: string, tenantId: string) {
        // Verify tenant ownership
        const existing = await prisma.calendarEvent.findFirst({ where: { id, tenantId } });
        if (!existing) throw new NotFoundError('Calendar event not found');

        await prisma.calendarEventAttendee.deleteMany({ where: { eventId: id, tenantId } });
        return prisma.calendarEvent.delete({ where: { id_tenantId: { id, tenantId } } });
    }
}

export const calendarRepository = new CalendarRepository();
