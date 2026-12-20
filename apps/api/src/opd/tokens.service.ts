import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BookingChannel, Prisma, SessionStatus, TokenStatus } from '@prisma/client';
import type { TokenView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { dateOnly, localDate } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import type { IssueTokenDto } from './opd.dto';
import { QueueChangedEvent, TokenCalledEvent, TokenCompletedEvent, TokenIssuedEvent } from './opd.events';
import { OpdQueryService } from './opd.query';
import { SessionsService } from './sessions.service';

export type TokenAction = 'check-in' | 'call' | 'start' | 'complete' | 'no-show' | 'cancel';

interface Transition {
  from: TokenStatus[];
  to: TokenStatus;
  /** Only allowed on today's clinic. */
  todayOnly: boolean;
  /** Requires the doctor to have checked in. */
  needsActiveSession: boolean;
  data: (now: Date) => Prisma.QueueTokenUpdateManyMutationInput;
}

/** The token state machine. */
const TRANSITIONS: Record<TokenAction, Transition> = {
  'check-in': {
    from: [TokenStatus.BOOKED],
    to: TokenStatus.WAITING,
    todayOnly: true,
    needsActiveSession: false,
    data: (now) => ({ checkedInAt: now }),
  },
  call: {
    from: [TokenStatus.WAITING, TokenStatus.BOOKED],
    to: TokenStatus.CALLED,
    todayOnly: true,
    needsActiveSession: true,
    data: (now) => ({ calledAt: now }),
  },
  start: {
    from: [TokenStatus.CALLED, TokenStatus.WAITING],
    to: TokenStatus.IN_CONSULT,
    todayOnly: true,
    needsActiveSession: true,
    data: (now) => ({ consultStartedAt: now }),
  },
  complete: {
    from: [TokenStatus.IN_CONSULT],
    to: TokenStatus.DONE,
    todayOnly: false,
    needsActiveSession: false,
    data: (now) => ({ consultEndedAt: now }),
  },
  'no-show': {
    from: [TokenStatus.BOOKED, TokenStatus.WAITING, TokenStatus.CALLED],
    to: TokenStatus.NO_SHOW,
    todayOnly: true,
    needsActiveSession: false,
    data: () => ({}),
  },
  cancel: {
    from: [TokenStatus.BOOKED, TokenStatus.WAITING],
    to: TokenStatus.CANCELLED,
    todayOnly: false,
    needsActiveSession: false,
    data: () => ({}),
  },
};

/** Consultations shorter/longer than this are treated as data-entry noise when learning averages. */
const MIN_CONSULT_SECONDS = 60;
const MAX_CONSULT_SECONDS = 3_600;
const MIN_SAMPLES = 5;

@Injectable()
export class TokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly query: OpdQueryService,
    private readonly events: EventEmitter2,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  /** Books a patient into a clinic (reception, phone, WhatsApp) or registers a walk-in. */
  async issue(dto: IssueTokenDto, user: RequestUser | null, extra: { rescheduledFromId?: number; feeWaived?: boolean } = {}): Promise<TokenView> {
    const session = await this.sessions.load(dto.sessionId);
    if (user) this.sessions.assertCanAct(session, user); // doctors may only book into their own clinics
    if (user?.role === 'DOCTOR' && dto.channel === BookingChannel.WALK_IN) throw new BadRequestException('Walk-ins are registered at reception');
    const today = localDate();
    const sessionDate = dateOnly.fromDb(session.date);
    if (sessionDate < today) throw new BadRequestException('This clinic is in the past');
    if (session.status === SessionStatus.CLOSED || session.status === SessionStatus.CANCELLED) {
      throw new BadRequestException('This clinic is closed for bookings');
    }
    const walkIn = dto.channel === BookingChannel.WALK_IN;
    if (walkIn && sessionDate !== today) throw new BadRequestException('Walk-ins can only join today’s clinic');

    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');

    const token = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.queueToken.findFirst({
        where: {
          sessionId: session.id,
          patientId: dto.patientId,
          status: { in: [TokenStatus.BOOKED, TokenStatus.WAITING, TokenStatus.CALLED, TokenStatus.IN_CONSULT] },
        },
      });
      if (existing) throw new ConflictException(`This patient already has token #${existing.tokenNo} in this clinic`);

      // Row-locking increment: concurrent bookings get distinct, gap-free numbers.
      const { nextTokenNo } = await tx.clinicSession.update({
        where: { id: session.id },
        data: { nextTokenNo: { increment: 1 } },
        select: { nextTokenNo: true },
      });
      const now = new Date();
      const created = await tx.queueToken.create({
        data: {
          sessionId: session.id,
          patientId: dto.patientId,
          tokenNo: nextTokenNo - 1,
          channel: dto.channel,
          reason: dto.reason,
          issuedById: user?.id ?? null,
          status: walkIn ? TokenStatus.WAITING : TokenStatus.BOOKED,
          checkedInAt: walkIn ? now : null,
          rescheduledFromId: extra.rescheduledFromId,
          feeWaived: extra.feeWaived ?? false,
        },
      });
      await this.audit.log(
        {
          actorId: user?.id ?? null,
          action: extra.rescheduledFromId ? 'token.rescheduled' : 'token.issued',
          entityType: 'QueueToken',
          entityId: created.id,
          meta: { sessionId: session.id, tokenNo: created.tokenNo, channel: dto.channel, rescheduledFromId: extra.rescheduledFromId },
        },
        tx,
      );
      return created;
    });

    // The confirmation message already carries the wait estimate, so suppress an
    // immediate "your turn is near" if the patient is already near the front.
    const q = await this.query.loadQueue(session.id);
    const pos = q.state.positions.get(token.id);
    if (session.status === SessionStatus.ACTIVE && pos && pos.ahead <= q.settings.nearTurnThreshold) {
      await this.prisma.queueToken.update({ where: { id: token.id }, data: { nearTurnNotifiedAt: new Date() } });
    }

    this.events.emit(TokenIssuedEvent.key, new TokenIssuedEvent(token.id));
    this.afterChange(session.id, session.departmentId);
    return this.query.toTokenView(q.tokens.find((t) => t.id === token.id)!, q.state);
  }

  async transition(tokenId: number, action: TokenAction, user: RequestUser): Promise<TokenView> {
    const token = await this.prisma.queueToken.findUnique({ where: { id: tokenId }, include: { session: true } });
    if (!token) throw new NotFoundException('Token not found');
    const rule = TRANSITIONS[action];
    this.sessions.assertCanAct(token.session, user);

    if (rule.todayOnly && dateOnly.fromDb(token.session.date) !== localDate()) {
      throw new BadRequestException('This action is only possible on the day of the clinic');
    }
    if (rule.needsActiveSession && token.session.status !== SessionStatus.ACTIVE) {
      throw new BadRequestException('The doctor has not checked in yet');
    }

    const now = new Date();
    const extra: Prisma.QueueTokenUpdateManyMutationInput =
      action === 'start' && !token.calledAt ? { calledAt: now } : action === 'call' && !token.checkedInAt ? { checkedInAt: now } : {};
    const { count } = await this.prisma.queueToken.updateMany({
      where: { id: tokenId, status: { in: rule.from } },
      data: { status: rule.to, ...rule.data(now), ...extra },
    });
    if (!count) {
      throw new ConflictException(`Token #${token.tokenNo} is ${token.status.toLowerCase().replace('_', ' ')} and cannot be moved to ${rule.to.toLowerCase().replace('_', ' ')}`);
    }

    await this.audit.log({ actorId: user.id, action: `token.${action}`, entityType: 'QueueToken', entityId: tokenId });
    if (action === 'call') this.events.emit(TokenCalledEvent.key, new TokenCalledEvent(tokenId));
    if (action === 'complete') {
      await this.learnConsultTime(token.session.doctorId);
      this.events.emit(TokenCompletedEvent.key, new TokenCompletedEvent(tokenId));
    }
    this.afterChange(token.sessionId, token.session.departmentId);
    return this.query.getToken(tokenId);
  }

  /**
   * Records the consultation fee. With the "collect fee only after the doctor
   * arrives" policy on, reception cannot take money for a doctor who isn't in.
   */
  async collectFee(tokenId: number, amount: number | undefined, user: RequestUser): Promise<TokenView> {
    const token = await this.prisma.queueToken.findUnique({
      where: { id: tokenId },
      include: { session: { include: { doctor: { select: { doctorProfile: { select: { consultationFee: true } } } } } } },
    });
    if (!token) throw new NotFoundException('Token not found');
    if (token.feeCollectedAt) throw new ConflictException('The fee for this token has already been collected');
    if (token.feeWaived) throw new ConflictException('The fee for this visit was waived (free reschedule after a long delay)');
    const { collectFeeAfterArrival } = await this.settings.get();
    if (collectFeeAfterArrival && token.session.status !== SessionStatus.ACTIVE) {
      throw new ConflictException('Hospital policy: collect the fee only after the doctor has arrived');
    }
    const fee = amount ?? token.session.doctor.doctorProfile?.consultationFee?.toNumber();
    if (fee === undefined) throw new BadRequestException('Enter the fee amount (the doctor has no default fee)');
    await this.prisma.queueToken.update({ where: { id: tokenId }, data: { feeAmount: fee, feeCollectedAt: new Date() } });
    await this.audit.log({ actorId: user.id, action: 'token.fee_collected', entityType: 'QueueToken', entityId: tokenId, meta: { amount: fee } });
    this.afterChange(token.sessionId, token.session.departmentId);
    return this.query.getToken(tokenId);
  }

  /**
   * Moves a booking to another clinic of the same doctor. If the original clinic
   * had a long delay (and the policy is on), the new visit is free of charge.
   */
  async reschedule(tokenId: number, sessionId: number, user: RequestUser | null): Promise<TokenView> {
    const old = await this.prisma.queueToken.findUnique({ where: { id: tokenId }, include: { session: true } });
    if (!old) throw new NotFoundException('Token not found');
    if (old.status !== TokenStatus.BOOKED && old.status !== TokenStatus.WAITING) {
      throw new ConflictException('Only a token that has not been seen yet can be rescheduled');
    }
    const target = await this.sessions.load(sessionId);
    if (target.id === old.sessionId) throw new BadRequestException('Pick a different clinic');
    if (target.doctorId !== old.session.doctorId) throw new BadRequestException('A follow-up must be with the same doctor');

    const { offerFreeReschedule } = await this.settings.get();
    const waive = old.feeWaived || (offerFreeReschedule && old.session.longDelayNotifiedAt !== null && !old.feeCollectedAt);
    const view = await this.issue(
      { sessionId, patientId: old.patientId, channel: old.channel === BookingChannel.WALK_IN ? BookingChannel.RECEPTION : old.channel, reason: old.reason ?? undefined },
      user,
      { rescheduledFromId: old.id, feeWaived: waive },
    );
    await this.prisma.queueToken.updateMany({ where: { id: old.id, status: { in: [TokenStatus.BOOKED, TokenStatus.WAITING] } }, data: { status: TokenStatus.CANCELLED } });
    this.afterChange(old.sessionId, old.session.departmentId);
    return view;
  }

  /** "Call next": the lowest-numbered patient who is physically waiting. */
  async callNext(sessionId: number, user: RequestUser): Promise<TokenView> {
    const session = await this.sessions.load(sessionId);
    this.sessions.assertCanAct(session, user);
    const next = await this.prisma.queueToken.findFirst({
      where: { sessionId, status: TokenStatus.WAITING },
      orderBy: { tokenNo: 'asc' },
      select: { id: true },
    });
    if (!next) throw new NotFoundException('No checked-in patients are waiting');
    return this.transition(next.id, 'call', user);
  }

  /** Re-learns the doctor's typical consultation time (median of recent consultations). */
  private async learnConsultTime(doctorId: number): Promise<void> {
    const [row] = await this.prisma.$queryRaw<Array<{ median: number | null; samples: bigint }>>`
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY d) AS median, COUNT(*) AS samples
      FROM (
        SELECT EXTRACT(EPOCH FROM (t.consult_ended_at - t.consult_started_at)) AS d
        FROM queue_tokens t
        JOIN clinic_sessions s ON s.id = t.session_id
        WHERE s.doctor_id = ${doctorId}
          AND t.status = 'DONE'
          AND t.consult_started_at IS NOT NULL
          AND t.consult_ended_at IS NOT NULL
        ORDER BY t.consult_ended_at DESC
        LIMIT 30
      ) recent
      WHERE d BETWEEN ${MIN_CONSULT_SECONDS} AND ${MAX_CONSULT_SECONDS}`;
    if (!row?.median || Number(row.samples) < MIN_SAMPLES) return;
    await this.prisma.doctorProfile.updateMany({ where: { userId: doctorId }, data: { avgConsultSeconds: Math.round(Number(row.median)) } });
  }

  private afterChange(sessionId: number, departmentId: number): void {
    this.events.emit(QueueChangedEvent.key, new QueueChangedEvent(sessionId, departmentId));
    this.realtime.queueChanged(sessionId, departmentId);
  }
}
