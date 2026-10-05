import { NextFunction, Request, Response } from 'express';
import { config } from '../../config';
import { ServiceUnavailableError } from '../../common/errors/HttpErrors';

// Release interlock, not a billing implementation. Keep off until server-side
// reservations, idempotent usage accounting, and reconciliation are verified.
export function assertPaidEstimatorUsageEnabled(): void {
    if (config.integrations.paidEstimatorUsageEnabled !== true) {
        throw new ServiceUnavailableError(
            'Paid roof-estimator providers are disabled until verified server-side usage accounting is enabled. Manual estimates remain available.',
        );
    }
}

export function requirePaidEstimatorUsage(
    _req: Request,
    _res: Response,
    next: NextFunction,
): void {
    try {
        assertPaidEstimatorUsageEnabled();
        next();
    } catch (error) {
        next(error);
    }
}
