import { NextFunction, Request, Response } from 'express';
import { config } from '../../config';
import { ServiceUnavailableError } from '../../common/errors/HttpErrors';

export function assertPaidCopilotUsageEnabled(): void {
    if (config.ai.paidUsageEnabled !== true) {
        throw new ServiceUnavailableError(
            'Paid Copilot AI is disabled until verified server-side usage accounting is enabled.',
        );
    }
}

export function requirePaidCopilotUsage(
    _req: Request,
    _res: Response,
    next: NextFunction,
): void {
    try {
        // Without a provider key, Copilot uses its existing deterministic engine.
        if (config.ai.openaiApiKey?.trim()) assertPaidCopilotUsageEnabled();
        next();
    } catch (error) {
        next(error);
    }
}
