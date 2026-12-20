import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PasswordAlgo, type User } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { ROLE_LABELS, type AuthUser, type LoginResponse, type Role } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { JwtPayload } from '../common/auth/request-user';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';

export interface ClientMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedSession {
  response: LoginResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const REUSE_GRACE_MS = 30_000;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const toAuthUser = (u: User): AuthUser => ({
  id: u.id,
  username: u.username,
  fullName: u.fullName,
  role: u.role,
  departmentId: u.departmentId,
  mustChangePassword: u.mustChangePassword,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(username: string, password: string, meta: ClientMeta, asRole?: Role): Promise<IssuedSession> {
    const user = await this.prisma.user.findUnique({ where: { username: username.toLowerCase() } });
    if (!user || !user.isActive) {
      await this.passwords.burnTime(password);
      await this.audit.log({ actorId: null, action: 'auth.login_failed', meta: { username }, ip: meta.ip });
      throw new UnauthorizedException('Invalid username or password');
    }

    const valid = await this.passwords.verify(password, user.passwordHash, user.passwordAlgo);
    if (!valid) {
      await this.audit.log({ actorId: user.id, action: 'auth.login_failed', entityType: 'User', entityId: user.id, ip: meta.ip });
      throw new UnauthorizedException('Invalid username or password');
    }
    // Each role has its own login card; only checked once the password is proven.
    if (asRole && user.role !== asRole) {
      throw new UnauthorizedException(`This is not a ${ROLE_LABELS[asRole]} account. Go back and choose ${ROLE_LABELS[user.role as Role]}.`);
    }

    // Transparently upgrade legacy hashes imported from the old system.
    const upgrade =
      user.passwordAlgo === PasswordAlgo.SHA256_LEGACY
        ? { passwordHash: await this.passwords.hash(password), passwordAlgo: PasswordAlgo.ARGON2ID }
        : {};
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { ...upgrade, lastLoginAt: new Date() } });

    await this.audit.log({ actorId: user.id, action: 'auth.login', entityType: 'User', entityId: user.id, ip: meta.ip });
    return this.issue(updated, meta);
  }

  /** Rotates the refresh token. Reuse of an already-rotated token revokes every session of that user. */
  async refresh(rawToken: string | undefined, meta: ClientMeta): Promise<IssuedSession> {
    if (!rawToken) throw new UnauthorizedException('Not signed in');
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) }, include: { user: true } });
    if (!stored) throw new UnauthorizedException('Session expired');

    if (stored.revokedAt) {
      // A token rotated moments ago is most likely a concurrent refresh from another tab, not theft.
      if (Date.now() - stored.revokedAt.getTime() < REUSE_GRACE_MS) throw new UnauthorizedException('Session refreshed elsewhere');
      await this.prisma.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ actorId: stored.userId, action: 'auth.refresh_reuse_detected', entityType: 'User', entityId: stored.userId, ip: meta.ip });
      throw new UnauthorizedException('Session expired');
    }
    if (stored.expiresAt < new Date() || !stored.user.isActive) throw new UnauthorizedException('Session expired');

    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return this.issue(stored.user, meta);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({ where: { tokenHash: sha256(rawToken), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async me(userId: number): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException();
    return toAuthUser(user);
  }

  async changePassword(userId: number, current: string, next: string, meta: ClientMeta): Promise<IssuedSession> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.passwords.verify(current, user.passwordHash, user.passwordAlgo))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (current === next) throw new BadRequestException('New password must be different from the current one');
    this.passwords.assertStrong(next, user.username);

    const passwordHash = await this.passwords.hash(next);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      return tx.user.update({
        where: { id: userId },
        data: { passwordHash, passwordAlgo: PasswordAlgo.ARGON2ID, mustChangePassword: false },
      });
    });
    await this.audit.log({ actorId: userId, action: 'auth.password_changed', entityType: 'User', entityId: userId, ip: meta.ip });
    return this.issue(updated, meta);
  }

  /** Revokes all refresh tokens, e.g. after deactivation or an admin password reset. */
  async revokeAll(userId: number): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async issue(user: User, meta: ClientMeta): Promise<IssuedSession> {
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      name: user.fullName,
      role: user.role,
      dept: user.departmentId,
      mcp: user.mustChangePassword,
    };
    const expiresIn = this.config.get('JWT_ACCESS_TTL_SECONDS');
    const accessToken = await this.jwt.signAsync(payload, { expiresIn });

    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.config.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 255),
      },
    });

    return { response: { accessToken, expiresIn, user: toAuthUser(user) }, refreshToken, refreshExpiresAt };
  }
}
