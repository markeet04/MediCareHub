import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { Prisma, Role, SessionStatus, TokenStatus, type ClinicSession } from '@prisma/client';
import { HOSPITAL_TIME_ZONE, type CloseSessionConflict, type SessionDetail, type SessionView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { addDays, dateOnly, localDate, localDateTimeToUtc, weekdayOf } from '../common/time';
import { LabsService } from '../labs/labs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { SessionQueryDto } from './opd.dto';
import { DoctorArrivedEvent, QueueChangedEvent, SessionClosedEvent } from './opd.events';
import { OpdQueryService } from './opd.query';
import { OpdTimers } from './opd.timers';

const OPEN_TOKEN_STATUSES: TokenStatus[] = [TokenStatus.BOOKED, TokenStatus.WAITING, TokenStatus.CALLED, TokenStatus.IN_CONSULT];
/** Re-check schedules at most this often per date (sessions are also generated nightly). */
const ENSURE_TTL_MS = 5 * 60_000;
/** How far ahead sessions can be booked. */
export const BOOKING_HORIZON_DAYS = 14;

@Injectable()
export class SessionsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SessionsService.name);
  private readonly ensured = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly query: OpdQueryService,
    private readonly timers: OpdTimers,
    private readonly events: EventEmitter2,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly labs: LabsService,
    private readonly notifications: NotificationsService,
  ) {}

  onApplicationBootstrap(): void {
    // Don't block startup; timers for today's sessions are (re)scheduled idempotently.
    void this.generateUpcoming().catch((err) => this.logger.error('Initial session generation failed', err as Error));
  }

  @Cron('5 0 * * *', { timeZone: HOSPITAL_TIME_ZONE })
  async generateUpcoming(): Promise<void> {
    const today = localDate();
    this.ensured.clear();
    await this.ensureSessionsForDate(today);
    await this.ensureSessionsForDate(addDays(today, 1));
  }

  /** Creates clinic sessions for a date from the weekly schedules (idempotent) and arms their timers. */
  async ensureSessionsForDate(date: string): Promise<void> {
    const today = localDate();
    if (date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) return;
    const last = this.ensured.get(date);
    if (last && Date.now() - last < ENSURE_TTL_MS) return;

    const schedules = await this.prisma.doctorSchedule.findMany({
      where: { weekday: weekdayOf(date), isActive: true, doctor: { isActive: true } },
    });
    if (schedules.length) {
      await this.prisma.clinicSession.createMany({
        data: schedules.map((s) => ({
          doctorId: s.doctorId,
          departmentId: s.departmentId,
          scheduleId: s.id,
          date: dateOnly.toDb(date),
          scheduledStart: localDateTimeToUtc(date, s.startMinute),
          scheduledEnd: localDateTimeToUtc(date, s.endMinute),
          room: s.room,
        })),
        skipDuplicates: true,
      });
    }

    if (date === today) {
      const pending = await this.prisma.clinicSession.findMany({
        where: { date: dateOnly.toDb(date), status: SessionStatus.SCHEDULED, lateNotifiedAt: null },
        select: { id: true, scheduledStart: true },
      });
      for (const s of pending) await this.timers.schedule(s);
    }
    this.ensured.set(date, Date.now());
  }

  async list(q: SessionQueryDto): Promise<SessionView[]> {
    const date = q.date ?? localDate();
    await this.ensureSessionsForDate(date);
    return this.query.listSessions({
      date: dateOnly.toDb(date),
      departmentId: q.departmentId,
      doctorId: q.doctorId,
      status: { not: SessionStatus.CANCELLED },
    });
  }

  async mine(user: RequestUser, date?: string): Promise<SessionView[]> {
    return this.list({ date, doctorId: user.id });
  }

  async detail(id: number): Promise<SessionDetail> {
    return this.query.getSessionDetail(id);
  }

  /** The doctor (or the OPD nurse on their behalf) taps "Arrived". */
  async arrive(id: number, user: RequestUser): Promise<SessionView> {
    const session = await this.load(id);
    this.assertCanAct(session, user);
    if (dateOnly.fromDb(session.date) !== localDate()) throw new BadRequestException('Only today’s clinic can be checked in');
    if (session.status !== SessionStatus.SCHEDULED) throw new ConflictException('The doctor is already checked in for this clinic');

    const { count } = await this.prisma.clinicSession.updateMany({
      where: { id, status: SessionStatus.SCHEDULED },
      data: { status: SessionStatus.ACTIVE, arrivedAt: new Date(), arrivedById: user.id },
    });
    if (!count) throw new ConflictException('The doctor is already checked in for this clinic');

    await this.timers.cancel(id);
    await this.audit.log({ actorId: user.id, action: 'session.arrived', entityType: 'ClinicSession', entityId: id });
    this.events.emit(DoctorArrivedEvent.key, new DoctorArrivedEvent(id, session.lateNotifiedAt !== null));
    this.events.emit(QueueChangedEvent.key, new QueueChangedEvent(id, session.departmentId));
    this.realtime.sessionChanged(id, session.departmentId);
    return this.viewOf(id);
  }

  /**
   * The doctor taps "Leaving". If patients are still in the queue, or are still
   * waiting for test results this doctor ordered today, the request is rejected
   * with their names unless `force` is set. Forced closing cancels the queue,
   * alerts reception, and hands pending results to the on-duty doctor — each
   * patient is told on WhatsApp who will see them.
   */
  async close(id: number, user: RequestUser, force = false): Promise<SessionView> {
    const session = await this.load(id);
    this.assertCanAct(session, user);
    if (session.status !== SessionStatus.ACTIVE) throw new ConflictException('Only a clinic in progress can be closed');

    const [remaining, pending] = await Promise.all([
      this.prisma.queueToken.findMany({
        where: { sessionId: id, status: { in: OPEN_TOKEN_STATUSES } },
        include: { patient: { select: { fullName: true } } },
        orderBy: { tokenNo: 'asc' },
      }),
      this.labs.pendingForDoctorToday(session.doctorId),
    ]);
    const reassignTo = pending.length ? await this.labs.reassignTarget(session.departmentId, session.doctorId) : null;

    if ((remaining.length || pending.length) && !force) {
      const parts = [
        remaining.length ? `${remaining.length} patient(s) are still in the queue` : '',
        pending.length ? `${pending.length} patient(s) are waiting for test results` : '',
      ].filter(Boolean);
      const body: CloseSessionConflict = {
        message: parts.join(' and '),
        remaining: remaining.map((t) => ({ id: t.id, tokenNo: t.tokenNo, status: t.status, patientName: t.patient.fullName })),
        pendingResults: pending.map((o) => ({ id: o.id, testName: o.testName, patientName: o.patient.fullName, status: o.status })),
        reassignTo,
      };
      throw new ConflictException(body);
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.clinicSession.updateMany({
        where: { id, status: SessionStatus.ACTIVE },
        data: { status: SessionStatus.CLOSED, leftAt: now },
      });
      if (!updated.count) throw new ConflictException('Only a clinic in progress can be closed');
      if (remaining.length) {
        await tx.queueToken.updateMany({ where: { id: { in: remaining.map((t) => t.id) } }, data: { status: TokenStatus.CANCELLED } });
      }
      await this.audit.log(
        {
          actorId: user.id,
          action: force && remaining.length ? 'session.closed_with_patients_waiting' : 'session.closed',
          entityType: 'ClinicSession',
          entityId: id,
          meta: remaining.length ? { cancelledTokens: remaining.map((t) => t.tokenNo) } : undefined,
        },
        tx,
      );
    });

    if (pending.length) {
      if (reassignTo) {
        await this.labs.reassignPending(session.doctorId, reassignTo, session.departmentId, user);
      } else {
        await this.notifications.notifyRoles([Role.NURSE, Role.MANAGER], {
          title: 'Results pending — no doctor on duty',
          body: `${pending.length} patient(s) are waiting for results and nobody is on duty in this department. Set an on-duty doctor.`,
          link: '/results',
        });
      }
    }

    this.events.emit(SessionClosedEvent.key, new SessionClosedEvent(id, remaining.map((t) => t.id), user.id));
    this.events.emit(QueueChangedEvent.key, new QueueChangedEvent(id, session.departmentId));
    this.realtime.sessionChanged(id, session.departmentId);
    return this.viewOf(id);
  }

  /** The doctor's upcoming clinics — follow-up visits are only offered on days the doctor actually sits. */
  async upcoming(doctorId: number, days = BOOKING_HORIZON_DAYS): Promise<SessionView[]> {
    const today = localDate();
    const horizon = Math.min(days, BOOKING_HORIZON_DAYS);
    for (let d = 0; d <= horizon; d++) await this.ensureSessionsForDate(addDays(today, d));
    return this.query.listSessions({
      doctorId,
      date: { gte: dateOnly.toDb(today), lte: dateOnly.toDb(addDays(today, horizon)) },
      status: { in: [SessionStatus.SCHEDULED, SessionStatus.ACTIVE] },
    });
  }

  async load(id: number): Promise<ClinicSession> {
    const session = await this.prisma.clinicSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException('Clinic session not found');
    return session;
  }

  /** Doctors may only operate their own clinics; nurses, reception and admins may act for any doctor. */
  assertCanAct(session: Pick<ClinicSession, 'doctorId'>, user: RequestUser): void {
    if (user.role === Role.DOCTOR && session.doctorId !== user.id) {
      throw new ForbiddenException('This clinic belongs to another doctor');
    }
  }

  private async viewOf(id: number): Promise<SessionView> {
    const [view] = await this.query.listSessions({ id } satisfies Prisma.ClinicSessionWhereInput);
    return view!;
  }
}
