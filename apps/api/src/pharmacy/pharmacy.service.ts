import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrescriptionStatus, Role, StockReason } from '@prisma/client';
import { MessageTemplateKey, Rooms, SocketEvent, type MedicineView, type Paginated, type PrescriptionView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { paginate } from '../common/validation';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService, type Tx } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { CreatePrescriptionDto, DispenseDto, MedicineQueryDto, PrescriptionQueryDto, StockChangeDto, UpsertMedicineDto } from './pharmacy.dto';
import { prescriptionInclude, toMedicineView, toPrescriptionView } from './pharmacy.mapper';

/**
 * Pharmacy (pain point 9): prescriptions are checked against stock at the moment
 * of prescribing, the doctor sees alternatives, the patient is told upfront what
 * to buy outside, and the pharmacy in-charge is alerted when stock runs low.
 */
@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
  ) {}

  // ───────── medicines & stock ─────────

  async medicines(q: MedicineQueryDto): Promise<MedicineView[]> {
    const rows = await this.prisma.medicine.findMany({
      where: q.search
        ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { generic: { contains: q.search, mode: 'insensitive' } }] }
        : {},
      orderBy: [{ name: 'asc' }],
      take: 300,
    });
    const views = rows.map(toMedicineView);
    return q.lowStock ? views.filter((m) => m.lowStock && m.isActive) : views;
  }

  /** Same generic, in stock — offered when the prescribed brand is out. */
  async alternatives(id: number): Promise<MedicineView[]> {
    const m = await this.prisma.medicine.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Medicine not found');
    const rows = await this.prisma.medicine.findMany({
      where: { generic: { equals: m.generic, mode: 'insensitive' }, id: { not: id }, isActive: true, stock: { gt: 0 } },
      orderBy: { stock: 'desc' },
    });
    return rows.map(toMedicineView);
  }

  async createMedicine(dto: UpsertMedicineDto, user: RequestUser): Promise<MedicineView> {
    const m = await this.prisma.medicine.create({ data: { ...dto, unitPrice: dto.unitPrice ?? undefined } });
    await this.audit.log({ actorId: user.id, action: 'medicine.created', entityType: 'Medicine', entityId: m.id });
    return toMedicineView(m);
  }

  async updateMedicine(id: number, dto: Partial<UpsertMedicineDto>, user: RequestUser): Promise<MedicineView> {
    const m = await this.prisma.medicine.update({ where: { id }, data: { ...dto } });
    await this.audit.log({ actorId: user.id, action: 'medicine.updated', entityType: 'Medicine', entityId: id, meta: { ...dto } });
    await this.checkLowStock([id]);
    this.changed({ medicineId: id });
    return toMedicineView(m);
  }

  async changeStock(id: number, dto: StockChangeDto, user: RequestUser): Promise<MedicineView> {
    const m = await this.prisma.$transaction(async (tx) => {
      const where = dto.change < 0 ? { id, stock: { gte: -dto.change } } : { id };
      const { count } = await tx.medicine.updateMany({ where, data: { stock: { increment: dto.change } } });
      if (!count) throw new ConflictException('Not enough stock to remove that quantity');
      await tx.stockMovement.create({
        data: { medicineId: id, change: dto.change, reason: dto.change > 0 ? StockReason.RESTOCK : StockReason.ADJUST, byId: user.id },
      });
      const updated = await tx.medicine.findUniqueOrThrow({ where: { id } });
      // Back above the reorder level: arm the low-stock alert again.
      if (updated.stock > updated.reorderLevel && updated.lowStockNotifiedAt) {
        return tx.medicine.update({ where: { id }, data: { lowStockNotifiedAt: null } });
      }
      return updated;
    });
    await this.audit.log({ actorId: user.id, action: dto.change > 0 ? 'stock.restocked' : 'stock.adjusted', entityType: 'Medicine', entityId: id, meta: { change: dto.change, note: dto.note } });
    await this.checkLowStock([id]);
    this.changed({ medicineId: id });
    return toMedicineView(m);
  }

  // ───────── prescriptions ─────────

  async prescribe(dto: CreatePrescriptionDto, user: RequestUser): Promise<PrescriptionView> {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Patient not found');

    const ids = dto.items.map((i) => i.medicineId).filter((x): x is number => !!x);
    const meds = new Map((await this.prisma.medicine.findMany({ where: { id: { in: ids } } })).map((m) => [m.id, m]));
    const items = dto.items.map((i) => {
      const m = i.medicineId ? meds.get(i.medicineId) : undefined;
      if (i.medicineId && !m) throw new BadRequestException(`Medicine #${i.medicineId} does not exist`);
      return {
        medicineId: m?.id,
        medicineName: m ? `${m.name}${m.strength ? ` ${m.strength}` : ''}` : i.medicineName,
        dose: i.dose,
        quantity: i.quantity,
        inStockAtPrescribing: !!m && m.isActive && m.stock >= i.quantity,
      };
    });

    const p = await this.prisma.prescription.create({
      data: { patientId: dto.patientId, tokenId: dto.tokenId, admissionId: dto.admissionId, doctorId: user.id, notes: dto.notes, items: { create: items } },
      include: prescriptionInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'prescription.created', entityType: 'Prescription', entityId: p.id });

    // Tell the patient upfront what the pharmacy has and what to buy outside.
    const available = items.filter((i) => i.inStockAtPrescribing).map((i) => i.medicineName);
    const unavailable = items.filter((i) => !i.inStockAtPrescribing).map((i) => i.medicineName);
    await this.messaging.send({
      template: MessageTemplateKey.PRESCRIPTION,
      to: patient.phone,
      recipientName: patient.fullName,
      vars: {
        patientName: patient.fullName,
        doctorName: p.doctor.fullName,
        available: available.length ? available.join(', ') : 'none',
        unavailable: unavailable.length ? unavailable.join(', ') : 'none',
      },
      optedIn: patient.whatsappOptIn,
      entity: { type: 'Prescription', id: p.id },
    });
    if (available.length) {
      await this.notifications.notifyRoles([Role.PHARMACIST], {
        title: 'New prescription to dispense',
        body: `${patient.fullName} · ${available.join(', ')}`,
        link: '/pharmacy',
      });
    }
    this.changed({ prescriptionId: p.id });
    return toPrescriptionView(p);
  }

  async prescriptions(q: PrescriptionQueryDto): Promise<Paginated<PrescriptionView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.PrescriptionWhereInput = { status: q.status, patientId: q.patientId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({ where, include: prescriptionInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.prescription.count({ where }),
    ]);
    return { items: rows.map(toPrescriptionView), total, page, pageSize };
  }

  async dispense(id: number, dto: DispenseDto, user: RequestUser): Promise<PrescriptionView> {
    const touched: number[] = [];
    await this.prisma.$transaction(async (tx) => {
      const p = await tx.prescription.findUnique({ where: { id }, include: { items: true } });
      if (!p) throw new NotFoundException('Prescription not found');
      if (p.status === PrescriptionStatus.DISPENSED) throw new ConflictException('Already fully dispensed');

      for (const req of dto.items) {
        const item = p.items.find((i) => i.id === req.itemId);
        if (!item) throw new BadRequestException(`Item #${req.itemId} is not on this prescription`);
        if (!item.medicineId) throw new BadRequestException(`${item.medicineName} is not stocked by the hospital pharmacy`);
        if (req.quantity > item.quantity - item.dispensedQty) throw new BadRequestException(`Only ${item.quantity - item.dispensedQty} left to dispense for ${item.medicineName}`);
        await this.take(tx, item.medicineId, req.quantity, id, user.id, item.medicineName);
        await tx.prescriptionItem.update({ where: { id: item.id }, data: { dispensedQty: { increment: req.quantity } } });
        touched.push(item.medicineId);
      }

      const items = await tx.prescriptionItem.findMany({ where: { prescriptionId: id } });
      // Items the patient was told to buy outside are not owed by the pharmacy.
      const owed = items.filter((i) => i.medicineId && i.inStockAtPrescribing);
      const done = owed.every((i) => i.dispensedQty >= i.quantity);
      await tx.prescription.update({
        where: { id },
        data: { status: done ? PrescriptionStatus.DISPENSED : PrescriptionStatus.PARTIAL, dispensedAt: new Date(), dispensedById: user.id },
      });
    });
    await this.audit.log({ actorId: user.id, action: 'prescription.dispensed', entityType: 'Prescription', entityId: id, meta: { items: dto.items } });
    await this.checkLowStock(touched);
    this.changed({ prescriptionId: id });
    const p = await this.prisma.prescription.findUniqueOrThrow({ where: { id }, include: prescriptionInclude });
    return toPrescriptionView(p);
  }

  // ───────── internals ─────────

  private async take(tx: Tx, medicineId: number, quantity: number, prescriptionId: number, byId: number, name: string): Promise<void> {
    const { count } = await tx.medicine.updateMany({ where: { id: medicineId, stock: { gte: quantity } }, data: { stock: { decrement: quantity } } });
    if (!count) throw new ConflictException(`Not enough ${name} in stock`);
    await tx.stockMovement.create({ data: { medicineId, change: -quantity, reason: StockReason.DISPENSE, refId: prescriptionId, byId } });
  }

  /** One alert per medicine each time it drops to the reorder level (re-armed on restock). */
  private async checkLowStock(ids: number[]): Promise<void> {
    if (!ids.length) return;
    const low = await this.prisma.$queryRaw<Array<{ id: number; name: string; stock: number; reorder_level: number }>>`
      UPDATE medicines SET low_stock_notified_at = now()
      WHERE id = ANY(${[...new Set(ids)]}::int[]) AND is_active AND stock <= reorder_level AND low_stock_notified_at IS NULL
      RETURNING id, name, stock, reorder_level`;
    for (const m of low) {
      await this.notifications.notifyRoles([Role.PHARMACIST, Role.ADMIN], {
        title: m.stock === 0 ? `Out of stock: ${m.name}` : `Low stock: ${m.name}`,
        body: `${m.stock} left (reorder level ${m.reorder_level}). Doctors will see it as unavailable when prescribing.`,
        link: '/pharmacy/stock',
      });
    }
  }

  private changed(p: { medicineId?: number; prescriptionId?: number }): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.PHARMACY_UPDATED, p);
  }
}
