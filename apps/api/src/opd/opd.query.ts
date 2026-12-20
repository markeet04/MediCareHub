import { Injectable, NotFoundException } from '@nestjs/common';
import { LabOrderStatus, Prisma, SessionStatus, TokenStatus } from '@prisma/client';
import type { SessionCounts, SessionDetail, SessionView, TokenView } from '@hp/shared';
import { dateOnly, minutesBetween } from '../common/time';
import { locationText } from '../departments/departments.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService, type Settings } from '../settings/settings.service';
import { computeQueue, type QueueState } from './eta';

export const sessionInclude = {
  doctor: { select: { id: true, fullName: true, doctorProfile: { select: { specialty: true, avgConsultSeconds: true } } } },
  department: true,
} satisfies Prisma.ClinicSessionInclude;

export type SessionRow = Prisma.ClinicSessionGetPayload<{ include: typeof sessionInclude }>;

export const tokenInclude = {
  patient: { select: { id: true, fullName: true, phone: true, whatsappOptIn: true } },
  _count: { select: { labOrders: { where: { status: { in: [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED, LabOrderStatus.REPORT_READY] } } } } },
} satisfies Prisma.QueueTokenInclude;

export type TokenRow = Prisma.QueueTokenGetPayload<{ include: typeof tokenInclude }>;

type TokenLite = Pick<TokenRow, 'id' | 'sessionId' | 'tokenNo' | 'status' | 'calledAt' | 'consultStartedAt'>;

/** A session plus its tokens and the derived queue state — what listeners and views need. */
export interface LoadedQueue {
  session: SessionRow;
  tokens: TokenRow[];
  state: QueueState;
  avgConsultMinutes: number;
  settings: Settings;
}

export function avgConsultMinutes(session: SessionRow, settings: Settings): number {
  const seconds = session.doctor.doctorProfile?.avgConsultSeconds;
  return seconds ? seconds / 60 : settings.defaultConsultMinutes;
}

export function sessionDelayMinutes(session: Pick<SessionRow, 'arrivedAt' | 'scheduledStart' | 'status'>, now: Date): number {
  if (session.arrivedAt) return Math.max(0, Math.round(minutesBetween(session.scheduledStart, session.arrivedAt)));
  if (session.status === SessionStatus.SCHEDULED && now > session.scheduledStart) {
    return Math.round(minutesBetween(session.scheduledStart, now));
  }
  return 0;
}

export const sessionLocation = (s: SessionRow) => locationText(s.department, s.room);

function counts(tokens: TokenLite[]): SessionCounts {
  const c: SessionCounts = { booked: 0, waiting: 0, inProgress: 0, done: 0, noShow: 0, cancelled: 0, total: tokens.length };
  for (const t of tokens) {
    if (t.status === TokenStatus.BOOKED) c.booked++;
    else if (t.status === TokenStatus.WAITING) c.waiting++;
    else if (t.status === TokenStatus.CALLED || t.status === TokenStatus.IN_CONSULT) c.inProgress++;
    else if (t.status === TokenStatus.DONE) c.done++;
    else if (t.status === TokenStatus.NO_SHOW) c.noShow++;
    else c.cancelled++;
  }
  return c;
}

@Injectable()
export class OpdQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  async listSessions(where: Prisma.ClinicSessionWhereInput): Promise<SessionView[]> {
    const [sessions, settings] = await Promise.all([
      this.prisma.clinicSession.findMany({ where, include: sessionInclude, orderBy: [{ scheduledStart: 'asc' }, { id: 'asc' }] }),
      this.settingsService.get(),
    ]);
    if (sessions.length === 0) return [];
    const tokens = await this.prisma.queueToken.findMany({
      where: { sessionId: { in: sessions.map((s) => s.id) } },
      select: { id: true, sessionId: true, tokenNo: true, status: true, calledAt: true, consultStartedAt: true },
    });
    const bySession = new Map<number, TokenLite[]>();
    for (const t of tokens) bySession.set(t.sessionId, [...(bySession.get(t.sessionId) ?? []), t]);

    const now = new Date();
    return sessions.map((s) => this.toSessionView(s, bySession.get(s.id) ?? [], settings, now));
  }

  async loadQueue(sessionId: number): Promise<LoadedQueue> {
    const [session, settings] = await Promise.all([
      this.prisma.clinicSession.findUnique({ where: { id: sessionId }, include: sessionInclude }),
      this.settingsService.get(),
    ]);
    if (!session) throw new NotFoundException('Clinic session not found');
    const tokens = await this.prisma.queueToken.findMany({ where: { sessionId }, include: tokenInclude, orderBy: { tokenNo: 'asc' } });
    const avg = avgConsultMinutes(session, settings);
    const state = computeQueue({
      now: new Date(),
      sessionStatus: session.status,
      scheduledStart: session.scheduledStart,
      avgConsultMinutes: avg,
      tokens,
    });
    return { session, tokens, state, avgConsultMinutes: avg, settings };
  }

  async getSessionDetail(sessionId: number): Promise<SessionDetail> {
    const q = await this.loadQueue(sessionId);
    return {
      ...this.toSessionView(q.session, q.tokens, q.settings, new Date()),
      tokens: q.tokens.map((t) => this.toTokenView(t, q.state)),
    };
  }

  async getToken(tokenId: number): Promise<TokenView> {
    const token = await this.prisma.queueToken.findUnique({ where: { id: tokenId }, select: { sessionId: true } });
    if (!token) throw new NotFoundException('Token not found');
    const q = await this.loadQueue(token.sessionId);
    return this.toTokenView(q.tokens.find((t) => t.id === tokenId)!, q.state);
  }

  toTokenView(t: TokenRow, state: QueueState): TokenView {
    const pos = state.positions.get(t.id);
    return {
      id: t.id,
      sessionId: t.sessionId,
      tokenNo: t.tokenNo,
      status: t.status,
      channel: t.channel,
      reason: t.reason,
      patient: t.patient,
      ahead: pos?.ahead ?? null,
      etaMinutes: pos?.etaMinutes ?? null,
      checkedInAt: t.checkedInAt?.toISOString() ?? null,
      calledAt: t.calledAt?.toISOString() ?? null,
      consultStartedAt: t.consultStartedAt?.toISOString() ?? null,
      consultEndedAt: t.consultEndedAt?.toISOString() ?? null,
      feeAmount: t.feeAmount?.toNumber() ?? null,
      feeCollectedAt: t.feeCollectedAt?.toISOString() ?? null,
      feeWaived: t.feeWaived,
      pendingResults: t._count.labOrders,
      createdAt: t.createdAt.toISOString(),
    };
  }

  toSessionView(s: SessionRow, tokens: TokenLite[], settings: Settings, now: Date): SessionView {
    const avg = avgConsultMinutes(s, settings);
    const state = computeQueue({ now, sessionStatus: s.status, scheduledStart: s.scheduledStart, avgConsultMinutes: avg, tokens });
    const delayMinutes = sessionDelayMinutes(s, now);
    return {
      id: s.id,
      date: dateOnly.fromDb(s.date),
      scheduledStart: s.scheduledStart.toISOString(),
      scheduledEnd: s.scheduledEnd.toISOString(),
      status: s.status,
      arrivedAt: s.arrivedAt?.toISOString() ?? null,
      leftAt: s.leftAt?.toISOString() ?? null,
      delayMinutes,
      isLate: delayMinutes >= settings.lateThresholdMinutes,
      lateNotifiedAt: s.lateNotifiedAt?.toISOString() ?? null,
      doctor: { id: s.doctor.id, fullName: s.doctor.fullName, specialty: s.doctor.doctorProfile?.specialty ?? 'General' },
      department: { id: s.department.id, name: s.department.name, locationText: locationText(s.department) },
      room: s.room,
      locationText: sessionLocation(s),
      counts: counts(tokens),
      avgConsultMinutes: Math.round(avg * 10) / 10,
      nowServing: state.nowServing,
    };
  }
}
