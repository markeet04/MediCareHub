import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { CreateUserResponse, ResetPasswordResponse, UserView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import type { RequestUser } from '../common/auth/request-user';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateUserDto, UpdateUserDto, UserQueryDto } from './users.dto';
import { toUserView, userInclude } from './users.mapper';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  async list(q: UserQueryDto): Promise<UserView[]> {
    const where: Prisma.UserWhereInput = {
      role: q.role,
      departmentId: q.departmentId,
      ...(q.includeInactive ? {} : { isActive: true }),
      ...(q.search
        ? {
            OR: [
              { fullName: { contains: q.search, mode: 'insensitive' } },
              { username: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const users = await this.prisma.user.findMany({ where, include: userInclude, orderBy: [{ role: 'asc' }, { fullName: 'asc' }] });
    return users.map(toUserView);
  }

  async get(id: number): Promise<UserView> {
    const user = await this.prisma.user.findUnique({ where: { id }, include: userInclude });
    if (!user) throw new NotFoundException('User not found');
    return toUserView(user);
  }

  async create(dto: CreateUserDto, actor: RequestUser): Promise<CreateUserResponse> {
    if (dto.role === Role.DOCTOR && !dto.doctorProfile) {
      throw new BadRequestException('doctorProfile is required for doctors');
    }
    const username = dto.username.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { username } })) {
      throw new ConflictException('Username is already taken');
    }
    await this.assertDepartment(dto.departmentId);

    const temporaryPassword = this.passwords.generateTemporary();
    const passwordHash = await this.passwords.hash(temporaryPassword);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          username,
          fullName: dto.fullName,
          phone: dto.phone,
          role: dto.role,
          departmentId: dto.departmentId,
          passwordHash,
          mustChangePassword: true,
          ...(dto.role === Role.DOCTOR && dto.doctorProfile
            ? {
                doctorProfile: {
                  create: {
                    specialty: dto.doctorProfile.specialty,
                    qualifications: dto.doctorProfile.qualifications,
                    consultationFee: dto.doctorProfile.consultationFee,
                  },
                },
              }
            : {}),
        },
        include: userInclude,
      });
      await this.audit.log(
        { actorId: actor.id, action: 'user.created', entityType: 'User', entityId: created.id, meta: { username, role: dto.role } },
        tx,
      );
      return created;
    });

    return { user: toUserView(user), temporaryPassword };
  }

  async update(id: number, dto: UpdateUserDto, actor: RequestUser): Promise<UserView> {
    const existing = await this.prisma.user.findUnique({ where: { id }, include: { doctorProfile: true } });
    if (!existing) throw new NotFoundException('User not found');

    if (id === actor.id && (dto.isActive === false || (dto.role && dto.role !== existing.role))) {
      throw new BadRequestException('You cannot deactivate yourself or change your own role');
    }
    const nextRole = dto.role ?? existing.role;
    if (nextRole === Role.DOCTOR && !existing.doctorProfile && !dto.doctorProfile?.specialty) {
      throw new BadRequestException('doctorProfile.specialty is required when making a user a doctor');
    }
    if (dto.departmentId) await this.assertDepartment(dto.departmentId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          fullName: dto.fullName,
          phone: dto.phone,
          role: dto.role,
          departmentId: dto.departmentId,
          isActive: dto.isActive,
        },
      });
      if (nextRole === Role.DOCTOR && dto.doctorProfile) {
        const { specialty, qualifications, consultationFee } = dto.doctorProfile;
        await tx.doctorProfile.upsert({
          where: { userId: id },
          create: { userId: id, specialty: specialty!, qualifications, consultationFee },
          update: { specialty, qualifications, consultationFee },
        });
      }
      await this.audit.log({ actorId: actor.id, action: 'user.updated', entityType: 'User', entityId: id, meta: { ...dto } }, tx);
      return user;
    });

    if (dto.isActive === false || (dto.role && dto.role !== existing.role)) {
      // Force re-login so the new role/state is reflected in the token.
      await this.auth.revokeAll(updated.id);
    }
    return this.get(id);
  }

  async resetPassword(id: number, actor: RequestUser): Promise<ResetPasswordResponse> {
    const temporaryPassword = this.passwords.generateTemporary();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    await this.prisma.user.update({ where: { id }, data: { passwordHash, passwordAlgo: 'ARGON2ID', mustChangePassword: true } });
    await this.auth.revokeAll(id);
    await this.audit.log({ actorId: actor.id, action: 'user.password_reset', entityType: 'User', entityId: id });
    return { temporaryPassword };
  }

  private async assertDepartment(departmentId: number | null | undefined): Promise<void> {
    if (!departmentId) return;
    const exists = await this.prisma.department.count({ where: { id: departmentId } });
    if (!exists) throw new BadRequestException('Department does not exist');
  }
}
