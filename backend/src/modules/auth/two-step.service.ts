import { createHmac, randomInt, randomUUID } from 'crypto';
import { z } from 'zod';
import { prisma } from '../../config/database';
import { config } from '../../config';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { BadRequestError, ServiceUnavailableError, TooManyRequestsError } from '../../common/errors/HttpErrors';

export interface TwoStepRequired {
  twoStepRequired: true;
  challengeId: string;
  destination: string;
  expiresIn: number;
}

export const twoStepSchema = z.object({ body: z.object({
  challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/),
}) });

type ChallengeContext = { purpose: 'login'; policyVersion: string } |
  { purpose: 'activation'; sessionId: string };
type ConsumeContext = { purpose: 'login' } |
  { purpose: 'activation'; userId: string; tenantId: string; sessionId: string };

function hashCode(id: string, code: string) {
  return createHmac('sha256', config.jwt.accessSecret).update(`${id}:${code}`).digest('hex');
}

export class TwoStepService {
  async start(user: { id: string; email: string }, tenantId: string, context: ChallengeContext): Promise<TwoStepRequired> {
    const id = randomUUID();
    const code = String(randomInt(100000, 1000000));
    // Serialize issuance per user across workers, so parallel sends cannot bypass the quota.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      const recent = await tx.twoStepChallenge.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 15 * 60_000) } } });
      if (recent >= 5) throw new TooManyRequestsError('Too many verification emails. Try again in 15 minutes.');
      await tx.twoStepChallenge.create({ data: {
        id, userId: user.id, tenantId, email: user.email, ...context,
        codeHash: hashCode(id, code), expiresAt: new Date(Date.now() + 5 * 60_000),
      } });
    });
    try {
      const action = context.purpose === 'activation' ? 'two-step activation' : 'sign-in';
      const delivery = await tenantMailerService.sendSignupEmail({
        to: user.email, subject: `Your ZODO ${action} verification code`,
        text: `Your ${action} code is ${code}. It expires in 5 minutes. Do not share this code.`,
        html: `<p>Your ZODO ${action} code is <strong>${code}</strong>.</p><p>It expires in 5 minutes. Do not share this code.</p>`,
      });
      if (!delivery.sent) throw new Error('Delivery failed');
      await prisma.twoStepChallenge.update({ where: { id }, data: { deliveredAt: new Date() } });
    } catch {
      await prisma.twoStepChallenge.update({ where: { id }, data: { consumedAt: new Date() } });
      throw new ServiceUnavailableError('The verification email could not be sent. No security settings were changed. Please try again later.');
    }
    const [local, domain] = user.email.split('@');
    return { twoStepRequired: true, challengeId: id, destination: `${local.slice(0, 2)}***@${domain}`, expiresIn: 300 };
  }

  async consume(challengeId: string, code: string, context: ConsumeContext) {
    const eligible = { id: challengeId, ...context, consumedAt: null,
      deliveredAt: { not: null }, expiresAt: { gt: new Date() } };
    const attempt = await prisma.twoStepChallenge.updateMany({
      where: { ...eligible, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1) throw new BadRequestError('Code expired or attempts exhausted. Request a new code.');
    const consumed = await prisma.twoStepChallenge.updateMany({
      where: { ...eligible, expiresAt: { gt: new Date() }, codeHash: hashCode(challengeId, code) },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw new BadRequestError('Invalid or already used verification code.');
    return prisma.twoStepChallenge.findUniqueOrThrow({ where: { id: challengeId } });
  }
}

export const twoStepService = new TwoStepService();
