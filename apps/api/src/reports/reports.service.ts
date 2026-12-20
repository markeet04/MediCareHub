import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReportType, Role } from '@prisma/client';
import { GENDER_LABELS, LAB_STATUS_LABELS, REPORT_TYPE_LABELS, ROLE_LABELS, TOKEN_STATUS_LABELS, type ReportView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { dateOnly, localDayRange } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { renderReportPdf, type PdfReport, type PdfTable } from './pdf';
import type { GenerateReportDto } from './reports.dto';

type Content = Pick<PdfReport, 'summary' | 'tables'>;
interface Range {
  from?: Date;
  to?: Date;
}

const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' });
/** "1 May 2025" — reports span years, so dates always carry one. */
const withYear = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric' });
const day = (d: Date | null | undefined) => (d ? withYear.format(d) : '');
const countBy = <T>(items: T[], key: (t: T) => string) =>
  [...items.reduce((m, t) => m.set(key(t), (m.get(key(t)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

/**
 * Admin PDF reports, carried over from the Blazor app (User Statistics,
 * Patient Statistics, Appointments, Lab Results) — now over the live data.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<ReportView[]> {
    const rows = await this.prisma.report.findMany({ include: { createdBy: { select: { id: true, fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      label: r.label ?? REPORT_TYPE_LABELS[r.type],
      startDate: r.startDate ? dateOnly.fromDb(r.startDate) : null,
      endDate: r.endDate ? dateOnly.fromDb(r.endDate) : null,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
      hasFile: !!r.fileKey,
    }));
  }

  async generate(dto: GenerateReportDto, actor: RequestUser): Promise<ReportView> {
    if (dto.startDate && dto.endDate && dto.startDate > dto.endDate) throw new BadRequestException('The start date must be before the end date');
    const range: Range = {
      from: dto.startDate ? localDayRange(dto.startDate).start : undefined,
      to: dto.endDate ? localDayRange(dto.endDate).end : undefined,
    };
    const content = await this.build(dto.type, range);
    const { hospitalName } = await this.settings.get();
    const period =
      dto.startDate || dto.endDate ? `${dto.startDate ? day(range.from) : 'Beginning'} – ${dto.endDate ? day(localDayRange(dto.endDate).start) : 'today'}` : 'All time';
    const pdf = await renderReportPdf({
      hospitalName,
      title: REPORT_TYPE_LABELS[dto.type],
      period,
      generatedAt: stamp.format(new Date()),
      generatedBy: actor.fullName,
      ...content,
    });
    const file = await this.storage.save('reports', pdf, 'pdf');
    const r = await this.prisma.report.create({
      data: {
        type: dto.type,
        startDate: dto.startDate ? dateOnly.toDb(dto.startDate) : null,
        endDate: dto.endDate ? dateOnly.toDb(dto.endDate) : null,
        fileKey: file.key,
        createdById: actor.id,
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'report.generated', entityType: 'Report', entityId: r.id, meta: { type: dto.type, startDate: dto.startDate, endDate: dto.endDate } });
    return (await this.list()).find((x) => x.id === r.id)!;
  }

  async file(id: number, actor: RequestUser) {
    const r = await this.prisma.report.findUnique({ where: { id } });
    if (!r?.fileKey) throw new NotFoundException('Report file not found');
    await this.audit.log({ actorId: actor.id, action: 'report.downloaded', entityType: 'Report', entityId: id });
    const name = `${(r.label ?? REPORT_TYPE_LABELS[r.type]).replace(/\s+/g, '-')}_${r.createdAt.toISOString().slice(0, 10)}.pdf`;
    return { stream: this.storage.open(r.fileKey), name };
  }

  async remove(id: number, actor: RequestUser): Promise<void> {
    const r = await this.prisma.report.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Report not found');
    await this.prisma.report.delete({ where: { id } });
    if (r.fileKey) await this.storage.remove(r.fileKey);
    await this.audit.log({ actorId: actor.id, action: 'report.deleted', entityType: 'Report', entityId: id });
  }

  // ───────── report bodies ─────────

  private build(type: ReportType, range: Range): Promise<Content> {
    switch (type) {
      case ReportType.USER_STATISTICS:
        return this.userStatistics(range);
      case ReportType.PATIENT_STATISTICS:
        return this.patientStatistics(range);
      case ReportType.APPOINTMENTS:
        return this.appointments(range);
      case ReportType.LAB_ORDERS:
        return this.labOrders(range);
    }
  }

  private createdIn(range: Range): Prisma.DateTimeFilter | undefined {
    return range.from || range.to ? { ...(range.from ? { gte: range.from } : {}), ...(range.to ? { lt: range.to } : {}) } : undefined;
  }

  private async userStatistics(range: Range): Promise<Content> {
    const [byRole, patients, newUsers, newPatients] = await Promise.all([
      this.prisma.user.groupBy({ by: ['role'], where: { isActive: true }, _count: true }),
      this.prisma.patient.count(),
      this.prisma.user.findMany({ where: { createdAt: this.createdIn(range) }, orderBy: { createdAt: 'desc' }, select: { fullName: true, username: true, role: true, createdAt: true, isActive: true } }),
      this.prisma.patient.count({ where: { createdAt: this.createdIn(range) } }),
    ]);
    const count = (role: Role) => byRole.find((r) => r.role === role)?._count ?? 0;
    const table: PdfTable = {
      title: 'Staff accounts created in this period',
      columns: [
        { header: 'Name', width: 3 },
        { header: 'Username', width: 2 },
        { header: 'Role', width: 2 },
        { header: 'Status', width: 1.2 },
        { header: 'Created', width: 1.6 },
      ],
      rows: newUsers.map((u) => [u.fullName, u.username, ROLE_LABELS[u.role], u.isActive ? 'Active' : 'Inactive', day(u.createdAt)]),
    };
    const roles: PdfTable = {
      title: 'Active staff by role',
      columns: [
        { header: 'Role', width: 3 },
        { header: 'Accounts', width: 1 },
      ],
      rows: Object.values(Role).map((r) => [ROLE_LABELS[r], String(count(r))]),
    };
    return {
      summary: [
        ['Patients', String(patients)],
        ['Doctors', String(count(Role.DOCTOR))],
        ['Other staff', String(byRole.reduce((s, r) => s + r._count, 0) - count(Role.DOCTOR))],
        ['New patients in period', String(newPatients)],
      ],
      tables: [roles, table],
    };
  }

  private async patientStatistics(range: Range): Promise<Content> {
    const patients = await this.prisma.patient.findMany({ where: { createdAt: this.createdIn(range) }, orderBy: { createdAt: 'desc' } });
    const genders = countBy(patients, (p) => (p.gender ? GENDER_LABELS[p.gender] : 'Not recorded'));
    return {
      summary: [
        ['Patients registered', String(patients.length)],
        ...genders.slice(0, 3).map(([g, n]) => [g, String(n)] as [string, string]),
      ],
      tables: [
        {
          title: 'Gender distribution',
          columns: [
            { header: 'Gender', width: 3 },
            { header: 'Patients', width: 1 },
          ],
          rows: genders.map(([g, n]) => [g, String(n)]),
        },
        {
          title: 'Patients',
          columns: [
            { header: 'Name', width: 3 },
            { header: 'CNIC', width: 2.2 },
            { header: 'Phone', width: 2 },
            { header: 'Gender', width: 1.2 },
            { header: 'Date of birth', width: 1.6 },
            { header: 'Blood', width: 0.9 },
            { header: 'Registered', width: 1.6 },
          ],
          rows: patients.map((p) => [
            p.fullName,
            p.cnic ?? '',
            p.phone,
            p.gender ? GENDER_LABELS[p.gender] : '',
            p.dateOfBirth ? dateOnly.fromDb(p.dateOfBirth) : '',
            p.bloodGroup ?? '',
            day(p.createdAt),
          ]),
        },
      ],
    };
  }

  private async appointments(range: Range): Promise<Content> {
    const tokens = await this.prisma.queueToken.findMany({
      where: { session: { scheduledStart: this.createdIn(range) } },
      include: { patient: { select: { fullName: true } }, session: { include: { doctor: { select: { fullName: true } }, department: { select: { name: true } } } } },
      orderBy: [{ session: { scheduledStart: 'desc' } }, { tokenNo: 'asc' }],
    });
    const byStatus = countBy(tokens, (t) => TOKEN_STATUS_LABELS[t.status]);
    const seen = tokens.filter((t) => t.checkedInAt && t.consultStartedAt);
    const avgWait = seen.length ? Math.round(seen.reduce((s, t) => s + (t.consultStartedAt!.getTime() - t.checkedInAt!.getTime()), 0) / seen.length / 60_000) : null;
    return {
      summary: [
        ['Appointments', String(tokens.length)],
        ['Seen', String(tokens.filter((t) => t.status === 'DONE').length)],
        ['Cancelled / no-show', String(tokens.filter((t) => t.status === 'CANCELLED' || t.status === 'NO_SHOW').length)],
        ['Average wait', avgWait === null ? '—' : `${avgWait} min`],
      ],
      tables: [
        {
          title: 'By status',
          columns: [
            { header: 'Status', width: 3 },
            { header: 'Appointments', width: 1 },
          ],
          rows: byStatus.map(([s, n]) => [s, String(n)]),
        },
        {
          title: 'Appointments',
          columns: [
            { header: 'Date', width: 1.6 },
            { header: 'Token', width: 0.8 },
            { header: 'Patient', width: 2.6 },
            { header: 'Doctor', width: 2.4 },
            { header: 'Department', width: 2 },
            { header: 'Status', width: 1.4 },
          ],
          rows: tokens.map((t) => [day(t.session.scheduledStart), `#${t.tokenNo}`, t.patient.fullName, t.session.doctor.fullName, t.session.department.name, TOKEN_STATUS_LABELS[t.status]]),
        },
      ],
    };
  }

  private async labOrders(range: Range): Promise<Content> {
    const orders = await this.prisma.labOrder.findMany({
      where: { createdAt: this.createdIn(range) },
      include: { patient: { select: { fullName: true } }, assignedDoctor: { select: { fullName: true } }, reportedBy: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const byStatus = countBy(orders, (o) => LAB_STATUS_LABELS[o.status]);
    const done = orders.filter((o) => o.reportReadyAt);
    const avgHours = done.length ? Math.round((done.reduce((s, o) => s + (o.reportReadyAt!.getTime() - o.createdAt.getTime()), 0) / done.length / 3_600_000) * 10) / 10 : null;
    return {
      summary: [
        ['Tests ordered', String(orders.length)],
        ['Results reported', String(done.length)],
        ['Still pending', String(orders.filter((o) => o.status === 'ORDERED' || o.status === 'SAMPLE_COLLECTED').length)],
        ['Average turnaround', avgHours === null ? '—' : `${avgHours} h`],
      ],
      tables: [
        {
          title: 'By status',
          columns: [
            { header: 'Status', width: 3 },
            { header: 'Tests', width: 1 },
          ],
          rows: byStatus.map(([s, n]) => [s, String(n)]),
        },
        {
          title: 'Lab results',
          columns: [
            { header: 'Ordered', width: 1.5 },
            { header: 'Patient', width: 2.4 },
            { header: 'Test', width: 2.4 },
            { header: 'Doctor', width: 2.2 },
            { header: 'Status', width: 1.5 },
            { header: 'Reported by', width: 2 },
          ],
          rows: orders.map((o) => [day(o.createdAt), o.patient.fullName, o.testName, o.assignedDoctor.fullName, LAB_STATUS_LABELS[o.status], o.reportedBy?.fullName ?? '']),
        },
      ],
    };
  }
}
