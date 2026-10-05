import { z } from 'zod';
import { BadRequestError } from '../../common/errors/HttpErrors';

export const attendanceLocationSchema = z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    accuracy: z.number().finite().min(0).max(35),
    capturedAt: z.string().datetime({ offset: true }),
});

export function validateAttendanceLocation(data: {
    lat?: number;
    lng?: number;
    accuracy?: number;
    capturedAt?: Date | string;
}, now = new Date()): z.infer<typeof attendanceLocationSchema> {
    const capturedAt = data.capturedAt instanceof Date
        ? (Number.isFinite(data.capturedAt.getTime()) ? data.capturedAt.toISOString() : undefined)
        : data.capturedAt;
    const parsed = attendanceLocationSchema.safeParse({ ...data, capturedAt });
    if (!parsed.success) {
        throw new BadRequestError('A complete live GPS fix with accuracy within 35 meters is required.');
    }
    const ageMs = now.getTime() - Date.parse(parsed.data.capturedAt);
    // Allow transport latency and small clock skew, never substitute server time for a missing fix.
    if (ageMs > 60_000 || ageMs < -5_000) {
        throw new BadRequestError('Location is stale or in the future. Refresh your live location and try again.');
    }
    return { ...parsed.data, capturedAt: new Date(parsed.data.capturedAt).toISOString() };
}
