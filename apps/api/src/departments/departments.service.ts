import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { hhmmToMinutes } from '../common/time';
import type { DepartmentAdminView, DepartmentView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateDepartmentDto, UpdateDepartmentDto } from './departments.dto';
import { departmentInclude, toDepartmentAdminView, toDepartmentView } from './departments.mapper';

export const newDisplayKey = () => randomBytes(18).toString('base64url');

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(includeInactive = false): Promise<DepartmentView[]> {
    const rows = await this.prisma.department.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: departmentInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(toDepartmentView);
  }

  async listAdmin(): Promise<DepartmentAdminView[]> {
    const rows = await this.prisma.department.findMany({ include: departmentInclude, orderBy: { name: 'asc' } });
    return rows.map(toDepartmentAdminView);
  }

  async get(id: number): Promise<DepartmentView> {
    const d = await this.prisma.department.findUnique({ where: { id }, include: departmentInclude });
    if (!d) throw new NotFoundException('Department not found');
    return toDepartmentView(d);
  }

  async create(dto: CreateDepartmentDto, actor: RequestUser): Promise<DepartmentAdminView> {
    await this.assertHead(dto.headUserId);
    await this.assertDoctor(dto.onDutyDoctorId);
    const d = await this.prisma.department.create({
      data: { ...this.toData(dto), name: dto.name, code: dto.code.toUpperCase(), displayKey: newDisplayKey() },
      include: departmentInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'department.created', entityType: 'Department', entityId: d.id });
    return toDepartmentAdminView(d);
  }

  async update(id: number, dto: UpdateDepartmentDto, actor: RequestUser): Promise<DepartmentAdminView> {
    await this.assertHead(dto.headUserId);
    await this.assertDoctor(dto.onDutyDoctorId);
    const d = await this.prisma.department.update({
      where: { id },
      data: { ...this.toData(dto), name: dto.name, code: dto.code?.toUpperCase(), isActive: dto.isActive },
      include: departmentInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'department.updated', entityType: 'Department', entityId: id, meta: { ...dto } });
    return toDepartmentAdminView(d);
  }

  /** Nurse/admin sets who is on duty — patients with pending results go to this doctor when a consultant leaves. */
  async setOnDuty(id: number, doctorId: number | null, actor: RequestUser): Promise<DepartmentView> {
    await this.assertDoctor(doctorId);
    const d = await this.prisma.department.update({ where: { id }, data: { onDutyDoctorId: doctorId }, include: departmentInclude });
    await this.audit.log({ actorId: actor.id, action: 'department.on_duty_changed', entityType: 'Department', entityId: id, meta: { doctorId } });
    return toDepartmentView(d);
  }

  private toData(dto: CreateDepartmentDto | UpdateDepartmentDto) {
    const toMinute = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : hhmmToMinutes(v));
    const start = toMinute(dto.visitingStart);
    const end = toMinute(dto.visitingEnd);
    if (typeof start === 'number' && typeof end === 'number' && end <= start) {
      throw new BadRequestException('Visiting hours must end after they start');
    }
    return {
      block: dto.block,
      floor: dto.floor,
      room: dto.room,
      directions: dto.directions,
      headUserId: dto.headUserId,
      onDutyDoctorId: dto.onDutyDoctorId,
      visitingStartMinute: start,
      visitingEndMinute: end,
      maxVisitorsPerPatient: dto.maxVisitorsPerPatient,
    };
  }

  private async assertDoctor(userId: number | null | undefined): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isActive: true, role: true } });
    if (!user?.isActive || user.role !== 'DOCTOR') throw new BadRequestException('On-duty doctor must be an active doctor');
  }

  /** Invalidates the TV screen link (e.g. if the URL leaked). */
  async rotateDisplayKey(id: number, actor: RequestUser): Promise<DepartmentAdminView> {
    const d = await this.prisma.department.update({ where: { id }, data: { displayKey: newDisplayKey() }, include: departmentInclude });
    await this.audit.log({ actorId: actor.id, action: 'department.display_key_rotated', entityType: 'Department', entityId: id });
    return toDepartmentAdminView(d);
  }

  private async assertHead(userId: number | null | undefined): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } });
    if (!user?.isActive) throw new BadRequestException('Department head must be an active staff member');
  }
}
