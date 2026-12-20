import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Prisma, Role, TokenStatus } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import {
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  type FeedbackSummary,
  type FeedbackView,
  type Paginated,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { formatLocalDate, localDayRange } from '../common/time';
import { paginate } from '../common/validation';
import { Queues } from '../jobs/redis';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TokenCompletedEvent } from '../opd/opd.events';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import { CONVERSATION_WINDOW_MS, ConversationState, setConversationState } from './conversation';

const feedbackInclude = {
  patient: { select: { id: true, fullName: true, phone: true } },
  doctor: { select: { id: true, fullName: true } },
  handledBy: { select: { id: true, fullName: true } },
} satisfies Prisma.FeedbackInclude;
type FeedbackRow = Prisma.FeedbackGetPayload<{ include: typeof feedbackInclude }>;

interface RequestJob {
  tokenId: number;
}

/**
 * After-visit feedback (pain point 6): patients rate their visit 1–5 on WhatsApp.
 * Happy patients are nudged to post a Google review; unhappy ones are flagged to
 * management with a reply template, before the frustration lands on Google.
 */
@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    @InjectQueue(Queues.FEEDBACK_TIMERS) private readonly queue: Queue<RequestJob>,
  ) {}

  @OnEvent(TokenCompletedEvent.key, { async: true })
  async onConsultationDone(e: TokenCompletedEvent): Promise<void> {
    try {
      const s = await this.settings.get();
      if (!s.feedbackEnabled) return;
      await this.queue.add('request', { tokenId: e.tokenId }, { jobId: `feedback-${e.tokenId}`, delay: s.feedbackDelayMinutes * 60_000, removeOnComplete: true, removeOnFail: 1_000 });
    } catch (err) {
      this.logger.error('Could not schedule feedback request', err as Error);
    }
  }

  /** Sends the 1–5 question and puts the patient's chat into "awaiting rating". */
  async request(tokenId: number): Promise<void> {
    const token = await this.prisma.queueToken.findUnique({
      where: { id: tokenId },
      include: { patient: true, session: { include: { doctor: { select: { id: true, fullName: true } } } }, feedback: true },
    });
    if (!token || token.status !== TokenStatus.DONE || token.feedback || !token.patient.whatsappOptIn) return;
    const fb = await this.prisma.feedback.create({ data: { tokenId, patientId: token.patientId, doctorId: token.session.doctor.id } });
    await this.messaging.send({
      template: MessageTemplateKey.FEEDBACK_REQUEST,
      to: token.patient.phone,
      recipientName: token.patient.fullName,
      vars: { patientName: token.patient.fullName, doctorName: token.session.doctor.fullName },
      optedIn: true,
      entity: { type: 'Feedback', id: fb.id },
    });
    await setConversationState(this.prisma, token.patient.phone, ConversationState.AWAITING_RATING, { feedbackId: fb.id });
  }

  /** Called by the WhatsApp assistant when the patient replies with a number. */
  async recordRating(feedbackId: number, rating: number, comment?: string): Promise<'review' | 'flagged' | 'thanks'> {
    const fb = await this.prisma.feedback.findUnique({ where: { id: feedbackId }, include: feedbackInclude });
    if (!fb) throw new NotFoundException('Feedback not found');
    if (fb.respondedAt) return 'thanks';
    const s = await this.settings.get();
    const now = new Date();
    const positive = rating >= 4;
    const negative = rating <= 2;
    await this.prisma.feedback.update({
      where: { id: feedbackId },
      data: { rating, comment, respondedAt: now, ...(negative ? { flaggedAt: now } : {}), ...(positive ? { reviewInvitedAt: now } : {}) },
    });
    if (positive) {
      await this.messaging.send({
        template: MessageTemplateKey.REVIEW_INVITE,
        to: fb.patient.phone,
        recipientName: fb.patient.fullName,
        vars: { patientName: fb.patient.fullName, link: s.googleReviewUrl },
        optedIn: true,
        entity: { type: 'Feedback', id: feedbackId },
      });
    }
    if (negative) {
      await this.notifications.notifyRoles([Role.MANAGER, Role.ADMIN], {
        title: `Low rating (${rating}/5) — ${fb.doctor.fullName}`,
        body: `${fb.patient.fullName}${comment ? `: “${comment}”` : ''}. A reply template is ready.`,
        link: '/feedback',
      });
    }
    this.realtime.emit(Rooms.staff(), SocketEvent.FEEDBACK_UPDATED, { feedbackId });
    return positive ? 'review' : negative ? 'flagged' : 'thanks';
  }

  async list(q: { page?: number; pageSize?: number; flagged?: boolean; unhandled?: boolean }): Promise<Paginated<FeedbackView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.FeedbackWhereInput = {
      respondedAt: { not: null },
      ...(q.flagged ? { flaggedAt: { not: null } } : {}),
      ...(q.unhandled ? { handledAt: null } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.feedback.findMany({ where, include: feedbackInclude, orderBy: { respondedAt: 'desc' }, skip, take }),
      this.prisma.feedback.count({ where }),
    ]);
    const windows = await this.windows(rows.map((r) => r.patient.phone));
    const s = await this.settings.get();
    return { items: rows.map((r) => this.toView(r, windows.has(r.patient.phone), s.hospitalName, s.helpline)), total, page, pageSize };
  }

  async handle(id: number, note: string, reply: string | undefined, actor: RequestUser): Promise<FeedbackView> {
    const fb = await this.prisma.feedback.findUnique({ where: { id }, include: feedbackInclude });
    if (!fb) throw new NotFoundException('Feedback not found');
    if (fb.handledAt) throw new ConflictException('Already handled');
    if (reply) {
      const open = (await this.windows([fb.patient.phone])).has(fb.patient.phone);
      if (!open) throw new BadRequestException('WhatsApp only allows a free-text reply within 24 hours of the patient’s last message — call the patient instead');
      await this.messaging.send({ template: MessageTemplateKey.SESSION_REPLY, to: fb.patient.phone, recipientName: fb.patient.fullName, vars: { text: reply }, optedIn: true, entity: { type: 'Feedback', id } });
    }
    const updated = await this.prisma.feedback.update({
      where: { id },
      data: { handledAt: new Date(), handledById: actor.id, handlingNote: reply ? `${note}\n\nReply sent: ${reply}` : note },
      include: feedbackInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'feedback.handled', entityType: 'Feedback', entityId: id, meta: { replied: !!reply } });
    this.realtime.emit(Rooms.staff(), SocketEvent.FEEDBACK_UPDATED, { feedbackId: id });
    const s = await this.settings.get();
    return this.toView(updated, false, s.hospitalName, s.helpline);
  }

  async summary(from: string, to: string): Promise<FeedbackSummary> {
    const range = { gte: localDayRange(from).start, lt: localDayRange(to).end };
    const rows = await this.prisma.feedback.findMany({
      where: { respondedAt: range, rating: { not: null } },
      select: { rating: true, doctor: { select: { id: true, fullName: true } } },
    });
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
    const byDoctor = new Map<number, { doctor: { id: number; fullName: string }; ratings: number[] }>();
    for (const r of rows) {
      const e = byDoctor.get(r.doctor.id) ?? { doctor: r.doctor, ratings: [] };
      e.ratings.push(r.rating!);
      byDoctor.set(r.doctor.id, e);
    }
    return {
      responses: rows.length,
      avgRating: avg(rows.map((r) => r.rating!)),
      distribution: [1, 2, 3, 4, 5].map((rating) => ({ rating, count: rows.filter((r) => r.rating === rating).length })),
      byDoctor: [...byDoctor.values()].map((e) => ({ doctor: e.doctor, responses: e.ratings.length, avgRating: avg(e.ratings) })).sort((a, b) => (a.avgRating ?? 0) - (b.avgRating ?? 0)),
    };
  }

  /** Phones whose 24-hour WhatsApp customer-service window is open. */
  private async windows(phones: string[]): Promise<Set<string>> {
    if (!phones.length) return new Set();
    const rows = await this.prisma.conversation.findMany({
      where: { phone: { in: phones }, lastInboundAt: { gte: new Date(Date.now() - CONVERSATION_WINDOW_MS) } },
      select: { phone: true },
    });
    return new Set(rows.map((r) => r.phone));
  }

  private toView(f: FeedbackRow, canReply: boolean, hospital: string, helpline: string): FeedbackView {
    return {
      id: f.id,
      patient: f.patient,
      doctor: f.doctor,
      rating: f.rating,
      comment: f.comment,
      requestedAt: f.requestedAt.toISOString(),
      respondedAt: f.respondedAt?.toISOString() ?? null,
      reviewInvitedAt: f.reviewInvitedAt?.toISOString() ?? null,
      flaggedAt: f.flaggedAt?.toISOString() ?? null,
      handledBy: f.handledBy,
      handledAt: f.handledAt?.toISOString() ?? null,
      handlingNote: f.handlingNote,
      replyTemplate: `Dear ${f.patient.fullName}, we are sorry your visit to ${f.doctor.fullName} on ${formatLocalDate(f.requestedAt)} did not meet your expectations. Our patient relations team would like to understand what went wrong and put it right — please reply here or call ${helpline}. — ${hospital}`,
      canReply: canReply && !f.handledAt,
    };
  }
}

@Processor(Queues.FEEDBACK_TIMERS)
export class FeedbackRequestProcessor extends WorkerHost {
  constructor(private readonly feedback: FeedbackService) {
    super();
  }

  async process(job: Job<RequestJob>): Promise<void> {
    await this.feedback.request(job.data.tokenId);
  }
}
