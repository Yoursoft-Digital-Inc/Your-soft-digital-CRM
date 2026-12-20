import crypto from 'crypto';
import { prisma } from '../../config/database';
import { config } from '../../config';
import { UserStatus } from '@prisma/client';
import { BadRequestError, NotFoundError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { DEFAULT_EMAIL_TEMPLATES } from '../settings/settings.constants';
import { settingsManager } from '../settings/settings.manager';
import { settingsRepository } from '../settings/settings.repository';
import {
  type CreateUserDto,
  type InviteUserDto,
  type InviteUserResponseDto,
  type UpdateUserDto,
  type UserListResponseDto,
  type UserQueryDto,
  type UserResponseDto,
  toUserResponseDto,
} from './users.dto';
import { usersRepository } from './users.repository';

const ONLINE_WINDOW_MS = 15 * 60 * 1000;

function interpolateTemplate(template: string, variables: Record<string, string>): string {
  return Object.entries(variables).reduce(
    (output, [key, value]) => output.replace(new RegExp(`{{${key}}}`, 'g'), value),
    template
  );
}

export class UsersService {
  async suspend(id: string, tenantId: string, actorId: string, reason: string): Promise<UserResponseDto> {
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    if (trimmed.length < 3 || trimmed.length > 1000) throw new BadRequestError('Enter a suspension reason between 3 and 1000 characters');
    if (id === actorId) throw new BadRequestError('You cannot suspend your own workspace access');
    await usersRepository.suspendMembership(id, tenantId, actorId, trimmed);
    return this.getById(id, tenantId);
  }

  private createTemporaryPassword(): string {
    return `Temp-${crypto.randomBytes(6).toString('hex')}!`;
  }

  async create(data: CreateUserDto, tenantId: string): Promise<UserResponseDto> {
    await settingsManager.assertUsageWithinPlan(tenantId, 'users');

    const existing = await usersRepository.findByEmail(data.email);
    if (existing) {
      throw new BadRequestError('Email already exists', ErrorCodes.USER_EMAIL_TAKEN);
    }

    const role = data.roleId
      ? await usersRepository.findRoleById(data.roleId, tenantId)
      : await usersRepository.findDefaultRole(tenantId);
    if (!role) {
      throw new BadRequestError('Role not found');
    }

    const user = await usersRepository.createWithMembership(
      {
        ...data,
        password: data.password || this.createTemporaryPassword(),
        roleId: role.id,
      },
      tenantId
    );

    return toUserResponseDto(user);
  }

  async invite(data: InviteUserDto, tenantId: string, options: { accountSetup?: boolean } = {}): Promise<InviteUserResponseDto> {
    await settingsManager.assertUsageWithinPlan(tenantId, 'users');

    const existing = await usersRepository.findByEmail(data.email);
    if (existing) {
      throw new BadRequestError('Email already exists', ErrorCodes.USER_EMAIL_TAKEN);
    }

    const role = await usersRepository.findRoleById(data.roleId, tenantId);
    if (!role) {
      throw new BadRequestError('Role not found');
    }

    const temporaryPassword = this.createTemporaryPassword();
    const firstName = data.firstName?.trim() || data.email.split('@')[0];
    const lastName = data.lastName?.trim() || '';

    const user = await usersRepository.createWithMembership(
      {
        email: data.email,
        firstName,
        lastName,
        phone: data.phone || null,
        department: data.department,
        position: data.position,
        password: temporaryPassword,
        roleId: role.id,
      },
      tenantId
    );

    if (options.accountSetup) {
      let inviteEmailSent = false;
      try {
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        await prisma.passwordResetToken.create({
          data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
        });
        const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } });
        const setupUrl = new URL('/reset-password', config.frontend.url);
        setupUrl.searchParams.set('token', token);
        setupUrl.searchParams.set('setup', '1');
        const escapeHtml = (value: string) => value.replace(/[<>&"']/g, (character) => ({
          '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;',
        }[character]!));
        const delivery = await tenantMailerService.sendSignupEmail({
          to: data.email,
          subject: `You are invited to join ${tenant.name}`,
          text: `Hello ${firstName},\n\nYou are invited to join ${tenant.name} as ${role.name}. Set your password to finish account setup:\n${setupUrl.toString()}\n\nThis one-use link expires in 60 minutes. If it expires, request a new link from Forgot password on the sign-in page.`,
          html: `<p>Hello ${escapeHtml(firstName)},</p><p>You are invited to join <strong>${escapeHtml(tenant.name)}</strong> as ${escapeHtml(role.name)}.</p><p><a href="${escapeHtml(setupUrl.toString())}">Set up your account</a></p><p>This one-use link expires in 60 minutes. If it expires, request a new link from Forgot password on the sign-in page.</p>`,
        });
        inviteEmailSent = delivery.sent;
      } catch {
        inviteEmailSent = false;
      }
      return { user: toUserResponseDto(user), inviteEmailSent };
    }

    const settings = await settingsRepository.ensure(tenantId);
    let inviteEmailSent = false;

    try {
      const inviteTemplate = DEFAULT_EMAIL_TEMPLATES.TEAM_INVITE;
      const workspaceName = settings.tenant?.name || 'Your workspace';
      const delivery = await tenantMailerService.sendTenantEmail({
        tenantId,
        to: data.email,
        subject: interpolateTemplate(inviteTemplate.subject, {
          workspaceName,
          firstName,
          roleName: role.name,
          temporaryPassword,
        }),
        html: interpolateTemplate(inviteTemplate.bodyHtml, {
          workspaceName,
          firstName,
          roleName: role.name,
          temporaryPassword,
        }),
        text: interpolateTemplate(inviteTemplate.bodyText, {
          workspaceName,
          firstName,
          roleName: role.name,
          temporaryPassword,
        }),
      });
      inviteEmailSent = delivery.sent;
    } catch {
      inviteEmailSent = false;
    }

    return {
      user: toUserResponseDto(user),
      temporaryPassword: inviteEmailSent ? undefined : temporaryPassword,
      inviteEmailSent,
    };
  }

  async getById(id: string, tenantId: string): Promise<UserResponseDto> {
    const user = await usersRepository.findById(id, tenantId);
    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
    return toUserResponseDto(user);
  }

  async getMany(query: UserQueryDto, tenantId: string): Promise<UserListResponseDto> {
    const { data, total } = await usersRepository.findMany(query, tenantId);
    const page = query.page || 1;
    const limit = query.limit || 20;
    const totalPages = Math.ceil(total / limit);

    const activity = await this.getActivity(data.map((user) => user.id), tenantId);

    return {
      data: data.map((user) => ({
        ...toUserResponseDto(user),
        loginCount: activity.loginCounts.get(user.id) || 0,
        isOnline: activity.online.has(user.id),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /** Sign-in counts (audit LOGIN entries) and who has a session seen in the last 15 minutes. */
  private async getActivity(userIds: string[], tenantId: string) {
    const loginCounts = new Map<string, number>();
    const online = new Set<string>();
    if (userIds.length === 0) return { loginCounts, online };

    const now = new Date();
    const [logins, liveSessions] = await Promise.all([
      prisma.auditLog.groupBy({
        by: ['userId'],
        where: { tenantId, action: 'LOGIN', userId: { in: userIds } },
        _count: { _all: true },
      }),
      prisma.refreshToken.findMany({
        where: {
          userId: { in: userIds },
          revokedAt: null,
          forceLogoutAt: null,
          expiresAt: { gt: now },
          lastSeenAt: { gte: new Date(now.getTime() - ONLINE_WINDOW_MS) },
        },
        select: { userId: true },
      }),
    ]);
    for (const row of logins) if (row.userId) loginCounts.set(row.userId, row._count._all);
    for (const row of liveSessions) online.add(row.userId);
    return { loginCounts, online };
  }

  async update(id: string, tenantId: string, data: UpdateUserDto): Promise<UserResponseDto> {
    const existing = await usersRepository.findById(id, tenantId);
    if (!existing) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }

    if (data.status !== undefined && data.status !== toUserResponseDto(existing).status) {
      throw new BadRequestError('Use the workspace status action to change access; suspension requires a reason');
    }
    const { status: _status, ...profile } = data;

    const user = await usersRepository.update(id, tenantId, profile);
    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
    return toUserResponseDto(user);
  }

  async updateStatus(id: string, tenantId: string, status: UserStatus, actorId: string, reason?: string): Promise<UserResponseDto> {
    if (status === 'SUSPENDED' || status === 'INACTIVE') return this.suspend(id, tenantId, actorId, reason || '');
    const existing = await usersRepository.findById(id, tenantId);
    if (!existing) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }

    const user = await usersRepository.updateStatus(id, tenantId, status);
    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
    return toUserResponseDto(user);
  }

  async updateRole(id: string, tenantId: string, roleId: string): Promise<UserResponseDto> {
    const existing = await usersRepository.findById(id, tenantId);
    if (!existing) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }

    const role = await usersRepository.findRoleById(roleId, tenantId);
    if (!role) {
      throw new BadRequestError('Role not found');
    }

    const user = await usersRepository.updateRole(id, tenantId, role.id);
    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
    return toUserResponseDto(user);
  }

}

export const usersService = new UsersService();
