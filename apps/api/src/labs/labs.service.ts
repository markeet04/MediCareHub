import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LabOrderStatus, Prisma, Role, SessionStatus } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import {
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  type LabOrderView,
  type Paginated,
  type PublicLabReportView,
  type UserRef,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { dateOnly, localDate, localDayRange } from '../common/time';
import { paginate } from '../common/validation';
import { AppConfigService } from '../config/app-config.service';
import { locationText } from '../departments/departments.mapper';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import type { CreateLabOrderDto, LabOrderQueryDto, SubmitLabResultDto } from './labs.dto';
import { labInclude, toLabView, type LabRow } from './labs.mapper';

export const OPEN_LAB: LabOrderStatus[] = [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED, LabOrderStatus.REPORT_READY];
const ALLOWED_MIME: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const MAX_REPORT_BYTES = 10 * 1024 * 1024;

export interface UploadedReport {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

/**
 * Lab orders and the doctor's "waiting for results" list (pain point 2):
 * order → sample → report → patient link + doctor alert → review; and
 * hand-over to the on-duty doctor when a consultant leaves.
 */
@Injectable()
export class LabsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly settings: SettingsService,
  ) {}

  async list(q: LabOrderQueryDto, user: RequestUser): Promise<Paginated<LabOrderView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.LabOrderWhereInput = {
      // "Open" for the lab worklist means work still to do; for a doctor it also includes reports awaiting review.
      status: q.status ?? (q.open ? { in: q.unclaimed || q.claimedByMe ? [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED] : OPEN_LAB } : undefined),
      patientId: q.patientId,
      ...(q.mine ? { assignedDoctorId: user.id } : {}),
      ...(q.claimedByMe ? { claimedById: user.id } : {}),
      ...(q.unclaimed ? { claimedById: null } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.labOrder.findMany({ where, include: labInclude, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], skip, take }),
      this.prisma.labOrder.count({ where }),
    ]);
    return { items: await this.views(rows), total, page, pageSize };
  }

  async get(id: number): Promise<LabOrderView> {
    return (await this.views([await this.load(id)]))[0]!;
  }

  async create(dto: CreateLabOrderDto, user: RequestUser): Promise<LabOrderView> {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true } });
    if (!patient) throw new NotFoundException('Patient not found');
    if (dto.tokenId) {
      const token = await this.prisma.queueToken.findUnique({ where: { id: dto.tokenId }, select: { patientId: true } });
      if (token?.patientId !== dto.patientId) throw new BadRequestException('Token does not belong to this patient');
    }
    const order = await this.prisma.labOrder.create({
      data: {
        patientId: dto.patientId,
        tokenId: dto.tokenId,
        admissionId: dto.admissionId,
        testName: dto.testName,
        notes: dto.notes,
        orderedById: user.id,
        assignedDoctorId: user.id,
      },
      include: labInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'lab.ordered', entityType: 'LabOrder', entityId: order.id, meta: { testName: dto.testName } });
    await this.notifications.notifyRoles([Role.LAB_TECH], {
      title: `New test: ${order.testName}`,
      body: `${order.patient.fullName} · ordered by ${order.orderedBy.fullName}`,
      link: '/lab',
    });
    this.changed(order.id);
    return toLabView(order);
  }

  /** A technician takes an order from the shared worklist (the Blazor lab portal's "claim"). */
  async claim(id: number, user: RequestUser): Promise<LabOrderView> {
    const { count } = await this.prisma.labOrder.updateMany({
      where: { id, claimedById: null, status: { in: [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED] } },
      data: { claimedById: user.id, claimedAt: new Date() },
    });
    if (!count) {
      const o = await this.load(id);
      if (o.claimedBy) throw new ConflictException(o.claimedBy.id === user.id ? 'You have already taken this test' : `${o.claimedBy.fullName} has already taken this test`);
      throw new ConflictException('This test is not open any more');
    }
    await this.audit.log({ actorId: user.id, action: 'lab.claimed', entityType: 'LabOrder', entityId: id });
    this.changed(id);
    return this.get(id);
  }

  async collectSample(id: number, user: RequestUser): Promise<LabOrderView> {
    await this.transition(id, [LabOrderStatus.ORDERED], { status: LabOrderStatus.SAMPLE_COLLECTED, sampleCollectedAt: new Date() }, user, 'lab.sample_collected');
    await this.claimIfFree(id, user);
    return this.get(id);
  }

  /** Whoever works on an unclaimed order takes it. */
  private async claimIfFree(id: number, user: RequestUser) {
    await this.prisma.labOrder.updateMany({ where: { id, claimedById: null }, data: { claimedById: user.id, claimedAt: new Date() } });
  }

  /** Lab enters the result (text and/or file): patient gets a link, the assigned doctor is alerted. */
  async submitResult(id: number, dto: SubmitLabResultDto, file: UploadedReport | undefined, user: RequestUser): Promise<LabOrderView> {
    if (!dto.resultText && !file) throw new BadRequestException('Enter the result or attach the report file');
    const order = await this.load(id);
    if (order.status !== LabOrderStatus.ORDERED && order.status !== LabOrderStatus.SAMPLE_COLLECTED) {
      throw new ConflictException('A report has already been submitted for this test');
    }
    let stored: { key: string } | null = null;
    if (file) {
      const ext = ALLOWED_MIME[file.mimetype];
      if (!ext) throw new BadRequestException('Report must be a PDF, JPG or PNG file');
      if (file.size > MAX_REPORT_BYTES) throw new BadRequestException('Report file must be 10 MB or smaller');
      stored = await this.storage.save('lab-reports', file.buffer, ext);
    }

    const reportToken = randomBytes(18).toString('base64url');
    const updated = await this.prisma.labOrder.update({
      where: { id },
      data: {
        status: LabOrderStatus.REPORT_READY,
        resultText: dto.resultText,
        reportFileKey: stored?.key,
        reportFileName: file?.originalname.slice(0, 120),
        reportMime: file?.mimetype,
        reportToken,
        reportReadyAt: new Date(),
        reportedById: user.id,
        claimedById: order.claimedById ?? user.id,
        claimedAt: order.claimedAt ?? new Date(),
        sampleCollectedAt: order.sampleCollectedAt ?? new Date(),
      },
      include: { ...labInclude, patient: { select: { id: true, fullName: true, phone: true, whatsappOptIn: true } } },
    });
    await this.audit.log({ actorId: user.id, action: 'lab.report_ready', entityType: 'LabOrder', entityId: id });

    await this.notifications.notifyUsers([updated.assignedDoctorId], {
      title: `Result ready: ${updated.testName}`,
      body: `${updated.patient.fullName} — review the report.`,
      link: '/results',
    });
    await this.messaging.send({
      template: MessageTemplateKey.RESULTS_READY,
      to: updated.patient.phone,
      recipientName: updated.patient.fullName,
      vars: { patientName: updated.patient.fullName, testName: updated.testName, link: `${this.config.get('PUBLIC_WEB_URL')}/r/${reportToken}` },
      optedIn: updated.patient.whatsappOptIn,
      entity: { type: 'LabOrder', id },
    });
    this.changed(id);
    return this.get(id);
  }

  async review(id: number, user: RequestUser): Promise<LabOrderView> {
    const order = await this.load(id);
    if (user.role === Role.DOCTOR && order.assignedDoctorId !== user.id) {
      throw new ForbiddenException('This result is assigned to another doctor');
    }
    await this.transition(id, [LabOrderStatus.REPORT_READY], { status: LabOrderStatus.REVIEWED, reviewedAt: new Date() }, user, 'lab.reviewed');
    return this.get(id);
  }

  async cancel(id: number, user: RequestUser): Promise<LabOrderView> {
    await this.transition(id, [LabOrderStatus.ORDERED, LabOrderStatus.SAMPLE_COLLECTED], { status: LabOrderStatus.CANCELLED }, user, 'lab.cancelled');
    return this.get(id);
  }

  /** Staff download of the report file. */
  async file(id: number) {
    const o = await this.load(id);
    if (!o.reportFileKey) throw new NotFoundException('No report file for this test');
    return { stream: this.storage.open(o.reportFileKey), mime: o.reportMime ?? 'application/octet-stream', name: o.reportFileName ?? `report-${id}` };
  }

  // ───────── patient link (public) ─────────

  async publicReport(token: string): Promise<PublicLabReportView> {
    const o = await this.byToken(token);
    const { hospitalName } = await this.settings.get();
    return {
      hospitalName,
      patientName: o.patient.fullName,
      testName: o.testName,
      resultText: o.resultText,
      doctorName: o.assignedDoctor.fullName,
      reportReadyAt: o.reportReadyAt!.toISOString(),
      fileUrl: o.reportFileKey ? `/api/public/reports/${token}/file` : null,
      fileName: o.reportFileName,
    };
  }

  async publicFile(token: string) {
    const o = await this.byToken(token);
    if (!o.reportFileKey) throw new NotFoundException('No report file');
    return { stream: this.storage.open(o.reportFileKey), mime: o.reportMime ?? 'application/octet-stream', name: o.reportFileName ?? 'report' };
  }

  // ───────── doctor leaving with results pending ─────────

  /** Open results this doctor owes to patients seen today. */
  async pendingForDoctorToday(doctorId: number) {
    const { start } = localDayRange(localDate());
    return this.prisma.labOrder.findMany({
      where: { assignedDoctorId: doctorId, status: { in: OPEN_LAB }, createdAt: { gte: start } },
      include: { patient: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** On-duty doctor → a colleague still in clinic → department head. Never the leaving doctor. */
  async reassignTarget(departmentId: number, leavingDoctorId: number): Promise<UserRef | null> {
    const dept = await this.prisma.department.findUnique({
      where: { id: departmentId },
      include: { onDutyDoctor: { select: { id: true, fullName: true, isActive: true } }, head: { select: { id: true, fullName: true, role: true, isActive: true } } },
    });
    if (dept?.onDutyDoctor?.isActive && dept.onDutyDoctor.id !== leavingDoctorId) return { id: dept.onDutyDoctor.id, fullName: dept.onDutyDoctor.fullName };
    const colleague = await this.prisma.clinicSession.findFirst({
      where: { departmentId, date: dateOnly.toDb(localDate()), status: SessionStatus.ACTIVE, doctorId: { not: leavingDoctorId } },
      include: { doctor: { select: { id: true, fullName: true } } },
      orderBy: { scheduledEnd: 'desc' },
    });
    if (colleague) return colleague.doctor;
    if (dept?.head?.isActive && dept.head.role === Role.DOCTOR && dept.head.id !== leavingDoctorId) return { id: dept.head.id, fullName: dept.head.fullName };
    return null;
  }

  /** Hands the leaving doctor's pending results to `to` and tells each patient who will see them. */
  async reassignPending(fromDoctorId: number, to: UserRef, departmentId: number, actor: RequestUser): Promise<number> {
    const pending = await this.pendingForDoctorToday(fromDoctorId);
    if (!pending.length) return 0;
    const from = await this.prisma.user.findUniqueOrThrow({ where: { id: fromDoctorId }, select: { fullName: true } });
    const where = await this.whereToGo(to.id, departmentId);

    await this.prisma.labOrder.updateMany({
      where: { id: { in: pending.map((p) => p.id) } },
      data: { assignedDoctorId: to.id, reassignedAt: new Date(), reassignedFromId: fromDoctorId },
    });
    const orders = await this.prisma.labOrder.findMany({
      where: { id: { in: pending.map((p) => p.id) } },
      include: { patient: { select: { id: true, fullName: true, phone: true, whatsappOptIn: true } } },
    });
    // One message per patient even if several of their tests are pending.
    const seen = new Set<number>();
    for (const o of orders) {
      if (seen.has(o.patientId)) continue;
      seen.add(o.patientId);
      await this.messaging.send({
        template: MessageTemplateKey.RESULTS_REASSIGNED,
        to: o.patient.phone,
        recipientName: o.patient.fullName,
        vars: { patientName: o.patient.fullName, fromDoctor: from.fullName, toDoctor: to.fullName, location: where },
        optedIn: o.patient.whatsappOptIn,
        entity: { type: 'LabOrder', id: o.id },
      });
    }
    await this.notifications.notifyUsers([to.id], {
      title: `${pending.length} pending result(s) handed over to you`,
      body: `${from.fullName} has left. Patients: ${[...new Set(orders.map((o) => o.patient.fullName))].join(', ')}`,
      link: '/results',
    });
    await this.audit.log({ actorId: actor.id, action: 'lab.reassigned', entityType: 'User', entityId: fromDoctorId, meta: { to: to.id, orders: pending.map((p) => p.id) } });
    orders.forEach((o) => this.changed(o.id));
    return pending.length;
  }

  // ───────── internals ─────────

  private async whereToGo(doctorId: number, departmentId: number): Promise<string> {
    const session = await this.prisma.clinicSession.findFirst({
      where: { doctorId, date: dateOnly.toDb(localDate()), status: SessionStatus.ACTIVE },
      include: { department: true },
    });
    if (session) return locationText(session.department, session.room);
    const dept = await this.prisma.department.findUniqueOrThrow({ where: { id: departmentId } });
    return locationText(dept) || dept.name;
  }

  private async transition(id: number, from: LabOrderStatus[], data: Prisma.LabOrderUpdateManyMutationInput, user: RequestUser, action: string) {
    const { count } = await this.prisma.labOrder.updateMany({ where: { id, status: { in: from } }, data });
    if (!count) {
      const exists = await this.prisma.labOrder.count({ where: { id } });
      if (!exists) throw new NotFoundException('Lab order not found');
      throw new ConflictException('This test is not at the right stage for that action');
    }
    await this.audit.log({ actorId: user.id, action, entityType: 'LabOrder', entityId: id });
    this.changed(id);
  }

  private async load(id: number): Promise<LabRow> {
    const o = await this.prisma.labOrder.findUnique({ where: { id }, include: labInclude });
    if (!o) throw new NotFoundException('Lab order not found');
    return o;
  }

  private async byToken(token: string) {
    const o = await this.prisma.labOrder.findUnique({ where: { reportToken: token }, include: labInclude });
    if (!o || !o.reportReadyAt || o.status === LabOrderStatus.CANCELLED) throw new NotFoundException('This report link is not valid');
    return o;
  }

  private async views(rows: LabRow[]): Promise<LabOrderView[]> {
    const ids = [...new Set(rows.map((r) => r.reassignedFromId).filter((x): x is number => !!x))];
    const users = ids.length ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => toLabView(r, r.reassignedFromId ? (byId.get(r.reassignedFromId) ?? null) : null));
  }

  private changed(labOrderId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.LAB_UPDATED, { labOrderId });
  }
}
