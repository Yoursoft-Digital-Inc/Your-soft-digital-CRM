import { employeesRepository } from './employees.repository';
import { validateAttendanceLocation } from './attendance-location';
import {
    addAttendanceDays, attendanceDateKey, attendanceDayStart, attendanceDayEnd,
    attendanceMinutesSinceMidnight, attendanceTimeZone, isAttendanceWeekend,
} from '../../../../packages/contracts/attendance-time';
import {
    CreateEmployeeDto,
    UpdateEmployeeDto,
    EmployeeQueryDto,
    CreateDepartmentDto,
    UpdateDepartmentDto,
    DepartmentConfigDto,
    DepartmentResponseDto,
    AttendanceQueryDto,
    AttendanceRecordDto,
    AttendanceSummaryDto,
    AttendanceCurrentStatusDto,
    AttendanceCheckInDto,
    AttendanceCheckOutDto,
    AttendanceLocationSyncDto,
    UpdateAttendanceRecordDto,
    LeaveRequestDto,
    CreateLeaveRequestDto,
    ReviewLeaveRequestDto,
    toEmployeeResponseDto,
    buildEmployeeProfileData,
} from './employees.dto';
import { NotFoundError, ConflictError, BadRequestError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { activityLogger } from '../../common/services/activity-logger.service';
import { eventBus } from '../../common/events/event-bus';
import { prisma } from '../../config/database';
import { hashPassword } from '../../common/utils/password';
import { SYSTEM_ROLES } from '../../common/constants/roles';
import { v4 as uuidv4 } from 'uuid';

type EmployeeDepartmentRow = {
    id: string;
    department: string | null;
    position: string | null;
    hireDate: Date | null;
    createdAt: Date;
    user: {
        firstName: string;
        lastName: string;
        avatar: string | null;
    };
};

type AttendanceTimeEntryRow = {
    id: string;
    startTime: Date;
    endTime: Date | null;
    duration: number | null;
    clockInLat: number | null;
    clockInLng: number | null;
    clockOutLat: number | null;
    clockOutLng: number | null;
    phase: string | null;
    notes: string | null;
    description: string | null;
    status: string;
    employeeId: string;
    employee: {
        user: {
            firstName: string;
            lastName: string;
            avatar: string | null;
        };
    };
};

type AttendanceMeta = {
    isOnBreak?: boolean;
    breakStartedAt?: string | null;
    breakMinutes?: number;
    text?: string | null;
    clockInAccuracy?: number | null;
    clockOutAccuracy?: number | null;
    clockInCapturedAt?: string | null;
    clockOutCapturedAt?: string | null;
    lastSeenLat?: number | null;
    lastSeenLng?: number | null;
    lastSeenAccuracy?: number | null;
    lastSeenAt?: string | null;
};

type DailyAttendanceAggregate = {
    employeeId: string;
    dayKey: string;
    checkIn: Date;
    workedMinutes: number;
    totalBreakMinutes: number;
    hasCompletedEntry: boolean;
    hasActiveEntry: boolean;
};

type LeaveRequestRow = {
    id: string;
    type: 'VACATION' | 'SICK' | 'PERSONAL' | 'UNPAID';
    startDate: Date;
    endDate: Date;
    reason: string | null;
    status: string;
    reviewNote: string | null;
    createdAt: Date;
    updatedAt: Date;
    employeeId: string;
    employee: {
        department: string | null;
        position: string | null;
        user: {
            firstName: string;
            lastName: string;
            avatar: string | null;
        };
    };
    reviewedBy: {
        user: {
            firstName: string;
            lastName: string;
        };
    } | null;
};

type AttendanceLeaveRequestRow = {
    id: string;
    type: LeaveRequestRow['type'];
    startDate: Date;
    endDate: Date;
    reason: string | null;
    employeeId: string;
    employee: {
        department: string | null;
        position: string | null;
        user: {
            firstName: string;
            lastName: string;
            avatar: string | null;
        };
    };
};

const DEPARTMENTS_SETTINGS_KEY = 'employeeDepartments';
const DEFAULT_DEPARTMENT_COLORS = ['#22D3EE', '#8B5CF6', '#F59E0B', '#EC4899', '#10B981', '#3B82F6', '#EF4444', '#FBBF24'];
const ATTENDANCE_META_PREFIX = '__attendance_meta__:';
const LATE_THRESHOLD_MINUTES = 9 * 60 + 15;
const HALF_DAY_MINUTES = 4 * 60;
const FULL_DAY_MINUTES = 8 * 60;

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
}

function normalizeDepartmentValue(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildDepartmentCode(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    const initials = words
        .map((word) => word.replace(/[^a-z0-9]/gi, '').charAt(0))
        .join('')
        .toUpperCase();

    if (initials.length >= 2) {
        return initials.slice(0, 5);
    }

    const compact = name.replace(/[^a-z0-9]/gi, '').toUpperCase();
    return (compact || 'DEPT').slice(0, 5);
}

function buildSyntheticDepartmentId(name: string): string {
    const slug = normalizeDepartmentValue(name).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return `derived-${slug || 'department'}`;
}

function pickDepartmentColor(name: string): string {
    const hash = [...normalizeDepartmentValue(name)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return DEFAULT_DEPARTMENT_COLORS[hash % DEFAULT_DEPARTMENT_COLORS.length];
}

function isManagerLike(position?: string | null): boolean {
    return /manager|lead|head|director/i.test(position || '');
}

function coerceBudget(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}

function coerceDepartmentConfig(value: unknown): DepartmentConfigDto | null {
    const record = asRecord(value);
    const name = typeof record.name === 'string' ? record.name.trim() : '';

    if (!name) {
        return null;
    }

    const code = typeof record.code === 'string' && record.code.trim()
        ? record.code.trim().toUpperCase()
        : buildDepartmentCode(name);
    const description = typeof record.description === 'string' && record.description.trim()
        ? record.description.trim()
        : `${name} department`;
    const createdAt = typeof record.createdAt === 'string' && !Number.isNaN(Date.parse(record.createdAt))
        ? record.createdAt
        : new Date().toISOString();

    return {
        id: typeof record.id === 'string' && record.id.trim() ? record.id.trim() : buildSyntheticDepartmentId(name),
        name,
        code,
        description,
        headId: typeof record.headId === 'string' && record.headId.trim() ? record.headId.trim() : null,
        budget: coerceBudget(record.budget),
        color: typeof record.color === 'string' && record.color.trim() ? record.color.trim() : pickDepartmentColor(name),
        createdAt,
        isActive: typeof record.isActive === 'boolean' ? record.isActive : true,
    };
}

function normalizeDate(value?: Date | string | null): Date | null {
    if (!value) {
        return null;
    }

    const nextValue = value instanceof Date ? value : new Date(value);
    return Number.isNaN(nextValue.getTime()) ? null : nextValue;
}

function normalizeFiniteNumber(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeIsoDateString(value: unknown): string | null {
    const normalized = normalizeDate(value instanceof Date ? value : typeof value === 'string' ? value : null);
    return normalized ? normalized.toISOString() : null;
}

function roundHours(minutes: number): number {
    return Math.round((Math.max(0, minutes) / 60) * 10) / 10;
}

function formatAverageCheckIn(minutes: number): string {
    const roundedMinutes = Math.round(minutes) % (24 * 60);
    const hours24 = Math.floor(roundedMinutes / 60);
    const mins = roundedMinutes % 60;
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 || 12;
    return `${hours12}:${String(mins).padStart(2, '0')} ${period}`;
}

function overlapsRange(
    rangeStart: Date,
    rangeEnd: Date,
    itemStart: Date,
    itemEnd: Date,
): boolean {
    return itemStart <= rangeEnd && itemEnd >= rangeStart;
}

function parseAttendanceMeta(description?: string | null): AttendanceMeta {
    if (!description || !description.startsWith(ATTENDANCE_META_PREFIX)) {
        return {
            breakMinutes: 0,
            text: description || null,
        };
    }

    try {
        const parsed = JSON.parse(description.slice(ATTENDANCE_META_PREFIX.length)) as AttendanceMeta;
        return {
            isOnBreak: parsed.isOnBreak === true,
            breakStartedAt: typeof parsed.breakStartedAt === 'string' ? parsed.breakStartedAt : null,
            breakMinutes: typeof parsed.breakMinutes === 'number' && Number.isFinite(parsed.breakMinutes)
                ? Math.max(0, parsed.breakMinutes)
                : 0,
            text: typeof parsed.text === 'string' ? parsed.text : null,
            clockInAccuracy: normalizeFiniteNumber(parsed.clockInAccuracy),
            clockOutAccuracy: normalizeFiniteNumber(parsed.clockOutAccuracy),
            clockInCapturedAt: normalizeIsoDateString(parsed.clockInCapturedAt),
            clockOutCapturedAt: normalizeIsoDateString(parsed.clockOutCapturedAt),
            lastSeenLat: normalizeFiniteNumber(parsed.lastSeenLat),
            lastSeenLng: normalizeFiniteNumber(parsed.lastSeenLng),
            lastSeenAccuracy: normalizeFiniteNumber(parsed.lastSeenAccuracy),
            lastSeenAt: normalizeIsoDateString(parsed.lastSeenAt),
        };
    } catch {
        return {
            breakMinutes: 0,
            text: description,
        };
    }
}

function serializeAttendanceMeta(meta: AttendanceMeta): string | null {
    const normalized: AttendanceMeta = {
        isOnBreak: meta.isOnBreak === true,
        breakStartedAt: meta.breakStartedAt || null,
        breakMinutes: typeof meta.breakMinutes === 'number' && Number.isFinite(meta.breakMinutes)
            ? Math.max(0, Math.round(meta.breakMinutes))
            : 0,
        text: meta.text?.trim() || null,
        clockInAccuracy: normalizeFiniteNumber(meta.clockInAccuracy),
        clockOutAccuracy: normalizeFiniteNumber(meta.clockOutAccuracy),
        clockInCapturedAt: normalizeIsoDateString(meta.clockInCapturedAt),
        clockOutCapturedAt: normalizeIsoDateString(meta.clockOutCapturedAt),
        lastSeenLat: normalizeFiniteNumber(meta.lastSeenLat),
        lastSeenLng: normalizeFiniteNumber(meta.lastSeenLng),
        lastSeenAccuracy: normalizeFiniteNumber(meta.lastSeenAccuracy),
        lastSeenAt: normalizeIsoDateString(meta.lastSeenAt),
    };

    return `${ATTENDANCE_META_PREFIX}${JSON.stringify(normalized)}`;
}

function getBreakMinutes(meta: AttendanceMeta, now: Date = new Date()): number {
    const savedBreakMinutes = typeof meta.breakMinutes === 'number' && Number.isFinite(meta.breakMinutes)
        ? Math.max(0, meta.breakMinutes)
        : 0;

    if (!meta.isOnBreak || !meta.breakStartedAt) {
        return savedBreakMinutes;
    }

    const breakStartedAt = normalizeDate(meta.breakStartedAt);
    if (!breakStartedAt) {
        return savedBreakMinutes;
    }

    const activeBreakMinutes = Math.max(0, Math.round((now.getTime() - breakStartedAt.getTime()) / 60000));
    return savedBreakMinutes + activeBreakMinutes;
}

function getRawDurationMinutes(entry: AttendanceTimeEntryRow, now: Date = new Date()): number {
    if (typeof entry.duration === 'number' && Number.isFinite(entry.duration)) {
        return Math.max(0, entry.duration);
    }

    const endTime = entry.endTime || now;
    return Math.max(0, Math.round((endTime.getTime() - entry.startTime.getTime()) / 60000));
}

function getEffectiveDurationMinutes(entry: AttendanceTimeEntryRow, meta: AttendanceMeta, now: Date = new Date()): number {
    return Math.max(0, getRawDurationMinutes(entry, now) - getBreakMinutes(meta, now));
}

function getAttendanceStatus(
    checkIn: Date,
    workedMinutes: number,
    hasCompletedEntry: boolean,
    timeZone: string,
): AttendanceRecordDto['status'] {
    if (hasCompletedEntry && workedMinutes > 0 && workedMinutes < HALF_DAY_MINUTES) {
        return 'half-day';
    }

    if (attendanceMinutesSinceMidnight(checkIn, timeZone) > LATE_THRESHOLD_MINUTES) {
        return 'late';
    }

    return 'present';
}

/**
 * The one status rule for a day of attendance (#106): the attendance list and
 * the monthly summary both classify a day from all of its entries together.
 */
function getDayAttendanceStatus(
    day: { checkIn: Date; workedMinutes: number; hasCompletedEntry: boolean; hasActiveEntry: boolean },
    timeZone: string,
): AttendanceRecordDto['status'] {
    return getAttendanceStatus(day.checkIn, day.workedMinutes, day.hasCompletedEntry && !day.hasActiveEntry, timeZone);
}

function mapTimeEntryToAttendanceRecord(entry: AttendanceTimeEntryRow, timeZone: string): AttendanceRecordDto {
    const meta = parseAttendanceMeta(entry.description);
    const workedMinutes = getEffectiveDurationMinutes(entry, meta);
    const workHours = roundHours(workedMinutes);

    return {
        id: entry.id,
        employeeId: entry.employeeId,
        employeeName: `${entry.employee.user.firstName} ${entry.employee.user.lastName}`.trim(),
        employeeAvatar: entry.employee.user.avatar,
        date: entry.startTime,
        checkIn: entry.startTime,
        checkOut: entry.endTime || undefined,
        status: getAttendanceStatus(entry.startTime, workedMinutes, Boolean(entry.endTime), timeZone),
        workHours,
        workMinutes: workedMinutes,
        overtime: roundHours(Math.max(0, workedMinutes - FULL_DAY_MINUTES)),
        overtimeMinutes: Math.max(0, workedMinutes - FULL_DAY_MINUTES),
        notes: entry.notes,
        location: isRemoteAttendance(entry.phase) ? 'Remote' : 'Office',
        isRemote: isRemoteAttendance(entry.phase),
        breakMinutes: getBreakMinutes(meta),
        clockInLat: entry.clockInLat,
        clockInLng: entry.clockInLng,
        clockOutLat: entry.clockOutLat,
        clockOutLng: entry.clockOutLng,
        clockInAccuracy: meta.clockInAccuracy ?? null,
        clockOutAccuracy: meta.clockOutAccuracy ?? null,
        clockInCapturedAt: normalizeDate(meta.clockInCapturedAt),
        clockOutCapturedAt: normalizeDate(meta.clockOutCapturedAt),
        lastSeenLat: meta.lastSeenLat ?? null,
        lastSeenLng: meta.lastSeenLng ?? null,
        lastSeenAccuracy: meta.lastSeenAccuracy ?? null,
        lastSeenAt: normalizeDate(meta.lastSeenAt),
    };
}

function isRemoteAttendance(phase?: string | null): boolean {
    return phase?.trim().toUpperCase() === 'REMOTE';
}

function mapLeaveTypeToDto(value: LeaveRequestRow['type']): LeaveRequestDto['leaveType'] {
    switch (value) {
        case 'VACATION':
            return 'annual';
        case 'SICK':
            return 'sick';
        case 'UNPAID':
            return 'unpaid';
        case 'PERSONAL':
        default:
            return 'personal';
    }
}

function mapLeaveTypeToPrisma(value: CreateLeaveRequestDto['leaveType']): LeaveRequestRow['type'] {
    switch (value) {
        case 'annual':
            return 'VACATION';
        case 'sick':
            return 'SICK';
        case 'unpaid':
            return 'UNPAID';
        case 'personal':
        default:
            return 'PERSONAL';
    }
}

function mapLeaveStatusToDto(value: string): LeaveRequestDto['status'] {
    switch (value.trim().toUpperCase()) {
        case 'APPROVED':
            return 'approved';
        case 'REJECTED':
            return 'rejected';
        case 'PENDING':
        default:
            return 'pending';
    }
}

export class EmployeesService {
    async create(tenantId: string, data: CreateEmployeeDto) {
        const emp = await employeesRepository.create(tenantId, data);
        const dto = toEmployeeResponseDto(emp);
        const employeeName = `${emp.user.firstName} ${emp.user.lastName}`.trim();

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: dto.id,
            action: 'CREATE', module: 'employees',
            description: `Created employee "${employeeName}"`,
            metadata: { position: (emp as any).position, department: (emp as any).department },
        });

        eventBus.emit('employee.created', {
            tenantId,
            employeeId: dto.id,
            employeeName,
            department: (emp as any).department || undefined,
        });

        return dto;
    }

    /**
     * Create portal access for an employee (User + Employee in same tenant).
     * CRM admin calls this to give crew members login credentials.
     */
    async createPortalAccess(tenantId: string, data: {
        email: string;
        password: string;
        firstName: string;
        lastName: string;
        phone?: string | null;
        position?: string;
        department?: string;
        hireDate?: string | Date | null;
        salary?: number | null;
        employmentStatus?: string | null;
        employmentType?: string | null;
        skills?: string[] | null;
        address?: {
            street?: string | null;
            city?: string | null;
            state?: string | null;
            zipCode?: string | null;
            country?: string | null;
        } | null;
        emergencyContact?: {
            name?: string | null;
            relationship?: string | null;
            phone?: string | null;
        } | null;
    }) {
        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email: data.email.toLowerCase() },
        });

        if (existingUser) {
            throw new ConflictError(
                'An account with this email already exists',
                ErrorCodes.USER_ALREADY_EXISTS
            );
        }

        const staffRole = await this.findCrewRole(tenantId);
        if (!staffRole) {
            throw new BadRequestError('No crew role exists for this company. Create a Staff or Employee role first.');
        }

        const passwordHash = await hashPassword(data.password);

        // Create User + Employee in a transaction
        const result = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    email: data.email.toLowerCase(),
                    passwordHash,
                    firstName: data.firstName,
                    lastName: data.lastName,
                    phone: data.phone || null,
                    status: 'ACTIVE',
                    emailVerified: true,
                    tenant: { connect: { id: tenantId } },
                },
            });

            const employee = await tx.employee.create({
                data: {
                    user: { connect: { id: user.id } },
                    tenant: { connect: { id: tenantId } },
                    role: { connect: { id: staffRole.id } },
                    position: data.position || 'Crew Member',
                    department: data.department || null,
                    hireDate: data.hireDate ? new Date(data.hireDate) : null,
                    employmentStatus: data.employmentStatus || 'active',
                    employmentType: data.employmentType || 'full-time',
                    salary: data.salary ?? null,
                    profileData: buildEmployeeProfileData({
                        skills: data.skills,
                        address: data.address,
                        emergencyContact: data.emergencyContact,
                    }),
                    isActive: data.employmentStatus !== 'inactive',
                },
                include: {
                    user: { select: { email: true, firstName: true, lastName: true } },
                    role: { select: { name: true } },
                },
            });

            return { user, employee };
        });

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: result.employee.id,
            action: 'CREATE', module: 'employees',
            description: `Created crew portal access for ${data.firstName} ${data.lastName} (${data.email})`,
            metadata: { portalEmail: data.email },
        });

        return {
            success: true,
            message: `Portal access created for ${data.email}`,
            employee: {
                id: result.employee.id,
                userId: result.user.id,
                email: result.user.email,
                firstName: result.user.firstName,
                lastName: result.user.lastName,
                role: result.employee.role?.name,
            },
        };
    }

    /**
     * Role for new crew portal accounts. Newer companies have a "Staff" role;
     * older ones only have the built-in "Employee" role or a custom default role.
     */
    async findCrewRole(tenantId: string) {
        const roles = await prisma.role.findMany({
            where: { tenantId },
            select: { id: true, name: true, isDefault: true },
        });
        const byName = (name: string) => roles.find((role) => role.name.toLowerCase() === name.toLowerCase());
        const privileged = new Set<string>([SYSTEM_ROLES.OWNER, SYSTEM_ROLES.ADMIN].map((name) => name.toLowerCase()));

        return byName('Staff')
            || byName(SYSTEM_ROLES.EMPLOYEE)
            || roles.find((role) => role.isDefault && !privileged.has(role.name.toLowerCase()))
            || null;
    }

    async getDepartments(tenantId: string): Promise<DepartmentResponseDto[]> {
        const { settings, employees } = await this.getDepartmentContext(tenantId);
        return this.buildDepartmentResponses(settings, employees);
    }

    async createDepartment(tenantId: string, data: CreateDepartmentDto): Promise<DepartmentResponseDto> {
        const { settings, employees } = await this.getDepartmentContext(tenantId);
        const currentDepartments = this.buildDepartmentResponses(settings, employees);

        if (data.headId && !employees.some((employee) => employee.id === data.headId)) {
            throw new BadRequestError('Department head not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
        }

        this.assertDepartmentUniqueness(currentDepartments, data.name, data.code);

        const storedDepartments = this.getStoredDepartmentConfigs(settings);
        const nextDepartment: DepartmentConfigDto = {
            id: `dept-${uuidv4()}`,
            name: data.name.trim(),
            code: data.code.trim().toUpperCase(),
            description: data.description.trim(),
            headId: data.headId || null,
            budget: data.budget,
            color: data.color.trim(),
            createdAt: new Date().toISOString(),
            isActive: data.isActive ?? true,
        };

        await this.saveDepartmentConfigs(tenantId, settings, [...storedDepartments, nextDepartment]);

        activityLogger.log({
            tenantId,
            entityType: 'Department',
            entityId: nextDepartment.id,
            action: 'CREATE',
            module: 'employees',
            description: `Created department "${nextDepartment.name}"`,
        });

        const departments = await this.getDepartments(tenantId);
        const created = departments.find((department) => department.id === nextDepartment.id);
        if (!created) {
            throw new NotFoundError('Department not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        return created;
    }

    async updateDepartment(departmentId: string, tenantId: string, data: UpdateDepartmentDto): Promise<DepartmentResponseDto> {
        const { settings, employees } = await this.getDepartmentContext(tenantId);
        const currentDepartments = this.buildDepartmentResponses(settings, employees);
        const existingDepartment = currentDepartments.find((department) => department.id === departmentId);

        if (!existingDepartment) {
            throw new NotFoundError('Department not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        if (data.headId && !employees.some((employee) => employee.id === data.headId)) {
            throw new BadRequestError('Department head not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
        }

        const nextName = data.name?.trim() || existingDepartment.name;
        const nextCode = data.code?.trim().toUpperCase() || existingDepartment.code;
        this.assertDepartmentUniqueness(currentDepartments, nextName, nextCode, departmentId);

        const storedDepartments = this.getStoredDepartmentConfigs(settings);
        const storedIndex = storedDepartments.findIndex((department) => department.id === departmentId);
        const nextDepartment: DepartmentConfigDto = {
            id: departmentId,
            name: nextName,
            code: nextCode,
            description: data.description?.trim() || existingDepartment.description,
            headId: data.headId !== undefined ? (data.headId || null) : (existingDepartment.headId || null),
            budget: data.budget ?? existingDepartment.budget,
            color: data.color?.trim() || existingDepartment.color,
            createdAt: existingDepartment.createdAt.toISOString(),
            isActive: data.isActive ?? existingDepartment.isActive,
        };
        const renamed = normalizeDepartmentValue(existingDepartment.name) !== normalizeDepartmentValue(nextName);

        await prisma.$transaction(async (tx) => {
            if (renamed) {
                await tx.employee.updateMany({
                    where: {
                        tenantId,
                        department: {
                            equals: existingDepartment.name,
                            mode: 'insensitive',
                        },
                    },
                    data: {
                        department: nextName,
                    },
                });
            }

            const nextStoredDepartments = [...storedDepartments];
            if (storedIndex >= 0) {
                nextStoredDepartments[storedIndex] = nextDepartment;
            } else {
                nextStoredDepartments.push(nextDepartment);
            }

            await tx.tenant.update({
                where: { id: tenantId },
                data: {
                    settings: {
                        ...settings,
                        [DEPARTMENTS_SETTINGS_KEY]: nextStoredDepartments,
                    } as any,
                },
            });
        });

        activityLogger.log({
            tenantId,
            entityType: 'Department',
            entityId: departmentId,
            action: 'UPDATE',
            module: 'employees',
            description: `Updated department "${existingDepartment.name}"`,
            metadata: { updatedFields: Object.keys(data) },
        });

        const departments = await this.getDepartments(tenantId);
        const updated = departments.find((department) => department.id === departmentId);
        if (!updated) {
            throw new NotFoundError('Department not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        return updated;
    }

    async deleteDepartment(departmentId: string, tenantId: string): Promise<void> {
        const { settings, employees } = await this.getDepartmentContext(tenantId);
        const currentDepartments = this.buildDepartmentResponses(settings, employees);
        const existingDepartment = currentDepartments.find((department) => department.id === departmentId);

        if (!existingDepartment) {
            throw new NotFoundError('Department not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        if (existingDepartment.employeeCount > 0) {
            throw new BadRequestError(`Cannot delete ${existingDepartment.name}. It still has active employees.`);
        }

        const storedDepartments = this.getStoredDepartmentConfigs(settings);
        const nextStoredDepartments = storedDepartments.filter((department) => department.id !== departmentId);

        await this.saveDepartmentConfigs(tenantId, settings, nextStoredDepartments);

        activityLogger.log({
            tenantId,
            entityType: 'Department',
            entityId: departmentId,
            action: 'DELETE',
            module: 'employees',
            description: `Deleted department "${existingDepartment.name}"`,
        });
    }

    async getById(id: string, tenantId: string) {
        const emp = await employeesRepository.findById(id, tenantId);
        if (!emp) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
        return toEmployeeResponseDto(emp);
    }

    async getMany(tenantId: string, query: EmployeeQueryDto) {
        const { data, total } = await employeesRepository.findMany(tenantId, query);
        const page = query.page || 1, limit = query.limit || 20;
        return {
            data: data.map(toEmployeeResponseDto),
            meta: { page, limit, total, totalPages: Math.ceil(total / limit), hasNextPage: page < Math.ceil(total / limit), hasPrevPage: page > 1 },
        };
    }

    async update(id: string, tenantId: string, data: UpdateEmployeeDto) {
        const existing = await employeesRepository.findById(id, tenantId);
        if (!existing) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);

        if (data.email && data.email.toLowerCase() !== existing.user.email.toLowerCase()) {
            const matchingUser = await prisma.user.findUnique({
                where: { email: data.email.toLowerCase() },
                select: { id: true },
            });

            if (matchingUser && matchingUser.id !== existing.userId) {
                throw new ConflictError(
                    'An account with this email already exists',
                    ErrorCodes.USER_ALREADY_EXISTS,
                );
            }
        }

        const emp = await employeesRepository.update(id, tenantId, data);
        const dto = toEmployeeResponseDto(emp);
        const employeeName = `${emp.user.firstName} ${emp.user.lastName}`.trim();

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: dto.id,
            action: 'UPDATE', module: 'employees',
            description: `Updated employee "${employeeName}"`,
            metadata: { updatedFields: Object.keys(data) },
        });

        return dto;
    }

    async updateAvatar(id: string, tenantId: string, avatar: string) {
        return this.update(id, tenantId, { avatar });
    }

    async uploadDocument(id: string, tenantId: string, data: {
        name: string;
        type?: 'CERT' | 'LICENSE' | 'TRAINING' | 'POLICY' | 'PAYSLIP';
        fileUrl: string;
        expiryDate?: string | null;
    }) {
        const existing = await employeesRepository.findById(id, tenantId);
        if (!existing) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);

        const document = await prisma.employeeDocument.create({
            data: {
                employeeId: id,
                tenantId,
                name: data.name,
                type: data.type || 'CERT',
                fileUrl: data.fileUrl,
                expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
            },
        });

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: id,
            action: 'UPDATE', module: 'employees',
            description: `Uploaded employee document "${data.name}"`,
            metadata: { documentId: document.id, type: document.type },
        });

        return document;
    }

    async delete(id: string, tenantId: string) {
        const existing = await employeesRepository.findById(id, tenantId);
        if (!existing) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
        const employeeName = `${existing.user.firstName} ${existing.user.lastName}`.trim();

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: id,
            action: 'DELETE', module: 'employees',
            description: `Deleted employee "${employeeName}"`,
        });

        await employeesRepository.delete(id, tenantId);
    }

    /**
     * Get data-level access for an employee.
     * Returns the list of client IDs and project IDs the employee has access to.
     */
    async getAccess(employeeId: string, tenantId: string) {
        const existing = await employeesRepository.findById(employeeId, tenantId);
        if (!existing) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);

        const accessRows = await prisma.userAccess.findMany({
            where: { employeeId, tenantId },
            include: {
                client: { select: { id: true, clientName: true } },
                project: { select: { id: true, name: true } },
            },
        });

        return {
            employeeId,
            clients: accessRows
                .filter((r) => r.clientId)
                .map((r) => ({ id: r.client!.id, name: r.client!.clientName })),
            projects: accessRows
                .filter((r) => r.projectId)
                .map((r) => ({ id: r.project!.id, name: r.project!.name })),
        };
    }

    /**
     * Set data-level access for an employee.
     * Replaces all UserAccess rows for this employee.
     *
     * Body: { clientIds: string[], projectIds: string[] }
     */
    async setAccess(employeeId: string, tenantId: string, data: { clientIds?: string[]; projectIds?: string[] }) {
        const existing = await employeesRepository.findById(employeeId, tenantId);
        if (!existing) throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);

        const clientIds = data.clientIds || [];
        const projectIds = data.projectIds || [];

        await prisma.$transaction(async (tx) => {
            // Delete all existing access rows
            await tx.userAccess.deleteMany({ where: { employeeId, tenantId } });

            // Insert new client access rows
            if (clientIds.length > 0) {
                await tx.userAccess.createMany({
                    data: clientIds.map((clientId) => ({
                        employeeId,
                        clientId,
                        tenantId,
                    })),
                });
            }

            // Insert new project access rows
            if (projectIds.length > 0) {
                await tx.userAccess.createMany({
                    data: projectIds.map((projectId) => ({
                        employeeId,
                        projectId,
                        tenantId,
                    })),
                });
            }
        });

        activityLogger.log({
            tenantId, entityType: 'Employee', entityId: employeeId,
            action: 'UPDATE', module: 'employees',
            description: `Updated data access for employee: ${clientIds.length} clients, ${projectIds.length} projects`,
            metadata: { clientIds, projectIds },
        });

        return this.getAccess(employeeId, tenantId);
    }

    async getAttendanceTimeZone(tenantId: string): Promise<string> {
        const settings = await prisma.tenantSettings.findUnique({ where: { tenantId }, select: { timezone: true } });
        return attendanceTimeZone(settings?.timezone);
    }

    async getAttendance(tenantId: string, query: AttendanceQueryDto): Promise<AttendanceRecordDto[]> {
        const timeZone = await this.getAttendanceTimeZone(tenantId);
        const { dateFrom, dateTo, employeeId } = this.resolveAttendanceRange(query, timeZone);
        const [entries, leaveRequests] = await Promise.all([
            prisma.timeEntry.findMany({
                where: {
                    tenantId,
                    ...(employeeId ? { employeeId } : {}),
                    startTime: {
                        gte: dateFrom,
                        lte: dateTo,
                    },
                },
                include: {
                    employee: {
                        select: {
                            user: {
                                select: {
                                    firstName: true,
                                    lastName: true,
                                    avatar: true,
                                },
                            },
                        },
                    },
                },
                orderBy: {
                    startTime: 'desc',
                },
            }),
            prisma.leaveRequest.findMany({
                where: {
                    tenantId,
                    ...(employeeId ? { employeeId } : {}),
                    status: 'APPROVED',
                    startDate: { lte: new Date(`${attendanceDateKey(dateTo, timeZone)}T00:00:00Z`) },
                    endDate: { gte: new Date(`${attendanceDateKey(dateFrom, timeZone)}T00:00:00Z`) },
                },
                select: {
                    id: true,
                    type: true,
                    startDate: true,
                    endDate: true,
                    reason: true,
                    employeeId: true,
                    employee: {
                        select: {
                            department: true,
                            position: true,
                            user: {
                                select: {
                                    firstName: true,
                                    lastName: true,
                                    avatar: true,
                                },
                            },
                        },
                    },
                },
            }),
        ]);

        // Every entry of a day shows that day's status, the same one the summary counts.
        const dailyAttendance = this.buildDailyAttendance(entries, dateFrom, dateTo, timeZone);
        const attendanceRecords = entries.map((entry) => {
            const record = mapTimeEntryToAttendanceRecord(entry, timeZone);
            const day = dailyAttendance.get(`${entry.employeeId}:${attendanceDateKey(entry.startTime, timeZone)}`);
            return day ? { ...record, status: getDayAttendanceStatus(day, timeZone) } : record;
        });
        const leaveRecords = this.buildApprovedLeaveAttendanceRecords(leaveRequests, entries, dateFrom, dateTo, timeZone);

        return [...attendanceRecords, ...leaveRecords].sort(
            (a, b) => b.date.getTime() - a.date.getTime() || a.employeeName.localeCompare(b.employeeName),
        );
    }

    async getAttendanceSummary(tenantId: string, query: AttendanceQueryDto): Promise<AttendanceSummaryDto> {
        const timeZone = await this.getAttendanceTimeZone(tenantId);
        const { dateFrom, dateTo, employeeId } = this.resolveAttendanceRange(query, timeZone);
        const [entries, activeEmployees, leaveRequests] = await Promise.all([
            prisma.timeEntry.findMany({
                where: {
                    tenantId,
                    ...(employeeId ? { employeeId } : {}),
                    startTime: {
                        gte: dateFrom,
                        lte: dateTo,
                    },
                },
                include: {
                    employee: {
                        select: {
                            user: {
                                select: {
                                    firstName: true,
                                    lastName: true,
                                    avatar: true,
                                },
                            },
                        },
                    },
                },
                orderBy: {
                    startTime: 'asc',
                },
            }),
            employeeId
                ? prisma.employee.count({
                    where: {
                        id: employeeId,
                        tenantId,
                        isActive: true,
                    },
                })
                : prisma.employee.count({
                    where: {
                        tenantId,
                        isActive: true,
                    },
                }),
            prisma.leaveRequest.findMany({
                where: {
                    tenantId,
                    ...(employeeId ? { employeeId } : {}),
                    status: 'APPROVED',
                    startDate: { lte: new Date(`${attendanceDateKey(dateTo, timeZone)}T00:00:00Z`) },
                    endDate: { gte: new Date(`${attendanceDateKey(dateFrom, timeZone)}T00:00:00Z`) },
                },
                select: {
                    employeeId: true,
                    startDate: true,
                    endDate: true,
                },
            }),
        ]);

        const dailyAttendance = this.buildDailyAttendance(entries, dateFrom, dateTo, timeZone);
        const leaveDayKeys = this.buildLeaveDayKeys(leaveRequests, dateFrom, dateTo, timeZone);
        for (const key of dailyAttendance.keys()) leaveDayKeys.delete(key);
        const totalEmployees = employeeId ? Math.min(activeEmployees, 1) : activeEmployees;

        let presentCount = 0;
        let lateCount = 0;
        let halfDayCount = 0;
        let totalWorkedMinutes = 0;
        let totalOvertimeMinutes = 0;
        let totalCheckInMinutes = 0;
        let workedDayCount = 0;

        for (const attendance of dailyAttendance.values()) {
            if (attendance.workedMinutes <= 0 && !attendance.hasActiveEntry) {
                continue;
            }

            workedDayCount += 1;
            totalWorkedMinutes += attendance.workedMinutes;
            totalOvertimeMinutes += Math.max(0, attendance.workedMinutes - FULL_DAY_MINUTES);
            totalCheckInMinutes += attendanceMinutesSinceMidnight(attendance.checkIn, timeZone);

            const status = getDayAttendanceStatus(attendance, timeZone);

            if (status === 'half-day') {
                halfDayCount += 1;
                continue;
            }

            if (status === 'late') {
                lateCount += 1;
                continue;
            }

            presentCount += 1;
        }

        const businessDays = this.countBusinessDays(dateFrom, dateTo, timeZone);
        const leaveDayCount = leaveDayKeys.size;
        const totalWorkingDays = Math.max(
            0,
            (employeeId ? businessDays : businessDays * totalEmployees) - leaveDayCount,
        );
        const absentCount = Math.max(
            0,
            totalWorkingDays - presentCount - lateCount - halfDayCount,
        );

        return {
            timeZone,
            totalEmployees,
            presentCount,
            absentCount,
            lateCount,
            halfDayCount,
            onLeaveCount: leaveDayCount,
            totalWorkingDays,
            averageCheckIn: workedDayCount > 0
                ? formatAverageCheckIn(totalCheckInMinutes / workedDayCount)
                : null,
            averageWorkHours: workedDayCount > 0 ? roundHours(totalWorkedMinutes / workedDayCount) : 0,
            overtimeHours: roundHours(totalOvertimeMinutes),
        };
    }

    async getCurrentAttendanceStatus(employeeId: string, tenantId: string): Promise<AttendanceCurrentStatusDto> {
        const timeZone = await this.getAttendanceTimeZone(tenantId);
        const activeEntry = await prisma.timeEntry.findFirst({
            where: {
                employeeId,
                tenantId,
                status: 'CLOCKED_IN',
            },
            include: {
                employee: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        if (!activeEntry) {
            return {
                timeZone,
                isCheckedIn: false,
                isOnBreak: false,
                breakMinutes: 0,
                activeEntry: null,
            };
        }

        const meta = parseAttendanceMeta(activeEntry.description);
        return {
            timeZone,
            isCheckedIn: true,
            isOnBreak: meta.isOnBreak === true,
            breakMinutes: getBreakMinutes(meta),
            activeEntry: mapTimeEntryToAttendanceRecord(activeEntry, timeZone),
        };
    }

    async checkInAttendance(
        employeeId: string,
        tenantId: string,
        data: AttendanceCheckInDto,
    ): Promise<AttendanceCurrentStatusDto> {
        const { capturedAt } = validateAttendanceLocation(data);
        try {
            // Serializable isolation makes competing check-ins conflict instead of creating two open sessions.
            await prisma.$transaction(async (transaction) => {
                const existing = await transaction.timeEntry.findFirst({
                    where: {
                        employeeId,
                        tenantId,
                        status: 'CLOCKED_IN',
                    },
                });

                if (existing) {
                    throw new ConflictError('Already checked in. Please check out first.', ErrorCodes.RESOURCE_ALREADY_EXISTS);
                }

                await transaction.timeEntry.create({
                    data: {
                        employeeId,
                        tenantId,
                        startTime: new Date(),
                        status: 'CLOCKED_IN',
                        phase: data.isRemote ? 'REMOTE' : 'OFFICE',
                        clockInLat: data.lat,
                        clockInLng: data.lng,
                        description: serializeAttendanceMeta({
                            isOnBreak: false,
                            breakStartedAt: null,
                            breakMinutes: 0,
                            text: null,
                            clockInAccuracy: normalizeFiniteNumber(data.accuracy),
                            clockInCapturedAt: capturedAt,
                            lastSeenLat: data.lat,
                            lastSeenLng: data.lng,
                            lastSeenAccuracy: normalizeFiniteNumber(data.accuracy),
                            lastSeenAt: capturedAt,
                        }),
                    },
                });
            }, { isolationLevel: 'Serializable' });
        } catch (error) {
            if (error && typeof error === 'object' && 'code' in error && error.code === 'P2034') {
                throw new ConflictError('Attendance changed. Refresh and retry check-in.');
            }
            throw error;
        }

        activityLogger.log({
            tenantId,
            entityType: 'Attendance',
            entityId: employeeId,
            action: 'CREATE',
            module: 'employees',
            description: `Employee ${employeeId} checked in`,
            metadata: { isRemote: data.isRemote === true },
        });

        return this.getCurrentAttendanceStatus(employeeId, tenantId);
    }

    async checkOutAttendance(
        employeeId: string,
        tenantId: string,
        data: AttendanceCheckOutDto,
    ): Promise<AttendanceCurrentStatusDto> {
        const entry = await prisma.timeEntry.findFirst({
            where: {
                employeeId,
                tenantId,
                status: 'CLOCKED_IN',
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        if (!entry) {
            throw new NotFoundError('No active attendance entry found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const endTime = new Date();
        const meta = parseAttendanceMeta(entry.description);
        const breakMinutes = getBreakMinutes(meta, endTime);
        const hasClockOutCoordinates = [data.lat, data.lng, data.accuracy, data.capturedAt]
            .some((value) => value !== undefined);
        const location = hasClockOutCoordinates ? validateAttendanceLocation(data, endTime) : null;
        const capturedAt = location?.capturedAt;

        const updated = await prisma.timeEntry.updateMany({
            where: { id: entry.id, employeeId, tenantId, status: 'CLOCKED_IN', description: entry.description },
            data: {
                endTime,
                duration: Math.max(0, Math.round((endTime.getTime() - entry.startTime.getTime()) / 60000)),
                status: 'COMPLETED',
                clockOutLat: location?.lat ?? null,
                clockOutLng: location?.lng ?? null,
                notes: data.notes !== undefined ? data.notes : entry.notes,
                description: serializeAttendanceMeta({
                    ...meta,
                    isOnBreak: false,
                    breakStartedAt: null,
                    breakMinutes,
                    clockOutAccuracy: hasClockOutCoordinates ? normalizeFiniteNumber(data.accuracy) : meta.clockOutAccuracy,
                    clockOutCapturedAt: hasClockOutCoordinates ? capturedAt : meta.clockOutCapturedAt,
                    lastSeenLat: hasClockOutCoordinates ? data.lat : meta.lastSeenLat,
                    lastSeenLng: hasClockOutCoordinates ? data.lng : meta.lastSeenLng,
                    lastSeenAccuracy: hasClockOutCoordinates ? normalizeFiniteNumber(data.accuracy) : meta.lastSeenAccuracy,
                    lastSeenAt: hasClockOutCoordinates ? capturedAt : meta.lastSeenAt,
                }),
            },
        });
        if (updated.count !== 1) {
            throw new ConflictError('Attendance changed. Refresh and retry check-out.');
        }

        activityLogger.log({
            tenantId,
            entityType: 'Attendance',
            entityId: entry.id,
            action: 'UPDATE',
            module: 'employees',
            description: `Employee ${employeeId} checked out`,
        });

        return this.getCurrentAttendanceStatus(employeeId, tenantId);
    }

    async syncAttendanceLocation(
        employeeId: string,
        tenantId: string,
        data: AttendanceLocationSyncDto,
    ): Promise<AttendanceCurrentStatusDto> {
        const entry = await prisma.timeEntry.findFirst({
            where: {
                employeeId,
                tenantId,
                status: 'CLOCKED_IN',
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        if (!entry) {
            throw new NotFoundError('No active attendance entry found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const location = validateAttendanceLocation(data);
        const meta = parseAttendanceMeta(entry.description);
        if (meta.lastSeenAt && Date.parse(location.capturedAt) <= Date.parse(meta.lastSeenAt)) {
            return this.getCurrentAttendanceStatus(employeeId, tenantId);
        }
        const updated = await prisma.timeEntry.updateMany({
            where: { id: entry.id, employeeId, tenantId, status: 'CLOCKED_IN', description: entry.description },
            data: {
                description: serializeAttendanceMeta({
                    ...meta,
                    lastSeenLat: data.lat,
                    lastSeenLng: data.lng,
                    lastSeenAccuracy: normalizeFiniteNumber(data.accuracy),
                    lastSeenAt: location.capturedAt,
                }),
            },
        });
        if (updated.count !== 1) {
            throw new ConflictError('Attendance changed. Refresh before syncing location.');
        }

        return this.getCurrentAttendanceStatus(employeeId, tenantId);
    }

    async startAttendanceBreak(employeeId: string, tenantId: string): Promise<AttendanceCurrentStatusDto> {
        const entry = await prisma.timeEntry.findFirst({
            where: {
                employeeId,
                tenantId,
                status: 'CLOCKED_IN',
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        if (!entry) {
            throw new NotFoundError('No active attendance entry found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const meta = parseAttendanceMeta(entry.description);
        if (meta.isOnBreak) {
            throw new ConflictError('Break is already active', ErrorCodes.RESOURCE_ALREADY_EXISTS);
        }

        const updated = await prisma.timeEntry.updateMany({
            where: { id: entry.id, employeeId, tenantId, status: 'CLOCKED_IN', description: entry.description },
            data: {
                description: serializeAttendanceMeta({
                    ...meta,
                    isOnBreak: true,
                    breakStartedAt: new Date().toISOString(),
                }),
            },
        });
        if (updated.count !== 1) {
            throw new ConflictError('Attendance changed. Refresh and retry starting the break.');
        }

        return this.getCurrentAttendanceStatus(employeeId, tenantId);
    }

    async endAttendanceBreak(employeeId: string, tenantId: string): Promise<AttendanceCurrentStatusDto> {
        const entry = await prisma.timeEntry.findFirst({
            where: {
                employeeId,
                tenantId,
                status: 'CLOCKED_IN',
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        if (!entry) {
            throw new NotFoundError('No active attendance entry found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const meta = parseAttendanceMeta(entry.description);
        if (!meta.isOnBreak || !meta.breakStartedAt) {
            throw new BadRequestError('Break is not currently active', ErrorCodes.INVALID_INPUT);
        }

        const updated = await prisma.timeEntry.updateMany({
            where: { id: entry.id, employeeId, tenantId, status: 'CLOCKED_IN', description: entry.description },
            data: {
                description: serializeAttendanceMeta({
                    ...meta,
                    isOnBreak: false,
                    breakStartedAt: null,
                    breakMinutes: getBreakMinutes(meta),
                }),
            },
        });
        if (updated.count !== 1) {
            throw new ConflictError('Attendance changed. Refresh and retry ending the break.');
        }

        return this.getCurrentAttendanceStatus(employeeId, tenantId);
    }

    async updateAttendanceRecord(
        attendanceId: string,
        tenantId: string,
        data: UpdateAttendanceRecordDto,
    ): Promise<AttendanceRecordDto> {
        const existing = await prisma.timeEntry.findFirst({
            where: {
                id: attendanceId,
                tenantId,
            },
            include: {
                employee: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
            },
        });

        if (!existing) {
            throw new NotFoundError('Attendance record not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const startTime = data.startTime ? new Date(data.startTime) : existing.startTime;
        const endTime = data.endTime === undefined
            ? existing.endTime
            : data.endTime
                ? new Date(data.endTime)
                : null;

        if (Number.isNaN(startTime.getTime()) || (endTime && Number.isNaN(endTime.getTime()))) {
            throw new BadRequestError('Invalid attendance date or time');
        }

        if (endTime && endTime.getTime() < startTime.getTime()) {
            throw new BadRequestError('Check-out time must be after check-in time');
        }

        const meta = parseAttendanceMeta(existing.description);
        const updated = await prisma.timeEntry.update({
            where: {
                id: attendanceId,
            },
            data: {
                startTime,
                endTime,
                duration: endTime
                    ? Math.max(0, Math.round((endTime.getTime() - startTime.getTime()) / 60000))
                    : null,
                status: endTime ? 'COMPLETED' : 'CLOCKED_IN',
                notes: data.notes !== undefined ? data.notes : existing.notes,
                phase: data.isRemote === undefined
                    ? existing.phase
                    : data.isRemote
                        ? 'REMOTE'
                        : 'OFFICE',
                description: serializeAttendanceMeta({
                    ...meta,
                    isOnBreak: endTime ? false : meta.isOnBreak,
                    breakStartedAt: endTime ? null : meta.breakStartedAt,
                    breakMinutes: endTime ? getBreakMinutes(meta, endTime) : meta.breakMinutes,
                }),
            },
            include: {
                employee: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
            },
        });

        activityLogger.log({
            tenantId,
            entityType: 'Attendance',
            entityId: attendanceId,
            action: 'UPDATE',
            module: 'employees',
            description: `Updated attendance record ${attendanceId}`,
            metadata: { updatedFields: Object.keys(data) },
        });

        return mapTimeEntryToAttendanceRecord(updated, await this.getAttendanceTimeZone(tenantId));
    }

    async getAttendanceOwnerId(attendanceId: string, tenantId: string): Promise<string | null> {
        const entry = await prisma.timeEntry.findFirst({
            where: {
                id: attendanceId,
                tenantId,
            },
            select: {
                employeeId: true,
            },
        });

        return entry?.employeeId || null;
    }

    async getLeaveRequests(tenantId: string): Promise<LeaveRequestDto[]> {
        const requests = await prisma.leaveRequest.findMany({
            where: { tenantId },
            include: {
                employee: {
                    select: {
                        department: true,
                        position: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
                reviewedBy: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        return requests.map((request) => this.mapLeaveRequestToDto(request));
    }

    async getMyLeaveRequests(employeeId: string, tenantId: string): Promise<LeaveRequestDto[]> {
        const requests = await prisma.leaveRequest.findMany({
            where: {
                tenantId,
                employeeId,
            },
            include: {
                employee: {
                    select: {
                        department: true,
                        position: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
                reviewedBy: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        return requests.map((request) => this.mapLeaveRequestToDto(request));
    }

    async createLeaveRequest(
        employeeId: string,
        tenantId: string,
        data: CreateLeaveRequestDto,
    ): Promise<LeaveRequestDto> {
        const startDate = new Date(`${data.startDate}T00:00:00.000Z`);
        const endDate = new Date(`${data.endDate}T00:00:00.000Z`);

        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            throw new BadRequestError('Invalid leave request dates', ErrorCodes.INVALID_INPUT);
        }

        if (endDate.getTime() < startDate.getTime()) {
            throw new BadRequestError('End date must be on or after start date', ErrorCodes.INVALID_INPUT);
        }

        const created = await prisma.leaveRequest.create({
            data: {
                type: mapLeaveTypeToPrisma(data.leaveType),
                startDate,
                endDate,
                reason: data.reason.trim(),
                employeeId,
                tenantId,
            },
            include: {
                employee: {
                    select: {
                        department: true,
                        position: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
                reviewedBy: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                },
            },
        });

        activityLogger.log({
            tenantId,
            entityType: 'LeaveRequest',
            entityId: created.id,
            action: 'CREATE',
            module: 'employees',
            description: `Employee ${employeeId} submitted a leave request`,
            metadata: {
                leaveType: data.leaveType,
                startDate: data.startDate,
                endDate: data.endDate,
            },
        });

        return this.mapLeaveRequestToDto(created);
    }

    async reviewLeaveRequest(
        leaveRequestId: string,
        tenantId: string,
        reviewerEmployeeId: string | null,
        data: ReviewLeaveRequestDto,
    ): Promise<LeaveRequestDto> {
        const existing = await prisma.leaveRequest.findFirst({
            where: {
                id: leaveRequestId,
                tenantId,
            },
            include: {
                employee: {
                    select: {
                        department: true,
                        position: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
                reviewedBy: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                },
            },
        });

        if (!existing) {
            throw new NotFoundError('Leave request not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        if (existing.status.trim().toUpperCase() !== 'PENDING') {
            throw new ConflictError('Leave request has already been reviewed', ErrorCodes.RESOURCE_ALREADY_EXISTS);
        }

        const nextStatus = data.status.trim().toUpperCase();

        // The overlap check and the status change run in one transaction that holds a
        // per-employee lock, so two approvals of overlapping requests made at the same
        // moment are serialised: the second sees the first and gets 409.
        await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`leave-approval:${tenantId}:${existing.employeeId}`}))`;

            if (nextStatus === 'APPROVED') {
                const overlapping = await tx.leaveRequest.findFirst({
                    where: {
                        tenantId,
                        employeeId: existing.employeeId,
                        id: { not: leaveRequestId },
                        status: 'APPROVED',
                        startDate: { lte: existing.endDate },
                        endDate: { gte: existing.startDate },
                    },
                    select: { id: true },
                });
                if (overlapping) {
                    throw new ConflictError('This employee already has approved leave overlapping these dates', ErrorCodes.RESOURCE_ALREADY_EXISTS);
                }
            }

            // Only move a request that is still PENDING, so two reviewers clicking at
            // once cannot both approve (or approve and reject) the same request.
            const claimed = await tx.leaveRequest.updateMany({
                where: { id: leaveRequestId, tenantId, status: existing.status },
                data: {
                    status: nextStatus,
                    reviewNote: data.reviewNote?.trim() || null,
                    reviewedById: reviewerEmployeeId || null,
                },
            });
            if (claimed.count === 0) {
                throw new ConflictError('Leave request has already been reviewed', ErrorCodes.RESOURCE_ALREADY_EXISTS);
            }
        });

        const updated = await prisma.leaveRequest.findUniqueOrThrow({
            where: { id: leaveRequestId },
            include: {
                employee: {
                    select: {
                        department: true,
                        position: true,
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                                avatar: true,
                            },
                        },
                    },
                },
                reviewedBy: {
                    select: {
                        user: {
                            select: {
                                firstName: true,
                                lastName: true,
                            },
                        },
                    },
                },
            },
        });

        activityLogger.log({
            tenantId,
            entityType: 'LeaveRequest',
            entityId: leaveRequestId,
            action: 'UPDATE',
            module: 'employees',
            description: `Leave request ${leaveRequestId} marked as ${data.status}`,
            metadata: {
                status: data.status,
                reviewedByEmployeeId: reviewerEmployeeId,
            },
        });

        return this.mapLeaveRequestToDto(updated);
    }

    private async getDepartmentContext(tenantId: string): Promise<{ settings: Record<string, unknown>; employees: EmployeeDepartmentRow[] }> {
        const [tenant, employees] = await Promise.all([
            prisma.tenant.findUnique({
                where: { id: tenantId },
                select: { settings: true },
            }),
            prisma.employee.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    department: true,
                    position: true,
                    hireDate: true,
                    createdAt: true,
                    user: {
                        select: {
                            firstName: true,
                            lastName: true,
                            avatar: true,
                        },
                    },
                },
            }),
        ]);

        if (!tenant) {
            throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        return {
            settings: asRecord(tenant.settings),
            employees,
        };
    }

    private getStoredDepartmentConfigs(settings: Record<string, unknown>): DepartmentConfigDto[] {
        const rawDepartments = settings[DEPARTMENTS_SETTINGS_KEY];
        if (!Array.isArray(rawDepartments)) {
            return [];
        }

        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        const departments: DepartmentConfigDto[] = [];

        for (const rawDepartment of rawDepartments) {
            const department = coerceDepartmentConfig(rawDepartment);
            if (!department) {
                continue;
            }

            const normalizedName = normalizeDepartmentValue(department.name);
            if (seenIds.has(department.id) || seenNames.has(normalizedName)) {
                continue;
            }

            seenIds.add(department.id);
            seenNames.add(normalizedName);
            departments.push(department);
        }

        return departments;
    }

    private buildDepartmentResponses(
        settings: Record<string, unknown>,
        employees: EmployeeDepartmentRow[],
    ): DepartmentResponseDto[] {
        const storedDepartments = this.getStoredDepartmentConfigs(settings);
        const employeesById = new Map(employees.map((employee) => [employee.id, employee]));
        const employeeGroups = new Map<string, EmployeeDepartmentRow[]>();

        for (const employee of employees) {
            const name = typeof employee.department === 'string' ? employee.department.trim() : '';
            if (!name) {
                continue;
            }

            const normalizedName = normalizeDepartmentValue(name);
            const bucket = employeeGroups.get(normalizedName) || [];
            bucket.push(employee);
            employeeGroups.set(normalizedName, bucket);
        }

        const storedByName = new Map(
            storedDepartments.map((department) => [normalizeDepartmentValue(department.name), department]),
        );
        const allKeys = new Set<string>([...storedByName.keys(), ...employeeGroups.keys()]);

        return [...allKeys]
            .map((key) => {
                const stored = storedByName.get(key);
                const group = employeeGroups.get(key) || [];
                const baseName = stored?.name || group[0]?.department?.trim() || 'Department';
                const inferredHead = group.find((employee) => isManagerLike(employee.position));
                const effectiveHeadId = stored?.headId || inferredHead?.id || null;
                const headEmployee = effectiveHeadId ? employeesById.get(effectiveHeadId) : undefined;
                const earliestGroupDate = group.reduce<Date | null>((earliest, employee) => {
                    const candidate = employee.hireDate || employee.createdAt;
                    if (!earliest || candidate.getTime() < earliest.getTime()) {
                        return candidate;
                    }
                    return earliest;
                }, null);
                const createdAt = stored?.createdAt
                    ? new Date(stored.createdAt)
                    : earliestGroupDate || new Date();

                return {
                    id: stored?.id || buildSyntheticDepartmentId(baseName),
                    name: baseName,
                    code: stored?.code || buildDepartmentCode(baseName),
                    description: stored?.description || `${baseName} department`,
                    headId: effectiveHeadId,
                    headName: headEmployee ? `${headEmployee.user.firstName} ${headEmployee.user.lastName}`.trim() : undefined,
                    headAvatar: headEmployee?.user.avatar || null,
                    employeeCount: group.length,
                    budget: stored?.budget ?? 0,
                    color: stored?.color || pickDepartmentColor(baseName),
                    createdAt,
                    isActive: stored?.isActive ?? true,
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    private assertDepartmentUniqueness(
        departments: DepartmentResponseDto[],
        nextName: string,
        nextCode: string,
        currentDepartmentId?: string,
    ): void {
        const normalizedName = normalizeDepartmentValue(nextName);
        const normalizedCode = nextCode.trim().toUpperCase();

        const duplicate = departments.find((department) => {
            if (department.id === currentDepartmentId) {
                return false;
            }

            return (
                normalizeDepartmentValue(department.name) === normalizedName
                || department.code.trim().toUpperCase() === normalizedCode
            );
        });

        if (!duplicate) {
            return;
        }

        if (normalizeDepartmentValue(duplicate.name) === normalizedName) {
            throw new ConflictError(`Department "${nextName}" already exists`, ErrorCodes.RESOURCE_ALREADY_EXISTS);
        }

        throw new ConflictError(`Department code "${nextCode}" is already in use`, ErrorCodes.RESOURCE_ALREADY_EXISTS);
    }

    private async saveDepartmentConfigs(
        tenantId: string,
        settings: Record<string, unknown>,
        departments: DepartmentConfigDto[],
    ): Promise<void> {
        await prisma.tenant.update({
            where: { id: tenantId },
            data: {
                settings: {
                    ...settings,
                    [DEPARTMENTS_SETTINGS_KEY]: departments,
                } as any,
            },
        });
    }

    private resolveAttendanceRange(query: AttendanceQueryDto, timeZone: string): { dateFrom: Date; dateTo: Date; employeeId?: string } {
        const today = attendanceDateKey(new Date(), timeZone);
        if ((query.dayFrom || query.dayTo) && (query.dateFrom || query.dateTo)) {
            throw new BadRequestError('Use calendar days or timestamps, not both');
        }
        let dateFrom: Date;
        let dateTo: Date;
        try {
            dateFrom = query.dateFrom ? new Date(query.dateFrom) : attendanceDayStart(query.dayFrom || today, timeZone);
            dateTo = query.dateTo ? new Date(query.dateTo) : attendanceDayEnd(query.dayTo || today, timeZone);
        } catch {
            throw new BadRequestError('Invalid attendance calendar date');
        }
        if (!Number.isFinite(dateFrom.getTime()) || !Number.isFinite(dateTo.getTime())) {
            throw new BadRequestError('Invalid attendance date range');
        }

        if (dateTo.getTime() < dateFrom.getTime()) {
            throw new BadRequestError('dateTo must be after dateFrom');
        }

        return {
            dateFrom,
            dateTo,
            employeeId: query.employeeId || undefined,
        };
    }

    private buildDailyAttendance(
        entries: AttendanceTimeEntryRow[],
        dateFrom: Date,
        dateTo: Date,
        timeZone: string,
    ): Map<string, DailyAttendanceAggregate> {
        const dailyAttendance = new Map<string, DailyAttendanceAggregate>();

        for (const entry of entries) {
            if (!overlapsRange(dateFrom, dateTo, entry.startTime, entry.endTime || entry.startTime)) {
                continue;
            }

            const meta = parseAttendanceMeta(entry.description);
            const key = `${entry.employeeId}:${attendanceDateKey(entry.startTime, timeZone)}`;
            const existing = dailyAttendance.get(key);
            const workedMinutes = getEffectiveDurationMinutes(entry, meta);
            const breakMinutes = getBreakMinutes(meta);

            if (!existing) {
                dailyAttendance.set(key, {
                    employeeId: entry.employeeId,
                    dayKey: attendanceDateKey(entry.startTime, timeZone),
                    checkIn: entry.startTime,
                    workedMinutes,
                    totalBreakMinutes: breakMinutes,
                    hasCompletedEntry: Boolean(entry.endTime),
                    hasActiveEntry: !entry.endTime,
                });
                continue;
            }

            existing.checkIn = entry.startTime.getTime() < existing.checkIn.getTime()
                ? entry.startTime
                : existing.checkIn;
            existing.workedMinutes += workedMinutes;
            existing.totalBreakMinutes += breakMinutes;
            existing.hasCompletedEntry = existing.hasCompletedEntry || Boolean(entry.endTime);
            existing.hasActiveEntry = existing.hasActiveEntry || !entry.endTime;
        }

        return dailyAttendance;
    }

    private buildLeaveDayKeys(
        leaveRequests: Array<{ employeeId: string; startDate: Date; endDate: Date }>,
        dateFrom: Date,
        dateTo: Date,
        timeZone: string,
    ): Set<string> {
        const leaveDayKeys = new Set<string>();

        for (const leaveRequest of leaveRequests) {
            // Leave dates are date-only values persisted at UTC midnight, not event instants.
            let current = [leaveRequest.startDate.toISOString().slice(0, 10), attendanceDateKey(dateFrom, timeZone)].sort()[1];
            const end = [leaveRequest.endDate.toISOString().slice(0, 10), attendanceDateKey(dateTo, timeZone)].sort()[0];
            while (current <= end) {
                if (!isAttendanceWeekend(current)) {
                    leaveDayKeys.add(`${leaveRequest.employeeId}:${current}`);
                }
                current = addAttendanceDays(current, 1);
            }
        }

        return leaveDayKeys;
    }

    private buildApprovedLeaveAttendanceRecords(
        leaveRequests: AttendanceLeaveRequestRow[],
        entries: AttendanceTimeEntryRow[],
        dateFrom: Date,
        dateTo: Date,
        timeZone: string,
    ): AttendanceRecordDto[] {
        const existingAttendanceKeys = new Set(
            entries.map((entry) => `${entry.employeeId}:${attendanceDateKey(entry.startTime, timeZone)}`),
        );
        const leaveRecords: AttendanceRecordDto[] = [];

        for (const leaveRequest of leaveRequests) {
            let current = [leaveRequest.startDate.toISOString().slice(0, 10), attendanceDateKey(dateFrom, timeZone)].sort()[1];
            const end = [leaveRequest.endDate.toISOString().slice(0, 10), attendanceDateKey(dateTo, timeZone)].sort()[0];

            while (current <= end) {
                const dayKey = `${leaveRequest.employeeId}:${current}`;
                if (!isAttendanceWeekend(current) && !existingAttendanceKeys.has(dayKey)) {
                    const leaveTypeLabel = mapLeaveTypeToDto(leaveRequest.type)
                        .replace(/(^\w)|-\w/g, (segment) => segment.replace('-', ' ').toUpperCase())
                        .replace(/\b\w/g, (char) => char.toUpperCase());

                    leaveRecords.push({
                        id: `leave-${leaveRequest.id}-${current}`,
                        employeeId: leaveRequest.employeeId,
                        employeeName: `${leaveRequest.employee.user.firstName} ${leaveRequest.employee.user.lastName}`.trim(),
                        employeeAvatar: leaveRequest.employee.user.avatar,
                        date: attendanceDayStart(current, timeZone),
                        status: 'on-leave',
                        workHours: 0,
                        workMinutes: 0,
                        overtime: 0,
                        overtimeMinutes: 0,
                        notes: leaveRequest.reason?.trim()
                            ? `Approved ${leaveTypeLabel}: ${leaveRequest.reason.trim()}`
                            : `Approved ${leaveTypeLabel}`,
                        location: 'On Leave',
                        isRemote: false,
                        breakMinutes: 0,
                        clockInLat: null,
                        clockInLng: null,
                        clockOutLat: null,
                        clockOutLng: null,
                    });
                }

                current = addAttendanceDays(current, 1);
            }
        }

        return leaveRecords;
    }

    private countBusinessDays(start: Date, end: Date, timeZone = 'UTC'): number {
        let cursor = attendanceDateKey(start, timeZone);
        const finish = attendanceDateKey(end, timeZone);

        let total = 0;
        while (cursor <= finish) {
            if (!isAttendanceWeekend(cursor)) {
                total += 1;
            }
            cursor = addAttendanceDays(cursor, 1);
        }

        return total;
    }

    private mapLeaveRequestToDto(request: LeaveRequestRow): LeaveRequestDto {
        const reviewedByName = request.reviewedBy
            ? `${request.reviewedBy.user.firstName} ${request.reviewedBy.user.lastName}`.trim()
            : '';
        const status = mapLeaveStatusToDto(request.status);

        return {
            id: request.id,
            employeeId: request.employeeId,
            employeeName: `${request.employee.user.firstName} ${request.employee.user.lastName}`.trim(),
            employeeAvatar: request.employee.user.avatar,
            employeePosition: request.employee.position || 'Staff',
            departmentName: request.employee.department || 'Unassigned',
            leaveType: mapLeaveTypeToDto(request.type),
            startDate: request.startDate,
            endDate: request.endDate,
            totalDays: this.countBusinessDays(request.startDate, request.endDate),
            reason: request.reason?.trim() || 'No reason provided',
            status,
            appliedAt: request.createdAt,
            approvedBy: reviewedByName || undefined,
            approvedAt: status === 'pending' ? undefined : request.updatedAt,
            rejectionReason: status === 'rejected' ? request.reviewNote?.trim() || undefined : undefined,
        };
    }
}

export const employeesService = new EmployeesService();
