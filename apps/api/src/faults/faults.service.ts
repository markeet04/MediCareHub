import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { FaultStatus, Prisma, Role } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import {
  FAULT_CATEGORY_LABELS,
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  type FaultTicketView,
  type Paginated,
  type SubmitFaultResponse,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { paginate } from '../common/validation';
import { Queues } from '../jobs/redis';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import type { FaultQueryDto, SubmitFaultDto } from './faults.dto';

const faultInclude = {
  qrLocation: { select: { id: true, label: true } },
  assignee: { select: { id: true, fullName: true } },
} satisfies Prisma.FaultTicketInclude;

type FaultRow = Prisma.FaultTicketGetPayload<{ include: typeof faultInclude }>;
const OPEN: FaultStatus[] = [FaultStatus.OPEN, FaultStatus.IN_PROGRESS];

const toView = (f: FaultRow, now = new Date()): FaultTicketView => ({
  id: f.id,
  ticketNo: f.ticketNo,
  category: f.category,
  description: f.description,
  phone: f.phone,
  status: f.status,
  location: f.qrLocation,
  assignee: f.assignee,
  dueAt: f.dueAt.toISOString(),
  isOverdue: f.status !== FaultStatus.FIXED && f.dueAt < now,
  startedAt: f.startedAt?.toISOString() ?? null,
  fixedAt: f.fixedAt?.toISOString() ?? null,
  fixNote: f.fixNote,
  escalatedAt: f.escalatedAt?.toISOString() ?? null,
  minutesToFix: f.fixedAt ? Math.round((f.fixedAt.getTime() - f.createdAt.getTime()) / 60_000) : null,
  createdAt: f.createdAt.toISOString(),
});

interface SlaJob {
  faultId: number;
}

/** Maintenance tickets from ward/washroom QR codes (pain point 10), with time-to-fix tracked. */
@Injectable()
export class FaultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    @InjectQueue(Queues.FAULT_TIMERS) private readonly queue: Queue<SlaJob>,
  ) {}

  async submit(dto: SubmitFaultDto, actor: RequestUser | null): Promise<SubmitFaultResponse> {
    const location = dto.qrCode ? await this.prisma.qrLocation.findFirst({ where: { code: dto.qrCode, isActive: true } }) : null;
    if (dto.qrCode && !location) throw new NotFoundException('This QR code is not active');
    const { faultSlaHours } = await this.settings.get();
    const now = new Date();

    const fault = await this.prisma.$transaction(async (tx) => {
      const year = now.getUTCFullYear();
      const seq = await this.prisma.nextCounter(`fault-${year}`, tx);
      return tx.faultTicket.create({
        data: {
          ticketNo: `FLT-${String(year).slice(2)}-${String(seq).padStart(5, '0')}`,
          qrLocationId: location?.id,
          category: dto.category,
          description: dto.description,
          phone: dto.phone,
          dueAt: new Date(now.getTime() + faultSlaHours * 3_600_000),
        },
        include: faultInclude,
      });
    });

    await this.queue.add('fault-sla', { faultId: fault.id }, { jobId: `fault-sla-${fault.id}`, delay: faultSlaHours * 3_600_000, removeOnComplete: true, removeOnFail: 1_000 });
    await this.notifications.notifyRoles([Role.ADMIN], {
      title: `New fault: ${FAULT_CATEGORY_LABELS[fault.category]}`,
      body: `${fault.ticketNo} · ${fault.qrLocation?.label ?? 'Location not given'}${fault.description ? ` — ${fault.description}` : ''}`,
      link: '/maintenance',
    });
    if (dto.phone) {
      await this.messaging.send({
        template: MessageTemplateKey.FAULT_RECEIVED,
        to: dto.phone,
        vars: { ticketNo: fault.ticketNo, hours: faultSlaHours },
        optedIn: true,
        entity: { type: 'FaultTicket', id: fault.id },
      });
    }
    await this.audit.log({ actorId: actor?.id ?? null, action: 'fault.reported', entityType: 'FaultTicket', entityId: fault.id });
    this.changed(fault.id);
    return { ticketNo: fault.ticketNo, slaHours: faultSlaHours };
  }

  async list(q: FaultQueryDto): Promise<Paginated<FaultTicketView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const now = new Date();
    const where: Prisma.FaultTicketWhereInput = {
      status: q.status,
      ...(q.open ? { status: { in: OPEN } } : {}),
      ...(q.overdue ? { status: { in: OPEN }, dueAt: { lt: now } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.faultTicket.findMany({ where, include: faultInclude, orderBy: [{ status: 'asc' }, { dueAt: 'asc' }], skip, take }),
      this.prisma.faultTicket.count({ where }),
    ]);
    return { items: rows.map((r) => toView(r, now)), total, page, pageSize };
  }

  async start(id: number, user: RequestUser): Promise<FaultTicketView> {
    const { count } = await this.prisma.faultTicket.updateMany({
      where: { id, status: FaultStatus.OPEN },
      data: { status: FaultStatus.IN_PROGRESS, startedAt: new Date(), assigneeId: user.id },
    });
    if (!count) throw new ConflictException('This ticket is not open');
    await this.audit.log({ actorId: user.id, action: 'fault.started', entityType: 'FaultTicket', entityId: id });
    return this.view(id);
  }

  async fix(id: number, note: string | undefined, user: RequestUser): Promise<FaultTicketView> {
    const { count } = await this.prisma.faultTicket.updateMany({
      where: { id, status: { in: OPEN } },
      data: { status: FaultStatus.FIXED, fixedAt: new Date(), fixNote: note, assigneeId: user.id },
    });
    if (!count) throw new ConflictException('This ticket is already fixed');
    await this.queue.remove(`fault-sla-${id}`).catch(() => 0);
    const f = await this.prisma.faultTicket.findUniqueOrThrow({ where: { id } });
    if (f.phone) {
      await this.messaging.send({ template: MessageTemplateKey.FAULT_FIXED, to: f.phone, vars: { ticketNo: f.ticketNo }, optedIn: true, entity: { type: 'FaultTicket', id } });
    }
    await this.audit.log({ actorId: user.id, action: 'fault.fixed', entityType: 'FaultTicket', entityId: id, meta: { note } });
    return this.view(id);
  }

  private async view(id: number): Promise<FaultTicketView> {
    this.changed(id);
    return toView(await this.prisma.faultTicket.findUniqueOrThrow({ where: { id }, include: faultInclude }));
  }

  private changed(faultId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.FAULT_UPDATED, { faultId });
  }
}

/** Escalates faults still open at their deadline (shown as overdue on the admin dashboard). */
@Processor(Queues.FAULT_TIMERS)
export class FaultSlaProcessor extends WorkerHost {
  private readonly logger = new Logger(FaultSlaProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {
    super();
  }

  async process(job: Job<SlaJob>): Promise<void> {
    const { count } = await this.prisma.faultTicket.updateMany({
      where: { id: job.data.faultId, status: { in: OPEN }, escalatedAt: null, dueAt: { lte: new Date() } },
      data: { escalatedAt: new Date() },
    });
    if (!count) return;
    const f = await this.prisma.faultTicket.findUniqueOrThrow({ where: { id: job.data.faultId }, include: faultInclude });
    await this.notifications.notifyRoles([Role.ADMIN, Role.MANAGER], {
      title: `Overdue fault: ${f.ticketNo}`,
      body: `${FAULT_CATEGORY_LABELS[f.category]} at ${f.qrLocation?.label ?? 'unknown location'} has not been fixed in time.`,
      link: '/maintenance',
    });
    this.realtime.emit(Rooms.staff(), SocketEvent.FAULT_UPDATED, { faultId: f.id });
    this.logger.log(`Fault ${f.ticketNo} escalated`);
  }
}
