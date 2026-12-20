import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ClaimStatus, HealthCardType, Prisma } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import {
  DEFAULT_CLAIM_CHECKLIST,
  DEFAULT_CLAIM_DEADLINES,
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  type HealthClaimView,
  type Paginated,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { formatLocalDate } from '../common/time';
import { paginate } from '../common/validation';
import { Queues } from '../jobs/redis';
import { MessagingService } from '../messaging/messaging.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { AddClaimDeadlineDto, ClaimQueryDto, OpenClaimDto, UpdateClaimDto } from './claims.dto';

const claimInclude = {
  patient: { select: { id: true, fullName: true, phone: true, cnic: true, healthCardNumber: true } },
  admission: { select: { ward: true } },
  createdBy: { select: { id: true, fullName: true } },
  deadlines: { orderBy: { dueAt: 'asc' } },
  checklist: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.HealthClaimInclude;

type ClaimRow = Prisma.HealthClaimGetPayload<{ include: typeof claimInclude }>;
const CLOSED: ClaimStatus[] = [ClaimStatus.APPROVED, ClaimStatus.REJECTED, ClaimStatus.PAID];

function toClaimView(c: ClaimRow, now = new Date()): HealthClaimView {
  return {
    id: c.id,
    admissionId: c.admissionId,
    patient: c.patient,
    ward: c.admission.ward,
    cardType: c.cardType,
    claimNumber: c.claimNumber,
    status: c.status,
    amount: c.amount?.toNumber() ?? null,
    deadlines: c.deadlines.map((d) => ({
      id: d.id,
      title: d.title,
      dueAt: d.dueAt.toISOString(),
      remindBeforeHours: d.remindBeforeHours,
      remindedAt: d.remindedAt?.toISOString() ?? null,
      completedAt: d.completedAt?.toISOString() ?? null,
      isOverdue: !d.completedAt && d.dueAt < now,
    })),
    checklist: c.checklist.map((i) => ({ id: i.id, label: i.label, done: !!i.doneAt, doneAt: i.doneAt?.toISOString() ?? null })),
    createdBy: c.createdBy,
    createdAt: c.createdAt.toISOString(),
  };
}

interface ReminderJob {
  deadlineId: number;
}

@Injectable()
export class ClaimTimers {
  constructor(@InjectQueue(Queues.CLAIM_TIMERS) private readonly queue: Queue<ReminderJob>) {}

  async schedule(d: { id: number; dueAt: Date; remindBeforeHours: number }): Promise<void> {
    const runAt = d.dueAt.getTime() - d.remindBeforeHours * 3_600_000;
    await this.queue.add(
      'deadline-reminder',
      { deadlineId: d.id },
      { jobId: `claim-deadline-${d.id}`, delay: Math.max(0, runAt - Date.now()), attempts: 3, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true, removeOnFail: 1_000 },
    );
  }

  async cancel(deadlineId: number): Promise<void> {
    await this.queue.remove(`claim-deadline-${deadlineId}`).catch(() => 0);
  }
}

/**
 * Health-card claims (pain point 7): a tracker per admission with the reception
 * checklist and deadlines; the attendant gets a WhatsApp reminder before each one.
 */
@Injectable()
export class ClaimsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly timers: ClaimTimers,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
  ) {}

  async list(q: ClaimQueryDto): Promise<Paginated<HealthClaimView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const soon = new Date(Date.now() + 48 * 3_600_000);
    const where: Prisma.HealthClaimWhereInput = {
      status: q.status,
      ...(q.attention ? { status: { notIn: CLOSED }, deadlines: { some: { completedAt: null, dueAt: { lte: soon } } } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.healthClaim.findMany({ where, include: claimInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.healthClaim.count({ where }),
    ]);
    return { items: rows.map((r) => toClaimView(r)), total, page, pageSize };
  }

  async forAdmission(admissionId: number): Promise<HealthClaimView | null> {
    const c = await this.prisma.healthClaim.findUnique({ where: { admissionId }, include: claimInclude });
    return c ? toClaimView(c) : null;
  }

  async open(admissionId: number, dto: OpenClaimDto, actor: RequestUser): Promise<HealthClaimView> {
    const a = await this.prisma.admission.findUnique({ where: { id: admissionId }, include: { patient: true } });
    if (!a) throw new NotFoundException('Admission not found');
    if (a.patient.healthCard === HealthCardType.NONE) throw new BadRequestException('The patient has no health card on record — add it in Patients first');
    if (await this.prisma.healthClaim.count({ where: { admissionId } })) throw new ConflictException('A claim is already open for this admission');

    const claim = await this.prisma.healthClaim.create({
      data: {
        admissionId,
        patientId: a.patientId,
        cardType: a.patient.healthCard,
        claimNumber: dto.claimNumber,
        amount: dto.amount,
        createdById: actor.id,
        checklist: { create: DEFAULT_CLAIM_CHECKLIST.map((label, i) => ({ label, sortOrder: i })) },
        deadlines: {
          create: DEFAULT_CLAIM_DEADLINES.map((d) => ({ title: d.title, dueAt: new Date(a.admittedAt.getTime() + d.daysAfterAdmission * 86_400_000) })),
        },
      },
      include: claimInclude,
    });
    for (const d of claim.deadlines) await this.timers.schedule(d);
    await this.audit.log({ actorId: actor.id, action: 'claim.opened', entityType: 'HealthClaim', entityId: claim.id });
    this.changed(claim.id);
    return toClaimView(claim);
  }

  async update(id: number, dto: UpdateClaimDto, actor: RequestUser): Promise<HealthClaimView> {
    const c = await this.prisma.healthClaim.update({
      where: { id },
      data: { status: dto.status, claimNumber: dto.claimNumber, amount: dto.amount },
      include: claimInclude,
    });
    if (dto.status && CLOSED.includes(dto.status)) {
      for (const d of c.deadlines) if (!d.completedAt) await this.timers.cancel(d.id);
    }
    await this.audit.log({ actorId: actor.id, action: 'claim.updated', entityType: 'HealthClaim', entityId: id, meta: { ...dto } });
    this.changed(id);
    return toClaimView(c);
  }

  async addDeadline(id: number, dto: AddClaimDeadlineDto, actor: RequestUser): Promise<HealthClaimView> {
    const dueAt = new Date(dto.dueAt);
    if (dueAt < new Date()) throw new BadRequestException('The deadline must be in the future');
    const d = await this.prisma.claimDeadline.create({ data: { claimId: id, title: dto.title, dueAt, remindBeforeHours: dto.remindBeforeHours ?? 24 } });
    await this.timers.schedule(d);
    await this.audit.log({ actorId: actor.id, action: 'claim.deadline_added', entityType: 'HealthClaim', entityId: id, meta: { title: dto.title } });
    return this.view(id);
  }

  async completeDeadline(deadlineId: number, actor: RequestUser): Promise<HealthClaimView> {
    const d = await this.prisma.claimDeadline.update({ where: { id: deadlineId }, data: { completedAt: new Date() } });
    await this.timers.cancel(deadlineId);
    await this.audit.log({ actorId: actor.id, action: 'claim.deadline_completed', entityType: 'HealthClaim', entityId: d.claimId, meta: { title: d.title } });
    return this.view(d.claimId);
  }

  async toggleChecklist(itemId: number, actor: RequestUser): Promise<HealthClaimView> {
    const item = await this.prisma.claimChecklistItem.findUnique({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Checklist item not found');
    await this.prisma.claimChecklistItem.update({ where: { id: itemId }, data: { doneAt: item.doneAt ? null : new Date() } });
    await this.audit.log({ actorId: actor.id, action: 'claim.checklist_toggled', entityType: 'HealthClaim', entityId: item.claimId, meta: { label: item.label, done: !item.doneAt } });
    return this.view(item.claimId);
  }

  private async view(id: number): Promise<HealthClaimView> {
    this.changed(id);
    return toClaimView(await this.prisma.healthClaim.findUniqueOrThrow({ where: { id }, include: claimInclude }));
  }

  private changed(claimId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.CLAIM_UPDATED, { claimId });
  }
}

/** Sends "submit discharge papers by …" before each claim deadline. */
@Processor(Queues.CLAIM_TIMERS)
export class ClaimRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(ClaimRemindersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
  ) {
    super();
  }

  async process(job: Job<ReminderJob>): Promise<void> {
    const d = await this.prisma.claimDeadline.findUnique({
      where: { id: job.data.deadlineId },
      include: { claim: { include: { admission: true, patient: true } } },
    });
    if (!d || d.completedAt || d.remindedAt || CLOSED.includes(d.claim.status)) return;
    const { claim } = d;
    const toAttendant = claim.admission.attendantOptIn;
    const { count } = await this.prisma.claimDeadline.updateMany({ where: { id: d.id, remindedAt: null }, data: { remindedAt: new Date() } });
    if (!count) return;
    await this.messaging.send({
      template: MessageTemplateKey.CLAIM_DEADLINE,
      to: toAttendant ? claim.admission.attendantPhone : claim.patient.phone,
      recipientName: toAttendant ? claim.admission.attendantName : claim.patient.fullName,
      vars: {
        name: toAttendant ? claim.admission.attendantName : claim.patient.fullName,
        patientName: claim.patient.fullName,
        task: d.title,
        dueDate: formatLocalDate(d.dueAt),
      },
      optedIn: toAttendant || claim.patient.whatsappOptIn,
      entity: { type: 'HealthClaim', id: claim.id },
    });
    this.logger.log(`Claim ${claim.id}: reminder sent for "${d.title}"`);
  }
}
