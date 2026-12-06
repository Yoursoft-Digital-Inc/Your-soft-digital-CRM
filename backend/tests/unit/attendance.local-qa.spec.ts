// Opt-in PostgreSQL tests. Only the named local QA database and this suite's synthetic tenant are used.
jest.mock('../../src/config/database', () => {
    if (process.env.RUN_ATTENDANCE_LOCAL_QA !== '1') return { prisma: {} };
    const url = new URL(process.env.DATABASE_URL || '');
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/zodo_qa_20261005_audit'
        || url.port !== '5432' || !['postgresql:', 'postgres:'].includes(url.protocol)) {
        throw new Error('Attendance integration refuses a database outside named local QA');
    }
    const { PrismaClient } = jest.requireActual('../../node_modules/.prisma/client');
    return { prisma: new PrismaClient({ datasources: { db: { url: url.toString() } } }) };
});
jest.mock('../../src/modules/employees/employees.repository', () => ({ employeesRepository: {} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));

import { randomUUID } from 'crypto';
import { prisma } from '../../src/config/database';
import { employeesService } from '../../src/modules/employees/employees.service';

const describeLocal = process.env.RUN_ATTENDANCE_LOCAL_QA === '1' ? describe : describe.skip;
const fix = () => ({ lat: 0, lng: 0, accuracy: 10, capturedAt: new Date().toISOString() });
const prefix = '__attendance_meta__:';

describeLocal('attendance named-local-QA PostgreSQL concurrency', () => {
    let tenantId: string | undefined;
    let employeeId: string;
    let userId: string | undefined;
    let synchronizeReads: (() => Promise<void>) | undefined;

    beforeAll(async () => {
        const rows = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
        expect(rows[0].name).toBe('zodo_qa_20261005_audit');
        const tenant = await prisma.tenant.create({ data: { name: 'Synthetic attendance concurrency QA', slug: `attendance-qa-${randomUUID()}` } });
        tenantId = tenant.id;
        await prisma.tenantSettings.create({ data: { tenantId, timezone: 'America/Toronto' } });
        const role = await prisma.role.create({ data: { tenantId, name: 'Synthetic attendance QA' } });
        const user = await prisma.user.create({ data: { tenantId, email: `attendance-${randomUUID()}@example.invalid`,
            passwordHash: 'not-a-login-password', firstName: 'Synthetic', lastName: 'Attendance QA' } });
        userId = user.id;
        employeeId = (await prisma.employee.create({ data: { tenantId, userId, roleId: role.id } })).id;
        // Synchronize real reads, not results, so the database must arbitrate competing writes.
        prisma.$use(async (params, next) => {
            const result = await next(params);
            if (params.model === 'TimeEntry' && params.action === 'findFirst'
                && params.args.where?.employeeId === employeeId && synchronizeReads) await synchronizeReads();
            return result;
        });
    }, 30_000);

    beforeEach(async () => {
        synchronizeReads = undefined;
        await prisma.timeEntry.deleteMany({ where: { tenantId, employeeId } });
    });

    afterAll(async () => {
        try {
            if (tenantId) {
                await prisma.timeEntry.deleteMany({ where: { tenantId } });
                await prisma.employee.deleteMany({ where: { tenantId } });
                await prisma.role.deleteMany({ where: { tenantId } });
                await prisma.tenant.deleteMany({ where: { id: tenantId } });
            }
            if (userId) await prisma.user.deleteMany({ where: { id: userId } });
        } finally { await prisma.$disconnect(); }
    }, 30_000);

    function barrier() {
        let remaining = 2;
        let release: () => void;
        const ready = new Promise<void>((resolve) => { release = resolve; });
        synchronizeReads = async () => {
            if (remaining <= 0) return;
            remaining -= 1;
            if (!remaining) { synchronizeReads = undefined; release(); }
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
                await Promise.race([ready, new Promise<never>((_resolve, reject) => {
                    timer = setTimeout(() => reject(new Error('Concurrent attendance reads did not overlap')), 3000);
                })]);
            } finally { clearTimeout(timer); }
        };
    }

    function expectOneWinner(results: PromiseSettledResult<unknown>[]) {
        expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
        const rejected = results.find(result => result.status === 'rejected');
        expect(rejected).toMatchObject({ status: 'rejected', reason: { statusCode: 409 } });
    }

    it('creates only one open session when two valid check-ins read an empty state together', async () => {
        barrier();
        expectOneWinner(await Promise.allSettled([
            employeesService.checkInAttendance(employeeId, tenantId!, fix()),
            employeesService.checkInAttendance(employeeId, tenantId!, fix()),
        ]));
        expect(await prisma.timeEntry.count({ where: { employeeId, tenantId, status: 'CLOCKED_IN' } })).toBe(1);
    });

    it('allows only one break start against the same persisted metadata', async () => {
        await employeesService.checkInAttendance(employeeId, tenantId!, fix());
        barrier();
        expectOneWinner(await Promise.allSettled([
            employeesService.startAttendanceBreak(employeeId, tenantId!),
            employeesService.startAttendanceBreak(employeeId, tenantId!),
        ]));
        const saved = await prisma.timeEntry.findFirstOrThrow({ where: { employeeId, tenantId } });
        expect(JSON.parse(saved.description!.slice(prefix.length)).isOnBreak).toBe(true);
    });

    it('keeps break minutes when break end and check-out race, without reopening the session', async () => {
        const status = await employeesService.checkInAttendance(employeeId, tenantId!, fix());
        await prisma.timeEntry.update({ where: { id: status.activeEntry!.id }, data: {
            startTime: new Date(Date.now() - 60 * 60_000), description: prefix + JSON.stringify({
                isOnBreak: true, breakStartedAt: new Date(Date.now() - 10 * 60_000).toISOString(), breakMinutes: 5,
            }),
        } });
        barrier();
        const results = await Promise.allSettled([
            employeesService.endAttendanceBreak(employeeId, tenantId!),
            employeesService.checkOutAttendance(employeeId, tenantId!, {}),
        ]);
        expectOneWinner(results);
        if (results[1].status === 'rejected') await employeesService.checkOutAttendance(employeeId, tenantId!, {});
        const saved = await prisma.timeEntry.findFirstOrThrow({ where: { employeeId, tenantId } });
        expect(saved.status).toBe('COMPLETED');
        expect(JSON.parse(saved.description!.slice(prefix.length))).toMatchObject({ isOnBreak: false, breakStartedAt: null, breakMinutes: 15 });
        await expect(employeesService.endAttendanceBreak(employeeId, tenantId!)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('does not let a racing location sync restore clocked-in state after checkout', async () => {
        const status = await employeesService.checkInAttendance(employeeId, tenantId!, fix());
        await prisma.timeEntry.update({ where: { id: status.activeEntry!.id }, data: { description: prefix + JSON.stringify({ breakMinutes: 7 }) } });
        barrier();
        const results = await Promise.allSettled([
            employeesService.syncAttendanceLocation(employeeId, tenantId!, fix()),
            employeesService.checkOutAttendance(employeeId, tenantId!, {}),
        ]);
        expectOneWinner(results);
        if (results[1].status === 'rejected') await employeesService.checkOutAttendance(employeeId, tenantId!, {});
        const saved = await prisma.timeEntry.findFirstOrThrow({ where: { employeeId, tenantId } });
        expect(saved.status).toBe('COMPLETED');
        expect(JSON.parse(saved.description!.slice(prefix.length)).breakMinutes).toBe(7);
        await expect(employeesService.syncAttendanceLocation(employeeId, tenantId!, fix())).rejects.toMatchObject({ statusCode: 404 });
    });

    it('uses persisted TenantSettings timezone for a real calendar-day query across UTC midnight', async () => {
        await prisma.timeEntry.create({ data: { tenantId: tenantId!, employeeId, startTime: new Date('2026-10-06T02:00:00Z'),
            endTime: new Date('2026-10-06T03:00:00Z'), duration: 60, status: 'COMPLETED' } });
        const records = await employeesService.getAttendance(tenantId!, { dayFrom: '2026-10-05', dayTo: '2026-10-05' });
        expect(records).toHaveLength(1);
        const summary = await employeesService.getAttendanceSummary(tenantId!, { dayFrom: '2026-10-05', dayTo: '2026-10-05' });
        expect(summary).toMatchObject({ timeZone: 'America/Toronto', halfDayCount: 1, averageCheckIn: '10:00 PM' });
    });
});
