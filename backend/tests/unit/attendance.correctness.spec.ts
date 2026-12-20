jest.mock('../../src/config/database', () => ({ prisma: {
    timeEntry: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    employee: { count: jest.fn() }, leaveRequest: { findMany: jest.fn() }, $transaction: jest.fn(),
    tenantSettings: { findUnique: jest.fn() },
} }));
jest.mock('../../src/modules/employees/employees.repository', () => ({ employeesRepository: {} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));
jest.mock('zod', () => jest.requireActual('../../node_modules/zod'), { virtual: true });
jest.mock('@contracts/contact', () => jest.requireActual('../../../packages/contracts/contact'), { virtual: true });

import { prisma } from '../../src/config/database';
import { employeesService } from '../../src/modules/employees/employees.service';
import { validateAttendanceLocation } from '../../src/modules/employees/attendance-location';
import { attendanceLocationSyncSchema, checkInAttendanceSchema, checkOutAttendanceSchema, attendanceQuerySchema } from '../../src/modules/employees/employees.validators';
import { attendanceWallTimeToInstant } from '../../../packages/contracts/attendance-time';

const findFirst = prisma.timeEntry.findFirst as jest.Mock;
const findMany = prisma.timeEntry.findMany as jest.Mock;
const updateMany = prisma.timeEntry.updateMany as jest.Mock;
const update = prisma.timeEntry.update as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;
const now = new Date('2026-10-05T12:00:00.000Z');
const employeeId = 'employee-synthetic';
const tenantId = 'tenant-synthetic';
const prefix = '__attendance_meta__:';
const fix = { lat: 0, lng: 0, accuracy: 12, capturedAt: now.toISOString() };
const closedStatus = { isCheckedIn: false, isOnBreak: false, breakMinutes: 0, activeEntry: null };
const entry = (meta: Record<string, unknown> = {}) => ({
    id: 'entry-synthetic', employeeId, tenantId, status: 'CLOCKED_IN',
    startTime: new Date('2026-10-05T08:00:00Z'), endTime: null, duration: null,
    description: prefix + JSON.stringify(meta), notes: 'Synthetic attendance', phase: 'OFFICE',
    clockInLat: 0, clockInLng: 0, clockOutLat: null, clockOutLng: null,
    employee: { user: { firstName: 'Synthetic', lastName: 'QA', avatar: null } },
});
const savedMeta = () => JSON.parse(updateMany.mock.calls.at(-1)![0].data.description.slice(prefix.length));

beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.clearAllMocks();
    transaction.mockImplementation((fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma));
    findFirst.mockResolvedValue(null);
    updateMany.mockResolvedValue({ count: 1 });
    (prisma.tenantSettings.findUnique as jest.Mock).mockResolvedValue({ timezone: 'America/Toronto' });
    jest.spyOn(employeesService, 'getCurrentAttendanceStatus').mockResolvedValue(closedStatus);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

describe('synthetic attendance GPS validation', () => {
    it.each([
        { lat: 91 }, { lat: Number.NaN }, { lng: -181 }, { lng: Infinity },
        { accuracy: -1 }, { accuracy: 35.01 }, { accuracy: Infinity }, { accuracy: undefined },
        { capturedAt: undefined }, { capturedAt: 'not-a-date' },
        { capturedAt: '2026-10-05T11:58:59.999Z' }, { capturedAt: '2026-10-05T12:00:05.001Z' },
    ])('rejects invalid or stale check-in before creating a record: %j', async (change) => {
        await expect(employeesService.checkInAttendance(employeeId, tenantId, { ...fix, ...change }))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(prisma.timeEntry.create).not.toHaveBeenCalled();
        expect(transaction).not.toHaveBeenCalled();
    });

    it('accepts boundary coordinates and fresh timestamp offsets without substituting server time', () => {
        expect(validateAttendanceLocation({ ...fix, lat: -90, lng: 180, accuracy: 35,
            capturedAt: '2026-10-05T17:29:00+05:30' })).toMatchObject({
            lat: -90, lng: 180, capturedAt: '2026-10-05T11:59:00.000Z',
        });
    });

    it('requires a complete fix in HTTP schemas but permits location-free check-out', () => {
        for (const schema of [checkInAttendanceSchema, attendanceLocationSyncSchema]) {
            expect(schema.safeParse({ body: fix }).success).toBe(true);
            expect(schema.safeParse({ body: { ...fix, capturedAt: undefined } }).success).toBe(false);
            expect(schema.safeParse({ body: { ...fix, lat: 91 } }).success).toBe(false);
            expect(schema.safeParse({ body: { ...fix, accuracy: 36 } }).success).toBe(false);
        }
        expect(checkOutAttendanceSchema.safeParse({ body: {} }).success).toBe(true);
        expect(checkOutAttendanceSchema.safeParse({}).success).toBe(true);
        expect(checkOutAttendanceSchema.safeParse({ body: { lat: 0 } }).success).toBe(false);
        expect(checkOutAttendanceSchema.safeParse({ body: fix }).success).toBe(true);
    });

    it('uses server time for check-in and serializable isolation for duplicate prevention', async () => {
        await employeesService.checkInAttendance(employeeId, tenantId, { ...fix, capturedAt: '2026-10-05T11:59:55Z' });
        expect(transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
        expect(findFirst).toHaveBeenCalledWith({ where: { employeeId, tenantId, status: 'CLOCKED_IN' } });
        expect(prisma.timeEntry.create).toHaveBeenCalledWith({ data: expect.objectContaining({
            employeeId, tenantId, startTime: now, clockInLat: 0, clockInLng: 0,
            description: expect.stringContaining('2026-10-05T11:59:55.000Z'),
        }) });
    });

    it('rejects existing or competing check-ins with a conflict', async () => {
        findFirst.mockResolvedValue(entry());
        await expect(employeesService.checkInAttendance(employeeId, tenantId, fix)).rejects.toMatchObject({ statusCode: 409 });
        expect(prisma.timeEntry.create).not.toHaveBeenCalled();
        transaction.mockRejectedValueOnce({ code: 'P2034' });
        await expect(employeesService.checkInAttendance(employeeId, tenantId, fix)).rejects.toMatchObject({ statusCode: 409 });
    });

    it('does not silently drop partial or stale checkout coordinates', async () => {
        findFirst.mockResolvedValue(entry());
        for (const body of [{ lat: 0 }, { ...fix, capturedAt: '2026-10-04T12:00:00Z' }]) {
            await expect(employeesService.checkOutAttendance(employeeId, tenantId, body)).rejects.toMatchObject({ statusCode: 400 });
        }
        expect(updateMany).not.toHaveBeenCalled();
    });

    it('rejects inaccurate sync and never replaces a newer recorded fix with an older one', async () => {
        findFirst.mockResolvedValue(entry({ lastSeenAt: now.toISOString(), lastSeenLat: 1, lastSeenLng: 1 }));
        await expect(employeesService.syncAttendanceLocation(employeeId, tenantId, { ...fix, accuracy: 80 }))
            .rejects.toMatchObject({ statusCode: 400 });
        await employeesService.syncAttendanceLocation(employeeId, tenantId, { ...fix, capturedAt: '2026-10-05T11:59:59Z' });
        expect(updateMany).not.toHaveBeenCalled();
    });
});

describe('attendance state transitions and time accounting', () => {
    it.each([
        ['spring forward', '2026-03-08T01:30:00-05:00', '2026-03-08T03:30:00-04:00'],
        ['fall back', '2026-11-01T01:30:00-04:00', '2026-11-01T01:30:00-05:00'],
    ])('uses elapsed instants, not wall-clock differences, across %s', async (_label, start, end) => {
        findFirst.mockResolvedValue({ ...entry(), startTime: new Date(start) });
        jest.setSystemTime(new Date(end));
        await employeesService.checkOutAttendance(employeeId, tenantId, {});
        expect(updateMany.mock.calls[0][0].data.duration).toBe(60);
    });

    it('allows location-free check-out, closes the active break and keeps the last real fix', async () => {
        findFirst.mockResolvedValue(entry({ isOnBreak: true, breakStartedAt: '2026-10-05T11:45:00Z',
            breakMinutes: 10, lastSeenAt: '2026-10-05T11:40:00Z', lastSeenLat: 1, lastSeenLng: 2 }));
        await employeesService.checkOutAttendance(employeeId, tenantId, {});
        expect(updateMany.mock.calls[0][0]).toMatchObject({
            where: { employeeId, tenantId, status: 'CLOCKED_IN' },
            data: { status: 'COMPLETED', duration: 240, endTime: now, clockOutLat: null, clockOutLng: null },
        });
        expect(savedMeta()).toMatchObject({ isOnBreak: false, breakStartedAt: null, breakMinutes: 25,
            lastSeenAt: '2026-10-05T11:40:00.000Z', lastSeenLat: 1, clockOutCapturedAt: null });
    });

    it('starts and ends breaks without counting break time twice', async () => {
        findFirst.mockResolvedValue(entry({ breakMinutes: 5 }));
        await employeesService.startAttendanceBreak(employeeId, tenantId);
        expect(savedMeta()).toMatchObject({ isOnBreak: true, breakStartedAt: now.toISOString(), breakMinutes: 5 });
        findFirst.mockResolvedValue(entry(savedMeta()));
        jest.setSystemTime(new Date(now.getTime() + 15 * 60_000));
        await employeesService.endAttendanceBreak(employeeId, tenantId);
        expect(savedMeta()).toMatchObject({ isOnBreak: false, breakStartedAt: null, breakMinutes: 20 });
    });

    it('rejects duplicate break start, break end without a break, and actions without an open session', async () => {
        findFirst.mockResolvedValue(entry({ isOnBreak: true }));
        await expect(employeesService.startAttendanceBreak(employeeId, tenantId)).rejects.toMatchObject({ statusCode: 409 });
        findFirst.mockResolvedValue(entry());
        await expect(employeesService.endAttendanceBreak(employeeId, tenantId)).rejects.toMatchObject({ statusCode: 400 });
        findFirst.mockResolvedValue(null);
        for (const action of [() => employeesService.startAttendanceBreak(employeeId, tenantId),
            () => employeesService.endAttendanceBreak(employeeId, tenantId),
            () => employeesService.checkOutAttendance(employeeId, tenantId, {})]) {
            await expect(action()).rejects.toMatchObject({ statusCode: 404 });
        }
        expect(updateMany).not.toHaveBeenCalled();
    });

    it.each(['check-out', 'start-break', 'end-break', 'sync'])('rejects a concurrent %s write instead of restoring stale metadata', async action => {
        const current = entry(action === 'end-break' ? { isOnBreak: true, breakStartedAt: '2026-10-05T11:50:00Z' } : {});
        findFirst.mockResolvedValue(current);
        updateMany.mockResolvedValue({ count: 0 });
        const actions = {
            'check-out': () => employeesService.checkOutAttendance(employeeId, tenantId, {}),
            'start-break': () => employeesService.startAttendanceBreak(employeeId, tenantId),
            'end-break': () => employeesService.endAttendanceBreak(employeeId, tenantId),
            sync: () => employeesService.syncAttendanceLocation(employeeId, tenantId, fix),
        };
        await expect(actions[action as keyof typeof actions]()).rejects.toMatchObject({ statusCode: 409 });
        expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
            id: current.id, employeeId, tenantId, status: 'CLOCKED_IN', description: current.description,
        } }));
    });

    it('includes the running break when an edit closes an overnight session', async () => {
        const current = { ...entry({ isOnBreak: true, breakStartedAt: '2026-10-05T00:10:00Z', breakMinutes: 5 }),
            startTime: new Date('2026-10-04T23:00:00Z') };
        findFirst.mockResolvedValue(current);
        update.mockImplementation(async ({ data }) => ({ ...current, ...data }));
        const record = await employeesService.updateAttendanceRecord(current.id, tenantId, { endTime: '2026-10-05T01:00:00Z' });
        expect(record.breakMinutes).toBe(55);
        expect(record.workMinutes).toBe(65);
        expect(record.checkOut).toEqual(new Date('2026-10-05T01:00:00Z'));
    });

    it('groups same-tenant-day sessions across UTC midnight and rolls rounded check-in minutes into the next hour', async () => {
        const first = attendanceWallTimeToInstant('2026-10-05', '00:15', 'America/Toronto');
        const second = attendanceWallTimeToInstant('2026-10-05', '23:45', 'America/Toronto');
        findMany.mockResolvedValue([
            { ...entry(), id: 'one', startTime: first, endTime: new Date(first.getTime() + 60 * 60_000), duration: 60 },
            { ...entry(), id: 'two', startTime: second, endTime: new Date(second.getTime() + 60 * 60_000), duration: 60 },
        ]);
        (prisma.employee.count as jest.Mock).mockResolvedValue(1);
        (prisma.leaveRequest.findMany as jest.Mock).mockResolvedValue([]);
        const summary = await employeesService.getAttendanceSummary(tenantId, {
            dayFrom: '2026-10-05', dayTo: '2026-10-05',
        });
        expect(summary.halfDayCount).toBe(1);
        expect(summary.averageWorkHours).toBe(2);

        findMany.mockResolvedValue(['08:59', '09:00'].map((clock, index) => ({ ...entry(), employeeId: `employee-${index}`,
            startTime: attendanceWallTimeToInstant('2026-10-05', clock, 'America/Toronto'),
            endTime: attendanceWallTimeToInstant('2026-10-05', '17:00', 'America/Toronto'), duration: 480 })));
        expect((await employeesService.getAttendanceSummary(tenantId, {
            dayFrom: '2026-10-05', dayTo: '2026-10-05',
        })).averageCheckIn).toBe('9:00 AM');
    });

    it('counts a newly opened zero-minute session and does not label a resumed workday half-day', async () => {
        (prisma.employee.count as jest.Mock).mockResolvedValue(1);
        (prisma.leaveRequest.findMany as jest.Mock).mockResolvedValue([]);
        const query = { dayFrom: '2026-10-05', dayTo: '2026-10-05' };
        findMany.mockResolvedValue([{ ...entry(), startTime: now }]);
        const immediate = await employeesService.getAttendanceSummary(tenantId, query);
        expect(immediate.presentCount + immediate.lateCount).toBe(1);
        expect(immediate.absentCount).toBe(0);

        findMany.mockResolvedValue([
            { ...entry(), startTime: new Date(now.getTime() - 180 * 60_000), endTime: new Date(now.getTime() - 60 * 60_000), duration: 120 },
            { ...entry(), id: 'resumed', startTime: new Date(now.getTime() - 30 * 60_000) },
        ]);
        const resumed = await employeesService.getAttendanceSummary(tenantId, query);
        expect(resumed.halfDayCount).toBe(0);
        expect(resumed.presentCount + resumed.lateCount).toBe(1);
    });
});

describe('#106 one status rule for the attendance list and the summary', () => {
    it('labels every record with its day status, the same one the summary counts', async () => {
        (prisma.employee.count as jest.Mock).mockResolvedValue(1);
        (prisma.leaveRequest.findMany as jest.Mock).mockResolvedValue([]);
        const query = { dayFrom: '2026-10-05', dayTo: '2026-10-05' };
        const rows = [
            { ...entry(), id: 'done', startTime: new Date(now.getTime() - 180 * 60_000), endTime: new Date(now.getTime() - 60 * 60_000), duration: 120 },
            { ...entry(), id: 'resumed', startTime: new Date(now.getTime() - 30 * 60_000) },
        ];
        findMany.mockResolvedValue(rows);
        const records = await employeesService.getAttendance(tenantId, query);
        const summary = await employeesService.getAttendanceSummary(tenantId, query);
        expect(new Set(records.map((record) => record.status)).size).toBe(1);
        expect(records[0].status).not.toBe('half-day');
        expect(summary.halfDayCount).toBe(0);

        findMany.mockResolvedValue([{ ...rows[0], endTime: new Date(rows[0].startTime.getTime() + 60_000), duration: 1 }]);
        const [short] = await employeesService.getAttendance(tenantId, query);
        const shortSummary = await employeesService.getAttendanceSummary(tenantId, query);
        expect(short.status).toBe('half-day');
        expect(shortSummary).toMatchObject({ halfDayCount: 1, presentCount: 0 });
    });
});

describe('tenant-authoritative attendance calendar', () => {
    beforeEach(() => {
        findMany.mockResolvedValue([]);
        (prisma.leaveRequest.findMany as jest.Mock).mockResolvedValue([]);
        (prisma.employee.count as jest.Mock).mockResolvedValue(1);
    });

    it.each([
        ['America/Toronto', '2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T03:59:59.999Z'],
        ['America/Toronto', '2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T04:59:59.999Z'],
        ['Asia/Kolkata', '2026-10-05', '2026-10-04T18:30:00.000Z', '2026-10-05T18:29:59.999Z'],
        ['Pacific/Kiritimati', '2026-10-05', '2026-10-04T10:00:00.000Z', '2026-10-05T09:59:59.999Z'],
    ])('queries %s calendar day %s using tenant boundaries', async (timeZone, day, start, end) => {
        (prisma.tenantSettings.findUnique as jest.Mock).mockResolvedValue({ timezone: timeZone });
        const summary = await employeesService.getAttendanceSummary(tenantId, { dayFrom: day, dayTo: day });
        expect(summary.timeZone).toBe(timeZone);
        expect(prisma.tenantSettings.findUnique).toHaveBeenCalledWith({ where: { tenantId }, select: { timezone: true } });
        expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
            tenantId, startTime: { gte: new Date(start), lte: new Date(end) },
        } }));
    });

    it('uses tenant today, not server today, for defaults and exposes timezone without an open session', async () => {
        jest.setSystemTime(new Date('2026-10-01T02:00:00Z'));
        await employeesService.getAttendance(tenantId, {});
        expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
            tenantId, startTime: { gte: new Date('2026-09-30T04:00:00Z'), lte: new Date('2026-10-01T03:59:59.999Z') },
        } }));
        jest.mocked(employeesService.getCurrentAttendanceStatus).mockRestore();
        expect(await employeesService.getCurrentAttendanceStatus(employeeId, tenantId))
            .toMatchObject({ isCheckedIn: false, timeZone: 'America/Toronto' });
    });

    it('classifies lateness and average check-in by the tenant clock, not the process clock', async () => {
        findMany.mockResolvedValue([{ ...entry(), startTime: new Date('2026-10-05T13:14:00Z'),
            endTime: new Date('2026-10-05T21:14:00Z'), duration: 480 }]);
        const records = await employeesService.getAttendance(tenantId, { dayFrom: '2026-10-05', dayTo: '2026-10-05' });
        expect(records[0].status).toBe('present');
        expect((await employeesService.getAttendanceSummary(tenantId, { dayFrom: '2026-10-05', dayTo: '2026-10-05' })).averageCheckIn)
            .toBe('9:14 AM');
        (prisma.tenantSettings.findUnique as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
        expect((await employeesService.getAttendance('tenant-other', { dayFrom: '2026-10-05', dayTo: '2026-10-05' }))[0].status).toBe('late');
    });

    it('keeps date-only approved leave on the requested day and suppresses it when that tenant day was worked', async () => {
        const leave = { id: 'leave-synthetic', employeeId, type: 'VACATION', reason: 'Synthetic leave',
            startDate: new Date('2026-10-05T00:00:00Z'), endDate: new Date('2026-10-05T00:00:00Z'), employee: entry().employee };
        (prisma.leaveRequest.findMany as jest.Mock).mockResolvedValue([leave]);
        const query = { dayFrom: '2026-10-05', dayTo: '2026-10-05' };
        expect((await employeesService.getAttendance(tenantId, query))[0])
            .toMatchObject({ status: 'on-leave', date: new Date('2026-10-05T04:00:00Z') });
        expect(prisma.leaveRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
            startDate: { lte: new Date('2026-10-05T00:00:00Z') }, endDate: { gte: new Date('2026-10-05T00:00:00Z') },
        }) }));
        expect((await employeesService.getAttendanceSummary(tenantId, query)).onLeaveCount).toBe(1);
        findMany.mockResolvedValue([{ ...entry(), startTime: new Date('2026-10-06T02:00:00Z') }]);
        expect((await employeesService.getAttendance(tenantId, query)).map(record => record.status)).not.toContain('on-leave');
        expect((await employeesService.getAttendanceSummary(tenantId, query)).onLeaveCount).toBe(0);
    });

    it('uses deterministic UTC for missing or invalid tenant settings, never the host timezone', async () => {
        for (const settings of [null, { timezone: 'invalid/timezone' }]) {
            (prisma.tenantSettings.findUnique as jest.Mock).mockResolvedValue(settings);
            expect(await employeesService.getAttendanceTimeZone(tenantId)).toBe('UTC');
        }
    });

    it('rejects impossible or mixed calendar queries and retains explicit instant ranges', async () => {
        expect(attendanceQuerySchema.safeParse({ query: { dayFrom: '2026-02-30' } }).success).toBe(false);
        expect(attendanceQuerySchema.safeParse({ query: { dayFrom: '2026-10-05', dateFrom: now.toISOString() } }).success).toBe(false);
        await expect(employeesService.getAttendance(tenantId, { dayFrom: '2026-10-06', dayTo: '2026-10-05' }))
            .rejects.toMatchObject({ statusCode: 400 });
        await employeesService.getAttendance(tenantId, { dateFrom: now, dateTo: now });
        expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId, startTime: { gte: now, lte: now } } }));
    });
});
