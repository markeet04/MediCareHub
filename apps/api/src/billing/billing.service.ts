import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillItemCategory, BillStatus, Prisma, Role, type CarePackage } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import {
  MessageTemplateKey,
  PROCEDURE_TYPE_LABELS,
  Rooms,
  SocketEvent,
  type AdmissionFinance,
  type BillView,
  type CarePackageView,
  type ProcedureView,
  type PublicBillView,
  type PublicPackageView,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { AppConfigService } from '../config/app-config.service';
import { MessagingService } from '../messaging/messaging.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import type { AddBillItemDto, CreateProcedureDto, PackageQueryDto, SendPackageDto, UpsertPackageDto } from './billing.dto';

const user = { select: { id: true, fullName: true } } as const;
const procedureInclude = { consultant: user, attendanceLoggedBy: user, billItems: { select: { id: true } } } satisfies Prisma.ProcedureInclude;
const billInclude = { items: { include: { addedBy: user }, orderBy: { createdAt: 'asc' } } } satisfies Prisma.BillInclude;

type ProcedureRow = Prisma.ProcedureGetPayload<{ include: typeof procedureInclude }>;
type BillRow = Prisma.BillGetPayload<{ include: typeof billInclude }>;

const toProcedureView = (p: ProcedureRow): ProcedureView => ({
  id: p.id,
  type: p.type,
  description: p.description,
  consultant: p.consultant,
  performedAt: p.performedAt.toISOString(),
  attendanceLoggedAt: p.attendanceLoggedAt?.toISOString() ?? null,
  attendanceLoggedBy: p.attendanceLoggedBy,
  feeBilled: p.billItems.length > 0,
});

const money = (d: Prisma.Decimal | number) => Math.round(Number(d) * 100) / 100;

function toBillView(b: BillRow): BillView {
  const items = b.items.map((i) => ({
    id: i.id,
    category: i.category,
    description: i.description,
    quantity: i.quantity,
    unitPrice: money(i.unitPrice),
    amount: money(Number(i.unitPrice) * i.quantity),
    procedureId: i.procedureId,
    addedBy: i.addedBy,
    createdAt: i.createdAt.toISOString(),
  }));
  return {
    id: b.id,
    admissionId: b.admissionId,
    status: b.status,
    items,
    total: money(items.reduce((s, i) => s + i.amount, 0)),
    finalizedAt: b.finalizedAt?.toISOString() ?? null,
    sentAt: b.sentAt?.toISOString() ?? null,
    link: `/b/${b.viewToken}`,
  };
}

const toPackageView = (p: CarePackage & { department: { id: number; name: string } | null }): CarePackageView => ({
  id: p.id,
  name: p.name,
  department: p.department,
  price: money(p.price),
  inclusions: p.inclusions,
  exclusions: p.exclusions,
  isActive: p.isActive,
});

/**
 * Billing transparency (pain point 8): package prices shared before admission,
 * itemised bill sent at discharge, and a consultant fee that can only be billed
 * when that consultant's attendance at the delivery/procedure was logged.
 */
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly settings: SettingsService,
  ) {}

  // ───────── procedures & consultant attendance ─────────

  async finance(admissionId: number): Promise<AdmissionFinance> {
    await this.assertAdmission(admissionId);
    const [procedures, bill] = await Promise.all([
      this.prisma.procedure.findMany({ where: { admissionId }, include: procedureInclude, orderBy: { performedAt: 'asc' } }),
      this.prisma.bill.findUnique({ where: { admissionId }, include: billInclude }),
    ]);
    return { procedures: procedures.map(toProcedureView), bill: bill ? toBillView(bill) : null };
  }

  async addProcedure(admissionId: number, dto: CreateProcedureDto, actor: RequestUser): Promise<ProcedureView> {
    await this.assertAdmission(admissionId);
    const consultant = await this.prisma.user.findUnique({ where: { id: dto.consultantId }, select: { role: true, isActive: true } });
    if (consultant?.role !== Role.DOCTOR || !consultant.isActive) throw new BadRequestException('Consultant must be an active doctor');
    const p = await this.prisma.procedure.create({
      data: { admissionId, type: dto.type, description: dto.description, consultantId: dto.consultantId },
      include: procedureInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'procedure.recorded', entityType: 'Procedure', entityId: p.id, meta: { type: dto.type } });
    this.changed(admissionId);
    return toProcedureView(p);
  }

  /** "Consultant present" — logged by the theatre/ward nurse or by the consultant themself. */
  async logAttendance(procedureId: number, actor: RequestUser): Promise<ProcedureView> {
    const p = await this.prisma.procedure.findUnique({ where: { id: procedureId } });
    if (!p) throw new NotFoundException('Procedure not found');
    if (actor.role === Role.DOCTOR && p.consultantId !== actor.id) throw new ForbiddenException('Only the consultant themself or nursing staff can log attendance');
    if (p.attendanceLoggedAt) throw new ConflictException('Attendance is already logged');
    const updated = await this.prisma.procedure.update({
      where: { id: procedureId },
      data: { attendanceLoggedAt: new Date(), attendanceLoggedById: actor.id },
      include: procedureInclude,
    });
    await this.audit.log({ actorId: actor.id, action: 'procedure.consultant_attendance_logged', entityType: 'Procedure', entityId: procedureId });
    this.changed(p.admissionId);
    return toProcedureView(updated);
  }

  // ───────── bill ─────────

  async addItem(admissionId: number, dto: AddBillItemDto, actor: RequestUser): Promise<BillView> {
    const bill = await this.ensureBill(admissionId);
    if (bill.status !== BillStatus.OPEN) throw new ConflictException('The bill is finalised');

    let description = dto.description ?? '';
    if (dto.category !== BillItemCategory.CONSULTANT_FEE && !description) throw new BadRequestException('Describe the item');
    if (dto.category === BillItemCategory.CONSULTANT_FEE) {
      if (!dto.procedureId) throw new BadRequestException('A consultant fee must be linked to a delivery or procedure');
      const p = await this.prisma.procedure.findUnique({ where: { id: dto.procedureId }, include: { consultant: user, billItems: { select: { id: true } } } });
      if (!p || p.admissionId !== admissionId) throw new BadRequestException('Procedure does not belong to this admission');
      // The rule behind "pay only for the consultant you actually got".
      if (!p.attendanceLoggedAt) throw new ConflictException(`${p.consultant.fullName}'s attendance at this ${PROCEDURE_TYPE_LABELS[p.type].toLowerCase()} was not logged, so the consultant fee cannot be billed`);
      if (p.billItems.length) throw new ConflictException('The consultant fee for this procedure is already on the bill');
      description = `${p.consultant.fullName} — ${PROCEDURE_TYPE_LABELS[p.type]}${dto.description ? ` (${dto.description})` : ''}`;
    } else if (dto.procedureId) {
      throw new BadRequestException('Only consultant fees are linked to a procedure');
    }

    await this.prisma.billItem.create({
      data: { billId: bill.id, category: dto.category, description, quantity: dto.quantity, unitPrice: dto.unitPrice, procedureId: dto.procedureId, addedById: actor.id },
    });
    await this.audit.log({ actorId: actor.id, action: 'bill.item_added', entityType: 'Bill', entityId: bill.id, meta: { category: dto.category, description, amount: dto.unitPrice * dto.quantity } });
    this.changed(admissionId);
    return this.billView(admissionId);
  }

  async removeItem(itemId: number, actor: RequestUser): Promise<BillView> {
    const item = await this.prisma.billItem.findUnique({ where: { id: itemId }, include: { bill: true } });
    if (!item) throw new NotFoundException('Bill item not found');
    if (item.bill.status !== BillStatus.OPEN) throw new ConflictException('The bill is finalised');
    await this.prisma.billItem.delete({ where: { id: itemId } });
    await this.audit.log({ actorId: actor.id, action: 'bill.item_removed', entityType: 'Bill', entityId: item.billId, meta: { description: item.description } });
    this.changed(item.bill.admissionId);
    return this.billView(item.bill.admissionId);
  }

  /** Replaces the package line on the bill when the admission's package changes. */
  async applyPackage(admissionId: number, packageId: number | null, actor: RequestUser): Promise<void> {
    const bill = await this.ensureBill(admissionId);
    if (bill.status !== BillStatus.OPEN) throw new ConflictException('The bill is finalised');
    await this.prisma.billItem.deleteMany({ where: { billId: bill.id, category: BillItemCategory.PACKAGE } });
    if (packageId) {
      const pkg = await this.prisma.carePackage.findUnique({ where: { id: packageId } });
      if (!pkg) throw new BadRequestException('Package not found');
      await this.prisma.billItem.create({
        data: { billId: bill.id, category: BillItemCategory.PACKAGE, description: `${pkg.name} (package)`, quantity: 1, unitPrice: pkg.price, addedById: actor.id },
      });
    }
    this.changed(admissionId);
  }

  /** Finalises the bill and sends the itemised link on WhatsApp (done automatically at discharge). */
  async finalizeAndSend(admissionId: number, actor: RequestUser): Promise<BillView> {
    const bill = await this.ensureBill(admissionId);
    const view = await this.billView(admissionId);
    if (!view.items.length) throw new BadRequestException('The bill has no items');
    if (bill.status === BillStatus.OPEN) {
      await this.prisma.bill.update({ where: { id: bill.id }, data: { status: BillStatus.FINALIZED, finalizedAt: new Date() } });
    }
    const a = await this.prisma.admission.findUniqueOrThrow({ where: { id: admissionId }, include: { patient: true } });
    // The attendant is the one dealing with the cashier; fall back to the patient's own number.
    const toAttendant = a.attendantOptIn;
    await this.messaging.send({
      template: MessageTemplateKey.BILL_READY,
      to: toAttendant ? a.attendantPhone : a.patient.phone,
      recipientName: toAttendant ? a.attendantName : a.patient.fullName,
      vars: { patientName: a.patient.fullName, total: view.total.toLocaleString('en-PK'), link: `${this.config.get('PUBLIC_WEB_URL')}${view.link}` },
      optedIn: toAttendant || a.patient.whatsappOptIn,
      entity: { type: 'Bill', id: bill.id },
    });
    await this.prisma.bill.update({ where: { id: bill.id }, data: { sentAt: new Date() } });
    await this.audit.log({ actorId: actor.id, action: 'bill.finalized_sent', entityType: 'Bill', entityId: bill.id, meta: { total: view.total } });
    this.changed(admissionId);
    return this.billView(admissionId);
  }

  async publicBill(token: string): Promise<PublicBillView> {
    const b = await this.prisma.bill.findUnique({
      where: { viewToken: token },
      include: { ...billInclude, admission: { include: { patient: { select: { fullName: true } }, package: { select: { name: true } } } } },
    });
    if (!b) throw new NotFoundException('This bill link is not valid');
    const view = toBillView(b);
    const { hospitalName } = await this.settings.get();
    return {
      hospitalName,
      patientName: b.admission.patient.fullName,
      ward: b.admission.ward,
      admittedAt: b.admission.admittedAt.toISOString(),
      dischargedAt: b.admission.dischargedAt?.toISOString() ?? null,
      packageName: b.admission.package?.name ?? null,
      items: view.items.map(({ category, description, quantity, unitPrice, amount }) => ({ category, description, quantity, unitPrice, amount })),
      total: view.total,
      finalizedAt: view.finalizedAt,
    };
  }

  // ───────── packages ─────────

  async packages(q: PackageQueryDto, includeInactive = false): Promise<CarePackageView[]> {
    const rows = await this.prisma.carePackage.findMany({
      where: { departmentId: q.departmentId, ...(includeInactive ? {} : { isActive: true }) },
      include: { department: { select: { id: true, name: true } } },
      orderBy: [{ departmentId: 'asc' }, { price: 'asc' }],
    });
    return rows.map(toPackageView);
  }

  async savePackage(id: number | null, dto: UpsertPackageDto, actor: RequestUser): Promise<CarePackageView> {
    const data = { name: dto.name, departmentId: dto.departmentId ?? null, price: dto.price, inclusions: dto.inclusions, exclusions: dto.exclusions, isActive: dto.isActive ?? true };
    const p = id
      ? await this.prisma.carePackage.update({ where: { id }, data, include: { department: { select: { id: true, name: true } } } })
      : await this.prisma.carePackage.create({ data, include: { department: { select: { id: true, name: true } } } });
    await this.audit.log({ actorId: actor.id, action: id ? 'package.updated' : 'package.created', entityType: 'CarePackage', entityId: p.id });
    return toPackageView(p);
  }

  async publicPackage(id: number): Promise<PublicPackageView> {
    const p = await this.prisma.carePackage.findFirst({ where: { id, isActive: true }, include: { department: { select: { id: true, name: true } } } });
    if (!p) throw new NotFoundException('Package not found');
    const { hospitalName, helpline } = await this.settings.get();
    const { isActive: _ignored, ...view } = toPackageView(p);
    return { ...view, hospitalName, helpline };
  }

  /** "Before admission": send the package contents and price to the family on WhatsApp. */
  async sendPackage(id: number, dto: SendPackageDto, actor: RequestUser): Promise<void> {
    const p = await this.prisma.carePackage.findFirst({ where: { id, isActive: true } });
    if (!p) throw new NotFoundException('Package not found');
    await this.messaging.send({
      template: MessageTemplateKey.PACKAGE_INFO,
      to: dto.phone,
      recipientName: dto.name,
      vars: { patientName: dto.name, packageName: p.name, price: money(p.price).toLocaleString('en-PK'), link: `${this.config.get('PUBLIC_WEB_URL')}/pk/${p.id}` },
      // Requested in person by the family, which is their consent for this message.
      optedIn: true,
      entity: { type: 'CarePackage', id: p.id },
    });
    await this.audit.log({ actorId: actor.id, action: 'package.sent', entityType: 'CarePackage', entityId: id, meta: { phone: dto.phone } });
  }

  // ───────── internals ─────────

  private async billView(admissionId: number): Promise<BillView> {
    return toBillView(await this.prisma.bill.findUniqueOrThrow({ where: { admissionId }, include: billInclude }));
  }

  private async ensureBill(admissionId: number) {
    await this.assertAdmission(admissionId);
    return this.prisma.bill.upsert({
      where: { admissionId },
      create: { admissionId, viewToken: randomBytes(18).toString('base64url') },
      update: {},
    });
  }

  private async assertAdmission(id: number): Promise<void> {
    if (!(await this.prisma.admission.count({ where: { id } }))) throw new NotFoundException('Admission not found');
  }

  private changed(admissionId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.BILLING_UPDATED, { admissionId });
  }
}
