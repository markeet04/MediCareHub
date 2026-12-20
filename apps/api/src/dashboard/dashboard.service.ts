import { Injectable } from '@nestjs/common';
import { AdmissionStatus, ClaimStatus, ComplaintStatus, FaultStatus, GateResult, LabOrderStatus, MessageStatus, SessionStatus, TokenStatus } from '@prisma/client';
import {
  HOSPITAL_TIME_ZONE,
  type ComplaintStatus as ComplaintStatusT,
  type ComplaintsReport,
  type DashboardOverview,
  type PunctualityRow,
  type WaitTimesReport,
} from '@hp/shared';
import { addDays, dateOnly, localDate, localDayRange } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import type { DateRangeDto } from './dashboard.dto';
import { sessionDelayMinutesSql } from './dashboard.sql';

interface Range {
  from: string;
  to: string;
  start: Date;
  end: Date;
}

const round1 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 10) / 10);

/** Read-only management analytics. All aggregation happens in PostgreSQL. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async overview(q: DateRangeDto): Promise<DashboardOverview> {
    const r = this.range(q);
    const today = localDate();
    const now = new Date();
    const { lateThresholdMinutes } = await this.settings.get();
    const todaySessions = await this.prisma.clinicSession.findMany({
      where: { date: dateOnly.toDb(today), status: { not: SessionStatus.CANCELLED } },
      select: { id: true, status: true, scheduledStart: true, arrivedAt: true },
    });
    const late = todaySessions.filter((s) => {
      const ref = s.arrivedAt ?? (s.status === SessionStatus.SCHEDULED ? now : null);
      return ref ? (ref.getTime() - s.scheduledStart.getTime()) / 60_000 >= lateThresholdMinutes : false;
    }).length;
    const sessionIds = todaySessions.map((s) => s.id);

    const [waiting, seen, waitRow, open, overdue, received, resolved, sent, failed, current, updates] = await Promise.all([
      this.prisma.queueToken.count({ where: { sessionId: { in: sessionIds }, status: TokenStatus.WAITING } }),
      this.prisma.queueToken.count({ where: { sessionId: { in: sessionIds }, status: TokenStatus.DONE } }),
      this.prisma.$queryRaw<Array<{ avg: number | null }>>`
        SELECT AVG(EXTRACT(EPOCH FROM (consult_started_at - checked_in_at)) / 60)::float8 AS avg
        FROM queue_tokens
        WHERE session_id = ANY(${sessionIds}::int[]) AND consult_started_at IS NOT NULL AND checked_in_at IS NOT NULL`,
      this.prisma.complaint.count({ where: { status: { not: ComplaintStatus.RESOLVED } } }),
      this.prisma.complaint.count({ where: { status: { not: ComplaintStatus.RESOLVED }, dueAt: { lt: now } } }),
      this.prisma.complaint.count({ where: { createdAt: { gte: r.start, lt: r.end } } }),
      this.prisma.complaint.count({ where: { resolvedAt: { gte: r.start, lt: r.end } } }),
      this.prisma.message.count({
        where: { createdAt: { gte: r.start, lt: r.end }, status: { in: [MessageStatus.SENT, MessageStatus.DELIVERED, MessageStatus.READ] } },
      }),
      this.prisma.message.count({ where: { createdAt: { gte: r.start, lt: r.end }, status: MessageStatus.FAILED } }),
      this.prisma.admission.count({ where: { status: AdmissionStatus.ADMITTED } }),
      this.prisma.attendantUpdate.count({ where: { createdAt: { gte: r.start, lt: r.end } } }),
    ]);

    return {
      range: { from: r.from, to: r.to },
      today: {
        sessions: todaySessions.length,
        activeSessions: todaySessions.filter((s) => s.status === SessionStatus.ACTIVE).length,
        lateSessions: late,
        waiting,
        seen,
        avgWaitMinutes: round1(waitRow[0]?.avg),
      },
      complaints: { open, overdue, receivedInRange: received, resolvedInRange: resolved },
      messages: { sentInRange: sent, failedInRange: failed },
      admissions: { current, updatesInRange: updates },
      ...(await this.extendedOverview(r, now)),
    };
  }

  /** Faults, feedback, labs, pharmacy, gate and claims headline numbers. */
  private async extendedOverview(r: Range, now: Date) {
    const range = { gte: r.start, lt: r.end };
    const soon = new Date(now.getTime() + 48 * 3_600_000);
    const [faultOpen, faultOverdue, faultFixed, fixRow, fbRow, flagged, labsPending, labsUnreviewed, stockRow, gatePending, gateExceptions, claimsOpen, deadlines] =
      await Promise.all([
        this.prisma.faultTicket.count({ where: { status: { not: FaultStatus.FIXED } } }),
        this.prisma.faultTicket.count({ where: { status: { not: FaultStatus.FIXED }, dueAt: { lt: now } } }),
        this.prisma.faultTicket.count({ where: { fixedAt: range } }),
        this.prisma.$queryRaw<Array<{ hours: number | null }>>`
          SELECT (AVG(EXTRACT(EPOCH FROM (fixed_at - created_at)) / 3600))::float8 AS hours
          FROM fault_tickets WHERE fixed_at >= ${r.start} AND fixed_at < ${r.end}`,
        this.prisma.feedback.aggregate({ where: { respondedAt: range, rating: { not: null } }, _avg: { rating: true }, _count: { _all: true } }),
        this.prisma.feedback.count({ where: { flaggedAt: { not: null }, handledAt: null } }),
        this.prisma.labOrder.count({ where: { status: { in: [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED] } } }),
        this.prisma.labOrder.count({ where: { status: LabOrderStatus.REPORT_READY } }),
        this.prisma.$queryRaw<Array<{ low: number; out: number }>>`
          SELECT COUNT(*) FILTER (WHERE stock <= reorder_level)::int AS low, COUNT(*) FILTER (WHERE stock = 0)::int AS out
          FROM medicines WHERE is_active`,
        this.prisma.gateEvent.count({ where: { result: GateResult.PENDING_APPROVAL } }),
        this.prisma.gateEvent.count({ where: { createdAt: range, result: { in: [GateResult.EXCEPTION_APPROVED, GateResult.EXCEPTION_REJECTED, GateResult.PENDING_APPROVAL] } } }),
        this.prisma.healthClaim.count({ where: { status: { notIn: [ClaimStatus.APPROVED, ClaimStatus.REJECTED, ClaimStatus.PAID] } } }),
        this.prisma.claimDeadline.count({ where: { completedAt: null, dueAt: { lte: soon }, claim: { status: { notIn: [ClaimStatus.APPROVED, ClaimStatus.REJECTED, ClaimStatus.PAID] } } } }),
      ]);
    return {
      faults: { open: faultOpen, overdue: faultOverdue, fixedInRange: faultFixed, avgHoursToFix: round1(fixRow[0]?.hours) },
      feedback: { responses: fbRow._count._all, avgRating: round1(fbRow._avg.rating), flaggedOpen: flagged },
      labs: { pendingResults: labsPending, reportsReadyUnreviewed: labsUnreviewed },
      pharmacy: { lowStock: stockRow[0]?.low ?? 0, outOfStock: stockRow[0]?.out ?? 0 },
      gate: { pendingExceptions: gatePending, exceptionsInRange: gateExceptions },
      claims: { open: claimsOpen, deadlinesNext48h: deadlines },
    };
  }

  /** Monthly punctuality per consultant: average arrival delay and patients affected by late starts. */
  async punctuality(q: DateRangeDto): Promise<PunctualityRow[]> {
    const r = this.range(q);
    const { lateThresholdMinutes } = await this.settings.get();
    const rows = await this.prisma.$queryRaw<
      Array<{ id: number; full_name: string; specialty: string | null; sessions: number; late_sessions: number; avg_delay: number; max_delay: number; patients_affected: number }>
    >`
      WITH s AS (
        SELECT cs.doctor_id, ${sessionDelayMinutesSql} AS delay,
               (SELECT COUNT(*) FROM queue_tokens t WHERE t.session_id = cs.id AND t.status <> 'CANCELLED') AS patients
        FROM clinic_sessions cs
        WHERE cs.scheduled_start >= ${r.start} AND cs.scheduled_start < ${r.end}
          AND cs.scheduled_start <= now() AND cs.status <> 'CANCELLED'
      )
      SELECT u.id, u.full_name, dp.specialty,
             COUNT(*)::int AS sessions,
             COUNT(*) FILTER (WHERE s.delay >= ${lateThresholdMinutes})::int AS late_sessions,
             COALESCE(AVG(s.delay), 0)::float8 AS avg_delay,
             COALESCE(MAX(s.delay), 0)::float8 AS max_delay,
             COALESCE(SUM(s.patients) FILTER (WHERE s.delay >= ${lateThresholdMinutes}), 0)::int AS patients_affected
      FROM s
      JOIN users u ON u.id = s.doctor_id
      LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
      GROUP BY u.id, u.full_name, dp.specialty
      ORDER BY avg_delay DESC`;
    return rows.map((x) => ({
      doctor: { id: x.id, fullName: x.full_name, specialty: x.specialty ?? 'General' },
      sessions: x.sessions,
      lateSessions: x.late_sessions,
      avgDelayMinutes: round1(x.avg_delay) ?? 0,
      maxDelayMinutes: Math.round(x.max_delay),
      patientsAffected: x.patients_affected,
    }));
  }

  async waitTimes(q: DateRangeDto): Promise<WaitTimesReport> {
    const r = this.range(q);
    const [byDoctor, byDay] = await Promise.all([
      this.prisma.$queryRaw<Array<{ id: number; full_name: string; consults: number; avg_wait: number | null; avg_consult: number | null }>>`
        SELECT u.id, u.full_name,
               COUNT(*) FILTER (WHERE t.status = 'DONE')::int AS consults,
               (AVG(EXTRACT(EPOCH FROM (t.consult_started_at - t.checked_in_at)) / 60)
                  FILTER (WHERE t.consult_started_at IS NOT NULL AND t.checked_in_at IS NOT NULL))::float8 AS avg_wait,
               (AVG(EXTRACT(EPOCH FROM (t.consult_ended_at - t.consult_started_at)) / 60)
                  FILTER (WHERE t.status = 'DONE' AND t.consult_started_at IS NOT NULL))::float8 AS avg_consult
        FROM queue_tokens t
        JOIN clinic_sessions s ON s.id = t.session_id
        JOIN users u ON u.id = s.doctor_id
        WHERE s.scheduled_start >= ${r.start} AND s.scheduled_start < ${r.end}
        GROUP BY u.id, u.full_name
        ORDER BY avg_wait DESC NULLS LAST`,
      this.prisma.$queryRaw<Array<{ date: Date; patients: number; avg_wait: number | null }>>`
        SELECT s.date,
               COUNT(*) FILTER (WHERE t.status = 'DONE')::int AS patients,
               (AVG(EXTRACT(EPOCH FROM (t.consult_started_at - t.checked_in_at)) / 60)
                  FILTER (WHERE t.consult_started_at IS NOT NULL AND t.checked_in_at IS NOT NULL))::float8 AS avg_wait
        FROM queue_tokens t
        JOIN clinic_sessions s ON s.id = t.session_id
        WHERE s.scheduled_start >= ${r.start} AND s.scheduled_start < ${r.end}
        GROUP BY s.date
        ORDER BY s.date`,
    ]);
    return {
      byDoctor: byDoctor.map((x) => ({
        doctor: { id: x.id, fullName: x.full_name },
        consults: x.consults,
        avgWaitMinutes: round1(x.avg_wait),
        avgConsultMinutes: round1(x.avg_consult),
      })),
      byDay: byDay.map((x) => ({ date: dateOnly.fromDb(x.date), patients: x.patients, avgWaitMinutes: round1(x.avg_wait) })),
    };
  }

  async complaints(q: DateRangeDto): Promise<ComplaintsReport> {
    const r = this.range(q);
    const [byDepartment, byStaff, byWeek, byStatus, resolution] = await Promise.all([
      this.prisma.$queryRaw<Array<{ id: number | null; name: string | null; total: number; open: number; overdue: number }>>`
        SELECT d.id, d.name,
               COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE c.status <> 'RESOLVED')::int AS open,
               COUNT(*) FILTER (WHERE c.status <> 'RESOLVED' AND c.due_at < now())::int AS overdue
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.created_at >= ${r.start} AND c.created_at < ${r.end}
        GROUP BY d.id, d.name
        ORDER BY total DESC`,
      this.prisma.$queryRaw<Array<{ name: string; count: number }>>`
        SELECT INITCAP(LOWER(TRIM(staff_named))) AS name, COUNT(*)::int AS count
        FROM complaints
        WHERE staff_named IS NOT NULL AND TRIM(staff_named) <> ''
          AND created_at >= ${r.start} AND created_at < ${r.end}
        GROUP BY INITCAP(LOWER(TRIM(staff_named)))
        ORDER BY count DESC
        LIMIT 10`,
      this.prisma.$queryRaw<Array<{ week: Date; count: number }>>`
        SELECT date_trunc('week', created_at AT TIME ZONE ${HOSPITAL_TIME_ZONE})::date AS week, COUNT(*)::int AS count
        FROM complaints
        WHERE created_at >= ${r.start} AND created_at < ${r.end}
        GROUP BY 1
        ORDER BY 1`,
      this.prisma.complaint.groupBy({ by: ['status'], where: { createdAt: { gte: r.start, lt: r.end } }, _count: { _all: true } }),
      this.prisma.$queryRaw<Array<{ hours: number | null }>>`
        SELECT (AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600))::float8 AS hours
        FROM complaints
        WHERE resolved_at IS NOT NULL AND created_at >= ${r.start} AND created_at < ${r.end}`,
    ]);
    return {
      byDepartment: byDepartment.map((x) => ({
        department: x.id ? { id: x.id, name: x.name! } : null,
        total: x.total,
        open: x.open,
        overdue: x.overdue,
      })),
      byStaffNamed: byStaff,
      byWeek: byWeek.map((x) => ({ weekStart: dateOnly.fromDb(x.week), count: x.count })),
      byStatus: byStatus.map((x) => ({ status: x.status as ComplaintStatusT, count: x._count._all })),
      avgResolutionHours: round1(resolution[0]?.hours),
    };
  }

  /** Default range: the last 30 days including today (hospital time zone). */
  private range(q: DateRangeDto): Range {
    const to = q.to ?? localDate();
    const from = q.from ?? addDays(to, -29);
    return { from, to, start: localDayRange(from).start, end: localDayRange(to).end };
  }
}
