import { ForbiddenError } from '../../common/errors/HttpErrors';

export interface SecurityProof {
  userId: string;
  mfaVersion?: string;
  twoStepVerifiedAt?: number;
  mfaActivationProof?: boolean;
}

export function assertSecurityChange(activationId: string | null | undefined, enable: boolean | undefined, proof?: SecurityProof) {
  if (enable === undefined || (!enable && !activationId)) return;
  if (activationId) {
    if (proof?.mfaVersion === activationId && proof.twoStepVerifiedAt) return;
  } else if (proof?.mfaActivationProof && proof.mfaVersion && typeof proof.twoStepVerifiedAt === 'number' &&
    Number.isFinite(proof.twoStepVerifiedAt) && proof.twoStepVerifiedAt > 0 &&
    proof.twoStepVerifiedAt <= Date.now() && Date.now() - proof.twoStepVerifiedAt <= 5 * 60_000) return;
  throw new ForbiddenError('Verify a code delivered to your email before changing two-step verification.', 'TWO_STEP_ACTIVATION_REQUIRED');
}
