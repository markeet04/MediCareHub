import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdmissionStatus, AttendantUpdateType, Prisma } from '@prisma/client';
import {
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  normalizePhone,
  type AdmissionDetail,
  type AdmissionView,
  type AttendantUpdateView,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import { BillingService } from '../billing/billing.service';
import type { RequestUser } from '../common/auth/request-user';
import { MessagingService } from '../messaging/messaging.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { AdmissionQueryDto, CreateAdmissionDto, SendAttendantUpdateDto, UpdateAdmissionDto } from './admissions.dto';
import { attendantUpdateText } from './attendant-text';

const updateInclude = {
  sentBy: { select: { id: true, fullName: true } },
  message: { select: { status: true } },
} satisfies Prisma.AttendantUpdateInclude;

const admissionInclude = {
  patient: { select: { id: true, fullName: true, phone: true } },
  department: { select: { id: true, name: true } },
  updates: { include: updateInclude, orderBy: { createdAt: 'desc' }, take: 1 },
  package: { select: { id: true, name: true, price: true } },
} satisfies Prisma.AdmissionInclude;

type AdmissionRow = Prisma.AdmissionGetPayload<{ include: typeof admissionInclude }>;
type UpdateRow = Prisma.AttendantUpdateGetPayload<{ include: typeof updateInclude }>;

const toUpdateView = (u: UpdateRow): AttendantUpdateView => ({
  id: u.id,
  type: u.type,
  text: u.text,
  sentBy: u.sentBy,
  messageStatus: u.message?.status ?? null,
  createdAt: u.createdAt.toISOString(),
});

const toAdmissionView = (a: AdmissionRow, visitorsInside = 0): AdmissionView => ({
  package: a.package ? { id: a.package.id, name: a.package.name, price: a.package.price.toNumber() } : null,
  visitorsInside,
  id: a.id,
  patient: a.patient,
  department: a.department,
  ward: a.ward,
  bed: a.bed,
  status: a.status,
  admittedAt: a.admittedAt.toISOString(),
  dischargedAt: a.dischargedAt?.toISOString() ?? null,
  attendant: { name: a.attendantName, phone: a.attendantPhone, relation: a.attendantRelation, whatsappOptIn: a.attendantOptIn },
  lastUpdate: a.updates[0] ? toUpdateView(a.updates[0]) : null,
});

/** Inpatient admissions and one-tap status messages to the registered attendant. */
@Injectable()
export class AdmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly billing: BillingService,
  ) {}

  /** Visitors currently inside per admission: passes whose latest counted gate scan is an entry. */
  private async insideCounts(admissionIds: number[]): Promise<Map<number, number>> {
    if (!admissionIds.length) return new Map();
    const rows = await this.prisma.$queryRaw<Array<{ admission_id: number; inside: number }>>`
      SELECT admission_id, COUNT(*)::int AS inside
      FROM (
        SELECT DISTINCT ON (pass_id) pass_id, admission_id, direction
        FROM gate_events
        WHERE admission_id = ANY(${admissionIds}::int[]) AND pass_id IS NOT NULL AND result IN ('ALLOWED', 'EXCEPTION_APPROVED')
        ORDER BY pass_id, created_at DESC
      ) latest
      WHERE direction = 'IN'
      GROUP BY admission_id`;
    return new Map(rows.map((r) => [r.admission_id, r.inside]));
  }

  private async view(a: AdmissionRow): Promise<AdmissionView> {
    return toAdmissionView(a, (await this.insideCounts([a.id])).get(a.id) ?? 0);
  }

  async list(q: AdmissionQueryDto): Promise<AdmissionView[]> {
    const search = q.search ? normalizePhone(q.search) : null;
    const rows = await this.prisma.admission.findMany({
      where: {
        status: q.status ?? AdmissionStatus.ADMITTED,
        departmentId: q.departmentId,
        ...(q.search
          ? {
              OR: [
                { patient: { fullName: { contains: q.search, mode: 'insensitive' } } },
                { ward: { contains: q.search, mode: 'insensitive' } },
                { attendantName: { contains: q.search, mode: 'insensitive' } },
                ...(search ? [{ attendantPhone: search }, { patient: { phone: search } }] : []),
              ],
            }
          : {}),
      },
      include: admissionInclude,
      orderBy: { admittedAt: 'desc' },
      take: 200,
    });
    const inside = await this.insideCounts(rows.map((r) => r.id));
    return rows.map((r) => toAdmissionView(r, inside.get(r.id) ?? 0));
  }

  async detail(id: number): Promise<AdmissionDetail> {
    const a = await this.prisma.admission.findUnique({ where: { id }, include: admissionInclude });
    if (!a) throw new NotFoundException('Admission not found');
    const updates = await this.prisma.attendantUpdate.findMany({ where: { admissionId: id }, include: updateInclude, orderBy: { createdAt: 'desc' } });
    return { ...(await this.view(a)), updates: updates.map(toUpdateView) };
  }

  async create(dto: CreateAdmissionDto, user: RequestUser): Promise<AdmissionView> {
    const active = await this.prisma.admission.findFirst({ where: { patientId: dto.patientId, status: AdmissionStatus.ADMITTED } });
    if (active) throw new ConflictException(`This patient is already admitted (${active.ward})`);

    const a = await this.prisma.admission.create({
      data: {
        patientId: dto.patientId,
        departmentId: dto.departmentId,
        ward: dto.ward,
        bed: dto.bed,
        admittedById: user.id,
        attendantName: dto.attendant.name,
        attendantPhone: dto.attendant.phone,
        attendantRelation: dto.attendant.relation,
        attendantOptIn: dto.attendant.whatsappOptIn,
      },
      include: admissionInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'admission.created', entityType: 'Admission', entityId: a.id });
    this.changed(a.id, a.departmentId);
    return this.view(a);
  }

  async update(id: number, dto: UpdateAdmissionDto, user: RequestUser): Promise<AdmissionView> {
    const before = await this.prisma.admission.findUnique({ where: { id }, select: { packageId: true } });
    if (!before) throw new NotFoundException('Admission not found');
    const a = await this.prisma.admission.update({
      where: { id },
      data: {
        ward: dto.ward,
        bed: dto.bed,
        attendantName: dto.attendant?.name,
        attendantPhone: dto.attendant?.phone,
        attendantRelation: dto.attendant?.relation,
        attendantOptIn: dto.attendant?.whatsappOptIn,
        packageId: dto.packageId,
      },
      include: admissionInclude,
    });
    if (dto.packageId !== undefined && dto.packageId !== before.packageId) {
      await this.billing.applyPackage(id, dto.packageId, user);
    }
    await this.audit.log({ actorId: user.id, action: 'admission.updated', entityType: 'Admission', entityId: id, meta: { ...dto } });
    this.changed(id, a.departmentId);
    return this.view(a);
  }

  /** Discharge; if the bill has items it is finalised and the itemised link is sent on WhatsApp. */
  async discharge(id: number, user: RequestUser): Promise<AdmissionView> {
    const { count } = await this.prisma.admission.updateMany({
      where: { id, status: AdmissionStatus.ADMITTED },
      data: { status: AdmissionStatus.DISCHARGED, dischargedAt: new Date() },
    });
    if (!count) throw new BadRequestException('This admission is not active');
    await this.audit.log({ actorId: user.id, action: 'admission.discharged', entityType: 'Admission', entityId: id });
    // Visitor passes end with the stay.
    await this.prisma.visitorPass.updateMany({ where: { admissionId: id, status: 'ACTIVE' }, data: { status: 'REVOKED', revokedAt: new Date() } });
    const bill = await this.prisma.bill.findUnique({ where: { admissionId: id }, include: { _count: { select: { items: true } } } });
    if (bill && bill._count.items > 0 && !bill.sentAt) await this.billing.finalizeAndSend(id, user);
    const a = await this.prisma.admission.findUniqueOrThrow({ where: { id }, include: admissionInclude });
    this.changed(id, a.departmentId);
    return this.view(a);
  }

  /** One tap on the nurse tablet → a WhatsApp to the attendant + an entry in the timeline. */
  async sendUpdate(id: number, dto: SendAttendantUpdateDto, user: RequestUser): Promise<AttendantUpdateView> {
    const a = await this.prisma.admission.findUnique({ where: { id }, include: { patient: { select: { fullName: true } } } });
    if (!a) throw new NotFoundException('Admission not found');
    if (a.status !== AdmissionStatus.ADMITTED) throw new BadRequestException('Patient has been discharged');

    const text = attendantUpdateText({ type: dto.type, patientName: a.patient.fullName, ward: a.ward, detail: dto.detail, place: dto.place });
    const isCall = dto.type === AttendantUpdateType.CALL_ATTENDANT;
    const message = await this.messaging.send({
      template: isCall ? MessageTemplateKey.CALL_ATTENDANT : MessageTemplateKey.ATTENDANT_UPDATE,
      to: a.attendantPhone,
      recipientName: a.attendantName,
      vars: isCall
        ? { attendantName: a.attendantName, patientName: a.patient.fullName, place: dto.place! }
        : { attendantName: a.attendantName, patientName: a.patient.fullName, update: text },
      optedIn: a.attendantOptIn,
      entity: { type: 'Admission', id },
    });

    const update = await this.prisma.attendantUpdate.create({
      data: { admissionId: id, type: dto.type, text, sentById: user.id, messageId: message.id },
      include: updateInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'admission.attendant_update', entityType: 'Admission', entityId: id, meta: { type: dto.type } });
    this.changed(id, a.departmentId);
    return toUpdateView(update);
  }

  private changed(admissionId: number, departmentId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.ADMISSION_UPDATED, { admissionId, departmentId });
  }
}
