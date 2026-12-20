import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ComplaintEventType, ComplaintStatus, Prisma, Role, type Complaint } from '@prisma/client';
import {
  Rooms,
  SocketEvent,
  type ComplaintDetail,
  type ComplaintView,
  type Paginated,
  type PublicQrLocationView,
  type SubmitComplaintResponse,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { paginate } from '../common/validation';
import { PrismaService, type Tx } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import type { AssignComplaintDto, ComplaintQueryDto, StaffCreateComplaintDto, SubmitComplaintDto } from './complaints.dto';
import { ComplaintAssignedEvent, ComplaintCreatedEvent, ComplaintResolvedEvent } from './complaints.events';
import { ComplaintTimers } from './complaints.timers';

export const complaintInclude = {
  department: { select: { id: true, name: true, headUserId: true } },
  qrLocation: { select: { id: true, label: true } },
  assignee: { select: { id: true, fullName: true } },
} satisfies Prisma.ComplaintInclude;

type ComplaintRow = Prisma.ComplaintGetPayload<{ include: typeof complaintInclude }>;

const OPEN_STATUSES: ComplaintStatus[] = [ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS];

export function toComplaintView(c: ComplaintRow, now = new Date()): ComplaintView {
  return {
    id: c.id,
    ticketNo: c.ticketNo,
    description: c.description,
    phone: c.phone,
    staffNamed: c.staffNamed,
    status: c.status,
    department: c.department ? { id: c.department.id, name: c.department.name } : null,
    location: c.qrLocation,
    assignee: c.assignee,
    dueAt: c.dueAt.toISOString(),
    isOverdue: c.status !== ComplaintStatus.RESOLVED && c.dueAt < now,
    escalatedAt: c.escalatedAt?.toISOString() ?? null,
    resolution: c.resolution,
    resolvedAt: c.resolvedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  };
}

@Injectable()
export class ComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly timers: ComplaintTimers,
    private readonly events: EventEmitter2,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
  ) {}

  // ───────── public (QR) ─────────

  async publicLocation(code: string): Promise<PublicQrLocationView> {
    const loc = await this.prisma.qrLocation.findFirst({
      where: { code, isActive: true },
      include: { department: { select: { name: true } } },
    });
    if (!loc) throw new NotFoundException('This QR code is not active');
    const { hospitalName } = await this.settings.get();
    return { code: loc.code, label: loc.label, type: loc.type, department: loc.department?.name ?? null, hospitalName };
  }

  async submitPublic(dto: SubmitComplaintDto): Promise<SubmitComplaintResponse> {
    const c = await this.create(dto, null);
    return { ticketNo: c.ticketNo, slaHours: (await this.settings.get()).complaintSlaHours };
  }

  // ───────── staff ─────────

  async createByStaff(dto: StaffCreateComplaintDto, user: RequestUser): Promise<ComplaintView> {
    const c = await this.create(dto, user, dto.departmentId);
    return this.view(c.id);
  }

  async list(q: ComplaintQueryDto, user: RequestUser): Promise<Paginated<ComplaintView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const now = new Date();
    const where: Prisma.ComplaintWhereInput = {
      AND: [
        this.visibility(user),
        {
          status: q.status,
          departmentId: q.departmentId,
          ...(q.open ? { status: { in: OPEN_STATUSES } } : {}),
          ...(q.assignedToMe ? { assigneeId: user.id } : {}),
          ...(q.overdue ? { status: { in: OPEN_STATUSES }, dueAt: { lt: now } } : {}),
          ...(q.search
            ? {
                OR: [
                  { ticketNo: { contains: q.search, mode: 'insensitive' } },
                  { description: { contains: q.search, mode: 'insensitive' } },
                  { staffNamed: { contains: q.search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.complaint.findMany({ where, include: complaintInclude, orderBy: [{ status: 'asc' }, { dueAt: 'asc' }], skip, take }),
      this.prisma.complaint.count({ where }),
    ]);
    return { items: rows.map((r) => toComplaintView(r, now)), total, page, pageSize };
  }

  async detail(id: number, user: RequestUser): Promise<ComplaintDetail> {
    const c = await this.loadVisible(id, user);
    const events = await this.prisma.complaintEvent.findMany({
      where: { complaintId: id },
      include: { actor: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      ...toComplaintView(c),
      events: events.map((e) => ({ id: e.id, type: e.type, note: e.note, actor: e.actor, createdAt: e.createdAt.toISOString() })),
    };
  }

  async assign(id: number, dto: AssignComplaintDto, user: RequestUser): Promise<ComplaintView> {
    const c = await this.loadVisible(id, user);
    this.assertCanManage(c, user, true);
    if (!dto.departmentId && !dto.assigneeId) throw new BadRequestException('Provide a department and/or an assignee');

    let assigneeId = dto.assigneeId;
    if (dto.departmentId && !assigneeId) {
      const dept = await this.prisma.department.findUnique({ where: { id: dto.departmentId }, select: { headUserId: true } });
      if (!dept) throw new BadRequestException('Department does not exist');
      assigneeId = dept.headUserId ?? undefined;
    }
    if (assigneeId) {
      const assignee = await this.prisma.user.findUnique({ where: { id: assigneeId }, select: { isActive: true, fullName: true } });
      if (!assignee?.isActive) throw new BadRequestException('Assignee must be an active staff member');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({ where: { id }, data: { departmentId: dto.departmentId, assigneeId: assigneeId ?? null } });
      await this.addEvent(tx, id, ComplaintEventType.ASSIGNED, user.id, await this.assignmentNote(tx, dto.departmentId, assigneeId));
    });
    if (assigneeId && assigneeId !== user.id) this.events.emit(ComplaintAssignedEvent.key, new ComplaintAssignedEvent(id, assigneeId));
    return this.afterChange(id, user, 'complaint.assigned');
  }

  async addNote(id: number, note: string, user: RequestUser): Promise<ComplaintView> {
    const c = await this.loadVisible(id, user);
    this.assertCanManage(c, user);
    await this.prisma.$transaction(async (tx) => this.addEvent(tx, id, ComplaintEventType.NOTE, user.id, note));
    return this.afterChange(id, user, 'complaint.note');
  }

  async start(id: number, user: RequestUser): Promise<ComplaintView> {
    const c = await this.loadVisible(id, user);
    this.assertCanManage(c, user);
    if (c.status !== ComplaintStatus.OPEN) throw new BadRequestException('Only open complaints can be started');
    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({ where: { id }, data: { status: ComplaintStatus.IN_PROGRESS, assigneeId: c.assigneeId ?? user.id } });
      await this.addEvent(tx, id, ComplaintEventType.STATUS_CHANGED, user.id, 'Investigation started');
    });
    return this.afterChange(id, user, 'complaint.started');
  }

  async resolve(id: number, resolution: string, user: RequestUser): Promise<ComplaintView> {
    const c = await this.loadVisible(id, user);
    this.assertCanManage(c, user);
    if (c.status === ComplaintStatus.RESOLVED) throw new BadRequestException('Complaint is already resolved');
    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({
        where: { id },
        data: { status: ComplaintStatus.RESOLVED, resolution, resolvedAt: new Date(), assigneeId: c.assigneeId ?? user.id },
      });
      await this.addEvent(tx, id, ComplaintEventType.RESOLVED, user.id, resolution);
    });
    await this.timers.cancel(id);
    this.events.emit(ComplaintResolvedEvent.key, new ComplaintResolvedEvent(id));
    return this.afterChange(id, user, 'complaint.resolved');
  }

  // ───────── internals ─────────

  private async create(dto: SubmitComplaintDto, user: RequestUser | null, departmentOverride?: number): Promise<Complaint> {
    const location = dto.qrCode ? await this.prisma.qrLocation.findFirst({ where: { code: dto.qrCode, isActive: true } }) : null;
    if (dto.qrCode && !location) throw new NotFoundException('This QR code is not active');

    const departmentId = departmentOverride ?? location?.departmentId ?? null;
    const department = departmentId
      ? await this.prisma.department.findUnique({ where: { id: departmentId }, select: { headUserId: true } })
      : null;
    if (departmentId && !department) throw new BadRequestException('Department does not exist');

    const { complaintSlaHours } = await this.settings.get();
    const now = new Date();
    const complaint = await this.prisma.$transaction(async (tx) => {
      const year = now.getUTCFullYear();
      const seq = await this.prisma.nextCounter(`complaint-${year}`, tx);
      const created = await tx.complaint.create({
        data: {
          ticketNo: `CMP-${String(year).slice(2)}-${String(seq).padStart(5, '0')}`,
          description: dto.description,
          phone: dto.phone,
          staffNamed: dto.staffNamed,
          departmentId,
          qrLocationId: location?.id,
          assigneeId: department?.headUserId ?? null,
          createdById: user?.id,
          dueAt: new Date(now.getTime() + complaintSlaHours * 3_600_000),
        },
      });
      await this.addEvent(tx, created.id, ComplaintEventType.CREATED, user?.id ?? null, user ? `Logged by staff` : `Submitted via QR${location ? ` — ${location.label}` : ''}`);
      if (created.assigneeId) {
        await this.addEvent(tx, created.id, ComplaintEventType.ASSIGNED, null, 'Auto-assigned to the department head');
      }
      return created;
    });

    await this.timers.schedule(complaint);
    await this.audit.log({ actorId: user?.id ?? null, action: 'complaint.created', entityType: 'Complaint', entityId: complaint.id });
    this.events.emit(ComplaintCreatedEvent.key, new ComplaintCreatedEvent(complaint.id));
    this.realtime.emit(Rooms.staff(), SocketEvent.COMPLAINT_UPDATED, { complaintId: complaint.id });
    return complaint;
  }

  private async assignmentNote(tx: Tx, departmentId?: number, assigneeId?: number): Promise<string> {
    const [dept, user] = await Promise.all([
      departmentId ? tx.department.findUnique({ where: { id: departmentId }, select: { name: true } }) : null,
      assigneeId ? tx.user.findUnique({ where: { id: assigneeId }, select: { fullName: true } }) : null,
    ]);
    return [dept && `Department: ${dept.name}`, user ? `Assignee: ${user.fullName}` : 'Unassigned'].filter(Boolean).join(' · ');
  }

  private addEvent(tx: Tx, complaintId: number, type: ComplaintEventType, actorId: number | null, note?: string) {
    return tx.complaintEvent.create({ data: { complaintId, type, actorId, note } });
  }

  private async afterChange(id: number, user: RequestUser, action: string): Promise<ComplaintView> {
    await this.audit.log({ actorId: user.id, action, entityType: 'Complaint', entityId: id });
    this.realtime.emit(Rooms.staff(), SocketEvent.COMPLAINT_UPDATED, { complaintId: id });
    return this.view(id);
  }

  private async view(id: number): Promise<ComplaintView> {
    return toComplaintView(await this.prisma.complaint.findUniqueOrThrow({ where: { id }, include: complaintInclude }));
  }

  /** Admins/managers see everything; everyone else sees what is assigned to them or to departments they head. */
  private visibility(user: RequestUser): Prisma.ComplaintWhereInput {
    if (user.role === Role.ADMIN || user.role === Role.MANAGER) return {};
    return { OR: [{ assigneeId: user.id }, { department: { headUserId: user.id } }] };
  }

  private async loadVisible(id: number, user: RequestUser): Promise<ComplaintRow> {
    const c = await this.prisma.complaint.findFirst({ where: { AND: [{ id }, this.visibility(user)] }, include: complaintInclude });
    if (!c) throw new NotFoundException('Complaint not found');
    return c;
  }

  private assertCanManage(c: ComplaintRow, user: RequestUser, reassigning = false): void {
    if (user.role === Role.ADMIN || user.role === Role.MANAGER) return;
    const isHead = c.department?.headUserId === user.id;
    if (isHead || (!reassigning && c.assigneeId === user.id)) return;
    throw new ForbiddenException('Only the assignee, the department head or management can do this');
  }
}
