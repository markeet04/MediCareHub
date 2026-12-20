import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { DoctorView, ScheduleView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { hhmmToMinutes, minutesToHhmm } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { secondsToMinutes } from '../users/users.mapper';
import type { CreateScheduleDto, DoctorQueryDto, ScheduleQueryDto, UpdateScheduleDto } from './scheduling.dto';

const scheduleInclude = {
  doctor: { select: { id: true, fullName: true } },
  department: { select: { id: true, name: true } },
} satisfies Prisma.DoctorScheduleInclude;

type ScheduleRow = Prisma.DoctorScheduleGetPayload<{ include: typeof scheduleInclude }>;

const toScheduleView = (s: ScheduleRow): ScheduleView => ({
  id: s.id,
  doctor: s.doctor,
  department: s.department,
  weekday: s.weekday,
  startTime: minutesToHhmm(s.startMinute),
  endTime: minutesToHhmm(s.endMinute),
  room: s.room,
  isActive: s.isActive,
});

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  async listDoctors(q: DoctorQueryDto): Promise<DoctorView[]> {
    const { defaultConsultMinutes } = await this.settings.get();
    const doctors = await this.prisma.user.findMany({
      where: {
        role: Role.DOCTOR,
        isActive: true,
        ...(q.departmentId
          ? { OR: [{ departmentId: q.departmentId }, { schedules: { some: { departmentId: q.departmentId, isActive: true } } }] }
          : {}),
      },
      include: { doctorProfile: true, department: { select: { id: true, name: true } } },
      orderBy: { fullName: 'asc' },
    });
    return doctors.map((d) => ({
      id: d.id,
      fullName: d.fullName,
      specialty: d.doctorProfile?.specialty ?? 'General',
      qualifications: d.doctorProfile?.qualifications ?? null,
      consultationFee: d.doctorProfile?.consultationFee?.toNumber() ?? null,
      avgConsultMinutes: secondsToMinutes(d.doctorProfile?.avgConsultSeconds) ?? defaultConsultMinutes,
      department: d.department,
    }));
  }

  async list(q: ScheduleQueryDto): Promise<ScheduleView[]> {
    const rows = await this.prisma.doctorSchedule.findMany({
      where: { doctorId: q.doctorId, departmentId: q.departmentId },
      include: scheduleInclude,
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    });
    return rows.map(toScheduleView);
  }

  async create(dto: CreateScheduleDto, actor: RequestUser): Promise<ScheduleView> {
    const doctor = await this.prisma.user.findUnique({ where: { id: dto.doctorId }, select: { role: true, isActive: true } });
    if (doctor?.role !== Role.DOCTOR || !doctor.isActive) throw new BadRequestException('doctorId must be an active doctor');

    const window = this.window(dto.startTime, dto.endTime);
    await this.assertNoOverlap(dto.doctorId, dto.weekday, window);

    const row = await this.prisma.doctorSchedule.create({
      data: { doctorId: dto.doctorId, departmentId: dto.departmentId, weekday: dto.weekday, room: dto.room, ...window },
      include: scheduleInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'schedule.created', entityType: 'DoctorSchedule', entityId: row.id });
    return toScheduleView(row);
  }

  async update(id: number, dto: UpdateScheduleDto, actor: RequestUser): Promise<ScheduleView> {
    const existing = await this.prisma.doctorSchedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Schedule not found');

    const window = this.window(dto.startTime ?? minutesToHhmm(existing.startMinute), dto.endTime ?? minutesToHhmm(existing.endMinute));
    const weekday = dto.weekday ?? existing.weekday;
    if (dto.isActive !== false) await this.assertNoOverlap(existing.doctorId, weekday, window, id);

    const row = await this.prisma.doctorSchedule.update({
      where: { id },
      data: { departmentId: dto.departmentId, weekday, room: dto.room, isActive: dto.isActive, ...window },
      include: scheduleInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'schedule.updated', entityType: 'DoctorSchedule', entityId: id, meta: { ...dto } });
    return toScheduleView(row);
  }

  async remove(id: number, actor: RequestUser): Promise<void> {
    // Sessions keep their own copy of times; the FK is SET NULL, so history is preserved.
    await this.prisma.doctorSchedule.delete({ where: { id } });
    await this.audit.log({ actorId: actor.id, action: 'schedule.deleted', entityType: 'DoctorSchedule', entityId: id });
  }

  private window(startTime: string, endTime: string) {
    const startMinute = hhmmToMinutes(startTime);
    const endMinute = hhmmToMinutes(endTime);
    if (endMinute <= startMinute) throw new BadRequestException('endTime must be after startTime');
    return { startMinute, endMinute };
  }

  private async assertNoOverlap(doctorId: number, weekday: number, w: { startMinute: number; endMinute: number }, excludeId?: number) {
    const clash = await this.prisma.doctorSchedule.findFirst({
      where: {
        doctorId,
        weekday,
        isActive: true,
        id: excludeId ? { not: excludeId } : undefined,
        startMinute: { lt: w.endMinute },
        endMinute: { gt: w.startMinute },
      },
    });
    if (clash) throw new ConflictException('This doctor already has a clinic that overlaps this time on that day');
  }
}
