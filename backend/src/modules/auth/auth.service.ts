import { v4 as uuidv4 } from 'uuid';
import { auditService } from '../audit/audit.service';
import { createHash, randomBytes } from 'crypto';
import { authRepository } from './auth.repository';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  getTokenExpiry,
} from '../../common/utils/jwt';
import { hashPassword, comparePassword } from '../../common/utils/password';
import {
  UnauthorizedError,
  BadRequestError,
  NotFoundError,
  ConflictError,
  ForbiddenError,
} from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import {
  LoginInput,
  RegisterInput,
  SignupInput,
  SignupOtpSendInput,
  SignupOtpVerifyInput,
  AuthResponse,
  TokenResponse,
  ChangePasswordInput,
} from './auth.types';
import { prisma } from '../../config/database';
import { config } from '../../config';
import { logger } from '../../common/utils/logger';
import { getModulesForPermissions } from '../../common/constants/modules';
import { onboardingService } from '../tenants/onboarding.service';
import { settingsManager } from '../settings/settings.manager';
import {
  getFullAccessDefinition,
  getPlanDefinition,
  isSignupPlan,
  normalizeSignupPlan,
} from './signup-access';
import { signupOtpService } from './signup-otp.service';
import { authManager } from './auth.manager';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { getSecurityPolicy, hasMfaProof, sessionDeadline } from '../settings/security-policy';
import { twoStepService, type TwoStepRequired } from './two-step.service';
import { resolveTenantPlanValue } from '../../common/utils/tenant-plan';
import { maskEmail } from '../../common/utils/redact';

// Employees are deactivated (not deleted) when suspended or removed, so a user
// with no active membership is most often a suspended one.
const NO_ACTIVE_MEMBERSHIP_MESSAGE = 'Your access to this workspace is suspended or has been removed. Please contact your administrator.';

export class AuthService {
  /** Last-login timestamp plus an audit LOGIN entry (the Users page counts these). */
  private async recordLogin(
    userId: string,
    tenantId: string,
    metadata: { userAgent?: string; ipAddress?: string } | undefined,
    method: 'password' | 'social' | 'two-step',
  ): Promise<void> {
    await authRepository.updateUser(userId, { lastLoginAt: new Date() });
    await auditService.log({
      tenantId,
      userId,
      action: 'LOGIN',
      module: 'auth',
      entityType: 'User',
      entityId: userId,
      description: 'Signed in',
      ipAddress: metadata?.ipAddress,
      userAgent: metadata?.userAgent,
      newValues: { method },
    });
  }

  async sendSignupOtp(input: SignupOtpSendInput): Promise<{
    channel: 'sms' | 'whatsapp' | 'email';
    expiresIn: number;
    destination: string;
    debugCode?: string;
  }> {
    const existingUser = await authRepository.findUserByEmail(input.email.toLowerCase());

    if (existingUser) {
      throw new ConflictError(
        'An account with this email already exists',
        ErrorCodes.USER_ALREADY_EXISTS
      );
    }

    return signupOtpService.sendOtp(input);
  }

  async verifySignupOtp(input: SignupOtpVerifyInput): Promise<{
    verified: true;
    expiresIn: number;
  }> {
    return signupOtpService.verifyOtp(input);
  }

  /**
   * Login user with email and password
   */
  async login(
    input: LoginInput,
    metadata: { userAgent?: string; ipAddress?: string }
  ): Promise<AuthResponse | TwoStepRequired> {
    const user = await authRepository.findUserByEmail(input.email.toLowerCase());

    if (!user) {
      throw new UnauthorizedError(
        'Invalid email or password',
        ErrorCodes.AUTH_INVALID_CREDENTIALS
      );
    }

    // Check user status
    if (user.status === 'SUSPENDED') {
      throw new UnauthorizedError(
        'Your account has been suspended',
        ErrorCodes.AUTH_USER_SUSPENDED
      );
    }

    if (user.status === 'INACTIVE') {
      throw new UnauthorizedError(
        'Your account is inactive',
        ErrorCodes.AUTH_USER_INACTIVE
      );
    }

    if (user.status === 'PENDING_VERIFICATION' && !user.emailVerified) {
      throw new UnauthorizedError(
        'Please verify your email before logging in',
        ErrorCodes.AUTH_USER_NOT_VERIFIED
      );
    }

    // Verify password
    const isPasswordValid = await comparePassword(input.password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedError(
        'Invalid email or password',
        ErrorCodes.AUTH_INVALID_CREDENTIALS
      );
    }

    // Get the first active employee (for now - could be extended to handle multiple tenants)
    const employee = user.employees[0];

    if (!employee) {
      throw new UnauthorizedError(
        NO_ACTIVE_MEMBERSHIP_MESSAGE,
        ErrorCodes.TENANT_ACCESS_DENIED
      );
    }

    // Check tenant status
    if (employee.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedError(
        'Your organization has been suspended',
        ErrorCodes.TENANT_SUSPENDED
      );
    }

    await settingsManager.assertIpAllowed(employee.tenantId, metadata.ipAddress);

    const policy = await getSecurityPolicy(employee.tenantId);
    if (policy.enforce2FA) return twoStepService.start(user, employee.tenantId, { purpose: 'login', policyVersion: policy.mfaVersion! });

    // Generate tokens (tenantId + role from DB, not frontend)
    const tokens = await this.generateTokens(
      user.id,
      user.email,
      employee.tenantId,
      employee.id,
      employee.role.name,
      metadata
    );

    // Get permissions
    const permissions = employee.role.permissions.map(
      (rp) => rp.permission.code
    );

    // Get sidebar modules based on permissions
    const sidebarModules = getModulesForPermissions(permissions);

    await this.recordLogin(user.id, employee.tenantId, metadata, 'password');

    logger.info(`User logged in: ${maskEmail(user.email)}`, { userId: user.id, tenantId: employee.tenantId });

    return this.buildAuthResponse({
      user,
      employee,
      tokens,
      permissions,
      sidebarModules,
    });
  }

  async loginWithSocialEmail(
    email: string,
    metadata: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResponse | TwoStepRequired> {
    const user = await authRepository.findUserByEmail(email.toLowerCase());
    if (!user) {
      throw new UnauthorizedError('No ZODO account exists for this email. Create an account first.');
    }
    if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
      throw new UnauthorizedError('This account is not active');
    }

    if (!user.emailVerified || user.status === 'PENDING_VERIFICATION') {
      await authRepository.updateUser(user.id, {
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt || new Date(),
        status: 'ACTIVE',
      });
    }

    const employee = user.employees[0];
    if (!employee) {
      throw new UnauthorizedError(NO_ACTIVE_MEMBERSHIP_MESSAGE, ErrorCodes.TENANT_ACCESS_DENIED);
    }
    if (employee.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedError('Your organization has been suspended', ErrorCodes.TENANT_SUSPENDED);
    }

    await settingsManager.assertIpAllowed(employee.tenantId, metadata.ipAddress);
    const policy = await getSecurityPolicy(employee.tenantId);
    if (policy.enforce2FA) return twoStepService.start(user, employee.tenantId, { purpose: 'login', policyVersion: policy.mfaVersion! });
    const tokens = await this.generateTokens(
      user.id,
      user.email,
      employee.tenantId,
      employee.id,
      employee.role.name,
      metadata,
    );
    const permissions = employee.role.permissions.map((rp) => rp.permission.code);
    const sidebarModules = getModulesForPermissions(permissions);
    await this.recordLogin(user.id, employee.tenantId, metadata, 'social');

    logger.info('User logged in with a social identity provider', { userId: user.id, tenantId: employee.tenantId });
    return this.buildAuthResponse({ user, employee, tokens, permissions, sidebarModules });
  }

  async verifyTwoStep(challengeId: string, code: string, metadata: { userAgent?: string; ipAddress?: string }, activation?: { userId: string; tenantId: string; sessionId: string }): Promise<AuthResponse> {
    const challenge = await twoStepService.consume(challengeId, code, activation
      ? { purpose: 'activation', ...activation } : { purpose: 'login' });
    const user = await authRepository.findUserById(challenge.userId);
    const employee = user?.employees.find((entry) => entry.tenantId === challenge.tenantId && entry.isActive);
    if (!user || user.status !== 'ACTIVE' || user.email !== challenge.email || !employee || employee.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedError('Your account or workspace access has changed. Please sign in again.');
    }
    await settingsManager.assertIpAllowed(employee.tenantId, metadata.ipAddress);
    const policy = await getSecurityPolicy(employee.tenantId);
    if (activation ? policy.enforce2FA : (!policy.enforce2FA || policy.mfaVersion !== challenge.policyVersion)) {
      throw new UnauthorizedError('The security policy changed. Please start verification again.');
    }
    const tokens = await this.generateTokens(user.id, user.email, employee.tenantId, employee.id, employee.role.name, metadata, {
      mfaVersion: activation ? challenge.id : challenge.policyVersion!, twoStepVerifiedAt: Date.now(), mfaActivationProof: Boolean(activation),
    });
    await this.recordLogin(user.id, employee.tenantId, metadata, 'two-step');
    const permissions = employee.role.permissions.map((rp) => rp.permission.code);
    return this.buildAuthResponse({ user, employee, tokens, permissions, sidebarModules: getModulesForPermissions(permissions) });
  }

  /**
   * Register a new user and optionally create a new tenant
   */
  async register(input: RegisterInput): Promise<AuthResponse> {
    const existingUser = await authRepository.findUserByEmail(input.email.toLowerCase());

    if (existingUser) {
      throw new ConflictError(
        'An account with this email already exists',
        ErrorCodes.USER_ALREADY_EXISTS
      );
    }

    // Hash password
    const passwordHash = await hashPassword(input.password);

    // Create user and tenant in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create user
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          status: 'ACTIVE',
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      });

      // Create tenant
      const tenantName = input.tenantName || `${input.firstName}'s Organization`;
      const tenantSlug = input.tenantSlug || this.generateSlug(tenantName);

      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          slug: tenantSlug,
          status: 'TRIAL',
        },
      });

      // ── ONBOARDING: seed roles, permissions, lead sources, tags, settings ──
      const onboarding = await onboardingService.seedTenant(tx, tenant.id);

      // Create employee record linked to Owner role
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          tenantId: tenant.id,
          roleId: onboarding.roles.owner,
          isActive: true,
        },
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
          tenant: {
            include: {
              subscription: true,
            },
          },
        },
      });

      // Update user with tenant reference
      await tx.user.update({
        where: { id: user.id },
        data: { tenantId: tenant.id },
      });

      // Create user preferences
      await tx.userPreferences.create({
        data: {
          userId: user.id,
        },
      });

      return { user, employee, tenant };
    });

    // Generate tokens (tenantId + role from DB)
    const tokens = await this.generateTokens(
      result.user.id,
      result.user.email,
      result.tenant.id,
      result.employee.id,
      result.employee.role.name,
      {}
    );

    // Get permissions
    const permissions = result.employee.role.permissions.map(
      (rp) => rp.permission.code
    );

    // Get sidebar modules
    const sidebarModules = getModulesForPermissions(permissions);

    logger.info(`New user registered: ${maskEmail(result.user.email)}`, {
      userId: result.user.id,
      tenantId: result.tenant.id
    });

    return this.buildAuthResponse({
      user: result.user,
      employee: result.employee,
      tokens,
      permissions,
      sidebarModules,
    });
  }

  async signup(input: SignupInput): Promise<AuthResponse> {
    const email = input.email.toLowerCase();
    const phone = input.phone.trim();
    const plan = normalizeSignupPlan(input.plan);
    const planDefinition = getPlanDefinition(plan);

    const existingUser = await authRepository.findUserByEmail(email);

    if (existingUser) {
      throw new ConflictError(
        'An account with this email already exists',
        ErrorCodes.USER_ALREADY_EXISTS
      );
    }

    signupOtpService.assertVerified(email, phone);

    const { firstName, lastName } = this.splitFullName(input.name);
    const passwordHash = await hashPassword(input.password);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
          phone,
          status: 'ACTIVE',
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      });

      const tenant = await tx.tenant.create({
        data: {
          name: input.companyName.trim(),
          slug: this.generateSlug(input.companyName),
          status: 'TRIAL',
          subscriptionTier: plan,
        },
      });

      const onboarding = await onboardingService.seedTenant(tx, tenant.id, {
        enabledModules: planDefinition.enabledModules,
        settingsOverrides: {
          plan,
          companyType: input.companyType,
          country: input.country.trim(),
          phone,
          uiFeatures: planDefinition.uiFeatures,
          crmFeatures: planDefinition.crmFeatures,
        },
      });

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planType: plan.toUpperCase(),
          billingCycle: 'MONTHLY',
          status: 'TRIAL',
          nextBillingDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          tenantId: tenant.id,
          roleId: onboarding.roles.admin,
          isActive: true,
        },
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
          tenant: {
            include: {
              subscription: true,
            },
          },
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { tenantId: tenant.id },
      });

      await tx.userPreferences.create({
        data: {
          userId: user.id,
        },
      });

      return { user, employee };
    });

    signupOtpService.consumeVerification(email, phone);

    const tokens = await this.generateTokens(
      result.user.id,
      result.user.email,
      result.employee.tenantId,
      result.employee.id,
      result.employee.role.name,
      {}
    );

    const permissions = result.employee.role.permissions.map(
      (rp) => rp.permission.code
    );
    const sidebarModules = getModulesForPermissions(permissions);

    logger.info(`New signup completed: ${maskEmail(result.user.email)}`, {
      userId: result.user.id,
      tenantId: result.employee.tenantId,
      plan,
    });

    return this.buildAuthResponse({
      user: result.user,
      employee: result.employee,
      tokens,
      permissions,
      sidebarModules,
    });
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(
    refreshToken: string,
    metadata: { userAgent?: string; ipAddress?: string }
  ): Promise<TokenResponse> {
    const storedToken = await authRepository.findRefreshToken(refreshToken);

    if (!storedToken) {
      throw new UnauthorizedError(
        'Invalid refresh token',
        ErrorCodes.AUTH_REFRESH_TOKEN_INVALID
      );
    }

    // Check if token is revoked
    if (storedToken.revokedAt) {
      await authRepository.revokeAllUserRefreshTokens(storedToken.userId);

      logger.warn('Refresh token reuse detected', {
        userId: storedToken.userId,
        tokenId: storedToken.id,
      });

      throw new UnauthorizedError(
        'Invalid refresh token',
        ErrorCodes.AUTH_REFRESH_TOKEN_INVALID
      );
    }

    // Check if token is expired
    if (storedToken.expiresAt <= new Date() || storedToken.forceLogoutAt) {
      throw new UnauthorizedError(
        'Refresh token has expired',
        ErrorCodes.AUTH_REFRESH_TOKEN_EXPIRED
      );
    }

    // Verify the JWT
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
      if (decoded.type !== 'refresh' || decoded.userId !== storedToken.userId || decoded.sessionId !== storedToken.id) {
        throw new Error('Token context mismatch');
      }
    } catch (error) {
      throw new UnauthorizedError(
        'Invalid refresh token',
        ErrorCodes.AUTH_REFRESH_TOKEN_INVALID
      );
    }

    const user = storedToken.user;
    const employee = user.employees.find((entry) => entry.tenantId === decoded.tenantId && entry.isActive);

    if (!employee || user.status !== 'ACTIVE' || employee.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedError(
        NO_ACTIVE_MEMBERSHIP_MESSAGE,
        ErrorCodes.TENANT_ACCESS_DENIED
      );
    }

    await settingsManager.assertIpAllowed(employee.tenantId, metadata.ipAddress);
    const policy = await getSecurityPolicy(employee.tenantId);
    const deadline = sessionDeadline(storedToken, policy.sessionTimeoutMinutes);
    if (deadline <= new Date()) throw new UnauthorizedError('Your session has expired. Please log in again.');

    // Generate new tokens (token rotation — tenantId + role from DB)
    const newTokens = await this.generateTokens(
      user.id,
      user.email,
      employee.tenantId,
      employee.id,
      employee.role?.name || '',
      metadata,
      { mfaVersion: decoded.mfaVersion, twoStepVerifiedAt: decoded.twoStepVerifiedAt,
        lastSeenAt: storedToken.lastSeenAt, expiresAt: deadline }
    );

    // Revoke old refresh token
    await authRepository.revokeRefreshToken(refreshToken, newTokens.refreshToken);

    return newTokens;
  }

  /**
   * Logout user by revoking refresh token
   */
  async logout(refreshToken: string): Promise<void> {
    const storedToken = await authRepository.findRefreshToken(refreshToken);

    if (storedToken && !storedToken.revokedAt) {
      await authRepository.revokeRefreshToken(refreshToken);
      logger.info('User logged out', { userId: storedToken.userId });
    }
  }

  /**
   * Logout from all devices
   */
  async logoutAll(userId: string): Promise<void> {
    await authRepository.revokeAllUserRefreshTokens(userId);
    logger.info('User logged out from all devices', { userId });
  }

  /**
   * Change password
   */
  async changePassword(
    userId: string,
    input: ChangePasswordInput
  ): Promise<void> {
    const user = await authRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.USER_NOT_FOUND);
    }

    // Verify current password
    const isPasswordValid = await comparePassword(
      input.currentPassword,
      user.passwordHash
    );

    if (!isPasswordValid) {
      throw new BadRequestError(
        'Current password is incorrect',
        ErrorCodes.AUTH_INVALID_CREDENTIALS
      );
    }

    // Hash new password
    const newPasswordHash = await hashPassword(input.newPassword);

    // Update password and revoke all refresh tokens
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash: newPasswordHash,
          passwordChangedAt: new Date(),
        },
      }),
      prisma.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      }),
    ]);

    logger.info(`Password changed for user: ${maskEmail(user.email)}`, { userId });
  }

  /**
   * Get current user profile with permissions and sidebar modules
   */
  async getProfile(userId: string, tenantId: string): Promise<any> {
    const employee = await authRepository.findEmployeeWithPermissions(userId, tenantId);

    if (!employee) {
      throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
    }

    const user = await authRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.USER_NOT_FOUND);
    }

    const permissions = employee.role.permissions.map(
      (rp) => rp.permission.code
    );

    const sidebarModules = getModulesForPermissions(permissions);

    // Build allowedModules from permissions (unique module names)
    const allowedModules = [...new Set(
      employee.role.permissions.map((rp) => rp.permission.module)
    )];

    // Load data-level access
    const roleName = employee.role.name;
    let dataAccess: { hasFullAccess: boolean; clientIds: string[]; projectIds: string[] } = {
      hasFullAccess: roleName === 'Owner' || roleName === 'Admin',
      clientIds: [],
      projectIds: [],
    };

    if (!dataAccess.hasFullAccess) {
      const accessRows = await prisma.userAccess.findMany({
        where: { employeeId: employee.id, tenantId },
        select: { clientId: true, projectId: true },
      });
      dataAccess.clientIds = accessRows.filter((r) => r.clientId).map((r) => r.clientId!);
      dataAccess.projectIds = accessRows.filter((r) => r.projectId).map((r) => r.projectId!);
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatar: user.avatar,
        phone: user.phone,
      },
      employee: {
        id: employee.id,
        employeeNumber: employee.employeeNumber,
        department: employee.department,
        position: employee.position,
        role: {
          id: employee.role.id,
          name: employee.role.name,
        },
      },
      tenant: {
        ...this.buildTenantPayload(employee.tenant),
        logo: employee.tenant.logo,
      },
      permissions,
      allowedModules,
      sidebarModules,
      dataAccess,
    };
  }

  /**
   * Switch tenant for users with multiple tenant memberships.
   *
   * Security: Verifies user is an active employee of the target tenant
   * via DB lookup. Returns 403 Forbidden if not a member.
   * Issues a new JWT scoped to the validated target tenant.
   */
  async switchTenant(
    userId: string,
    targetTenantId: string,
    metadata: { userAgent?: string; ipAddress?: string; sourceTenantId?: string }
  ): Promise<AuthResponse | TwoStepRequired> {
    const user = await authRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.USER_NOT_FOUND);
    }

    // ── DB ownership check: user must be an active employee of target tenant
    const employee = user.employees.find(
      (emp) => emp.tenantId === targetTenantId && emp.isActive
    );

    if (!employee) {
      logger.warn('Tenant switch denied — user is not a member', {
        userId: user.id,
        email: user.email,
        targetTenantId,
        sourceTenantId: metadata.sourceTenantId,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
      });
      throw new ForbiddenError(
        'You do not have access to this organization',
        ErrorCodes.TENANT_ACCESS_DENIED
      );
    }

    // Get full employee details with permissions
    const employeeWithPermissions = await authRepository.findEmployeeWithPermissions(
      userId,
      targetTenantId
    );

    if (!employeeWithPermissions) {
      throw new NotFoundError('Employee not found', ErrorCodes.EMPLOYEE_NOT_FOUND);
    }

    // Check tenant status
    if (employeeWithPermissions.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedError(
        'This organization has been suspended',
        ErrorCodes.TENANT_SUSPENDED
      );
    }

    await settingsManager.assertIpAllowed(targetTenantId, metadata.ipAddress);
    if (user.status !== 'ACTIVE') throw new UnauthorizedError('This account is not active');

    const policy = await getSecurityPolicy(targetTenantId);
    if (policy.enforce2FA) return twoStepService.start(user, targetTenantId, { purpose: 'login', policyVersion: policy.mfaVersion! });

    // Generate new tokens for the target tenant (role from DB)
    const tokens = await this.generateTokens(
      user.id,
      user.email,
      targetTenantId,
      employeeWithPermissions.id,
      employeeWithPermissions.role.name,
      metadata
    );

    // Get permissions
    const permissions = employeeWithPermissions.role.permissions.map(
      (rp) => rp.permission.code
    );

    const sidebarModules = getModulesForPermissions(permissions);

    logger.info('Tenant switch successful', {
      userId: user.id,
      email: user.email,
      sourceTenantId: metadata.sourceTenantId || 'none',
      targetTenantId,
      targetTenantName: employeeWithPermissions.tenant.name,
      targetRole: employeeWithPermissions.role.name,
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
    });

    return this.buildAuthResponse({
      user,
      employee: employeeWithPermissions,
      tokens,
      permissions,
      sidebarModules,
    });
  }

  /**
   * Get list of tenants user has access to
   */
  async getUserTenants(userId: string): Promise<any[]> {
    const user = await authRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundError('User not found', ErrorCodes.USER_NOT_FOUND);
    }

    return user.employees
      .filter((emp) => emp.isActive)
      .map((emp) => ({
        tenantId: emp.tenant.id,
        tenantName: emp.tenant.name,
        tenantSlug: emp.tenant.slug,
        tenantLogo: emp.tenant.logo,
        role: emp.role.name,
        employeeId: emp.id,
      }));
  }

  /**
   * Verify email address (for email verification flow)
   */
  async verifyEmail(token: string): Promise<void> {
    // This would typically involve:
    // 1. Decoding the verification token
    // 2. Finding the user
    // 3. Marking email as verified
    // For now, this is a stub - implement based on your verification token strategy

    // Example implementation:
    // const decoded = verifyEmailToken(token);
    // await authRepository.updateUser(decoded.userId, {
    //   emailVerified: true,
    //   emailVerifiedAt: new Date(),
    //   status: 'ACTIVE',
    // });

    logger.info('Email verification requested', { token: token.substring(0, 10) + '...' });
    throw new BadRequestError('Email verification not implemented');
  }

  /**
   * Request password reset
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await authRepository.findUserByEmail(email.toLowerCase());

    if (!user) {
      // Don't reveal if user exists or not
      logger.info('Password reset requested for non-existent email', { email: maskEmail(email) });
      return;
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      prisma.passwordResetToken.create({
        data: { tokenHash, userId: user.id, expiresAt },
      }),
    ]);

    const resetUrl = new URL('/reset-password', config.frontend.url);
    resetUrl.searchParams.set('token', token);
    const safeName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'there';
    const delivery = await tenantMailerService.sendSignupEmail({
      to: user.email,
      subject: 'Reset your ZODO password',
      text: `Hi ${safeName},\n\nUse this link to reset your ZODO password. It expires in 60 minutes:\n${resetUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
      html: `
        <h2>Reset your ZODO password</h2>
        <p>Hi ${safeName.replace(/[<>&"']/g, '')},</p>
        <p>Use the secure link below to choose a new password. The link expires in 60 minutes and can only be used once.</p>
        <p><a href="${resetUrl.toString()}">Reset password</a></p>
        <p>If you did not request this, you can safely ignore this email.</p>
      `,
    }).catch(() => ({ sent: false }));

    if (!delivery.sent) {
      logger.error('Password reset email delivery failed', { userId: user.id });
    } else {
      logger.info('Password reset email sent', { userId: user.id });
    }
  }

  /**
   * Reset password using reset token
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) {
      throw new BadRequestError('This password reset link is invalid or has expired');
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetRecord.id,
          userId: resetRecord.userId,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestError('This password reset link is invalid or has expired');
      }

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash, passwordChangedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'password_reset' },
      });
    });

    logger.info('Password reset completed', { userId: resetRecord.userId });
  }

  /**
   * Generate access and refresh tokens
   */
  private async generateTokens(
    userId: string,
    email: string,
    tenantId: string,
    employeeId: string,
    role: string,
    metadata: { userAgent?: string; ipAddress?: string },
    sessionLimits: { lastSeenAt?: Date; expiresAt?: Date; mfaVersion?: string; twoStepVerifiedAt?: number; mfaActivationProof?: boolean } = {},
  ): Promise<TokenResponse> {
    const policy = await getSecurityPolicy(tenantId);
    if (!hasMfaProof(policy, sessionLimits)) throw new UnauthorizedError('Two-step verification is required. Please sign in again.', 'TWO_STEP_REQUIRED');
    const sessionId = uuidv4();
    const tokenPayload = {
      userId,
      email,
      tenantId,
      employeeId,
      sessionId,
      role,
      mfaVersion: sessionLimits.mfaVersion,
      twoStepVerifiedAt: sessionLimits.twoStepVerifiedAt,
      mfaActivationProof: sessionLimits.mfaActivationProof === true,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    // Calculate expiry
    const expiresAt = getTokenExpiry(refreshToken);
    const sessionTimeoutMinutes = policy.sessionTimeoutMinutes;

    if (!expiresAt) {
      throw new Error('Failed to generate token expiry');
    }

    const sessionExpiry = new Date(Date.now() + sessionTimeoutMinutes * 60 * 1000);
    const effectiveExpiry = new Date(Math.min(expiresAt.getTime(), sessionExpiry.getTime(), sessionLimits.expiresAt?.getTime() ?? Infinity));

    // Store refresh token
    await authRepository.createRefreshToken({
      id: sessionId,
      token: refreshToken,
      userId,
      expiresAt: effectiveExpiry,
      lastSeenAt: sessionLimits.lastSeenAt || new Date(),
      userAgent: metadata.userAgent,
      ipAddress: metadata.ipAddress,
    });

    await authManager.scheduleForcedLogoutForOtherSessions(
      userId,
      sessionId,
      new Date(Date.now() + 30 * 1000),
    );

    // Parse access token expiry for response
    const accessExpiresAt = getTokenExpiry(accessToken);
    const expiresIn = accessExpiresAt
      ? Math.floor((accessExpiresAt.getTime() - Date.now()) / 1000)
      : 900; // Default 15 minutes

    return {
      accessToken,
      refreshToken,
      expiresIn,
      tokenType: 'Bearer',
    };
  }

  /**
   * Generate URL-safe slug from string
   */
  private generateSlug(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50) + '-' + uuidv4().substring(0, 8);
  }

  private splitFullName(name: string): { firstName: string; lastName: string } {
    const parts = name
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    return {
      firstName: parts[0] || 'Admin',
      lastName: parts.slice(1).join(' ') || 'User',
    };
  }

  private normalizeStringArray(values: unknown): string[] | undefined {
    if (!Array.isArray(values)) {
      return undefined;
    }

    const normalized = values
      .map((value) => String(value).trim())
      .filter(Boolean);

    return normalized.length ? Array.from(new Set(normalized)) : undefined;
  }

  private resolveTenantAccess(tenant: {
    subscriptionTier?: string | null;
    settings?: unknown;
    subscription?: { planType?: string | null } | null;
  }): {
    plan: string;
    availableModules: string[];
    availableFeatures: string[];
    enabledModules: string[];
    enabledFeatures: string[];
  } {
    const settings =
      tenant.settings && typeof tenant.settings === 'object'
        ? (tenant.settings as Record<string, unknown>)
        : {};

    const configuredModules = this.normalizeStringArray(settings.enabledModules);
    const configuredFeatures = this.normalizeStringArray(settings.uiFeatures);
    const rawPlan = resolveTenantPlanValue(tenant);

    if (isSignupPlan(rawPlan)) {
      const planDefinition = getPlanDefinition(rawPlan);
      return {
        plan: rawPlan,
        availableModules: [...planDefinition.enabledModules],
        availableFeatures: [...planDefinition.uiFeatures],
        enabledModules: configuredModules || [...planDefinition.enabledModules],
        enabledFeatures: configuredFeatures || [...planDefinition.uiFeatures],
      };
    }

    const fullAccess = getFullAccessDefinition();
    return {
      plan: rawPlan || 'legacy',
      availableModules: [...fullAccess.enabledModules],
      availableFeatures: [...fullAccess.uiFeatures],
      enabledModules: configuredModules || [...fullAccess.enabledModules],
      enabledFeatures: configuredFeatures || [...fullAccess.uiFeatures],
    };
  }

  private buildTenantPayload(tenant: {
    id: string;
    name: string;
    slug: string;
    settings?: unknown;
    subscriptionTier?: string | null;
    onboardingCompleted?: boolean;
    subscription?: { planType?: string | null } | null;
  }): {
    id: string;
    name: string;
    slug: string;
    plan: string;
    companyType?: string;
    country?: string;
    onboardingCompleted: boolean;
    availableModules: string[];
    availableFeatures: string[];
    enabledModules: string[];
    enabledFeatures: string[];
  } {
    const settings =
      tenant.settings && typeof tenant.settings === 'object'
        ? (tenant.settings as Record<string, unknown>)
        : {};
    const access = this.resolveTenantAccess(tenant);

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      plan: access.plan,
      companyType: typeof settings.companyType === 'string' ? settings.companyType : undefined,
      country: typeof settings.country === 'string' ? settings.country : undefined,
      onboardingCompleted:
        tenant.onboardingCompleted === true ||
        settings.onboardingCompleted === true,
      availableModules: access.availableModules,
      availableFeatures: access.availableFeatures,
      enabledModules: access.enabledModules,
      enabledFeatures: access.enabledFeatures,
    };
  }

  private buildAuthResponse(params: {
    user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      avatar?: string | null;
    };
    employee: {
      id: string;
      department?: string | null;
      position?: string | null;
      role: {
        id: string;
        name: string;
      };
      tenant: {
        id: string;
        name: string;
        slug: string;
        settings?: unknown;
        subscriptionTier?: string | null;
        onboardingCompleted?: boolean;
        subscription?: { planType?: string | null } | null;
      };
    };
    tokens: TokenResponse;
    permissions: string[];
    sidebarModules: string[];
  }): AuthResponse {
    return {
      user: {
        id: params.user.id,
        email: params.user.email,
        firstName: params.user.firstName,
        lastName: params.user.lastName,
        avatar: params.user.avatar || undefined,
      },
      employee: {
        id: params.employee.id,
        role: {
          id: params.employee.role.id,
          name: params.employee.role.name,
        },
        department: params.employee.department || undefined,
        position: params.employee.position || undefined,
      },
      tenant: this.buildTenantPayload(params.employee.tenant),
      token: params.tokens.accessToken,
      tokens: params.tokens,
      permissions: params.permissions,
      sidebarModules: params.sidebarModules,
    };
  }

  /**
   * Clean up expired refresh tokens (for scheduled job)
   */
  async cleanupExpiredTokens(): Promise<number> {
    const result = await authRepository.deleteExpiredRefreshTokens();
    logger.info(`Cleaned up ${result.count} expired refresh tokens`);
    return result.count;
  }
}

// Export singleton instance
export const authService = new AuthService();
