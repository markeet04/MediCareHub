import { Prisma, type Medicine } from '@prisma/client';
import type { MedicineView, PrescriptionView } from '@hp/shared';

export const toMedicineView = (m: Medicine): MedicineView => ({
  id: m.id,
  name: m.name,
  generic: m.generic,
  form: m.form,
  strength: m.strength,
  stock: m.stock,
  reorderLevel: m.reorderLevel,
  unitPrice: m.unitPrice?.toNumber() ?? null,
  isActive: m.isActive,
  lowStock: m.stock <= m.reorderLevel,
});

export const prescriptionInclude = {
  patient: { select: { id: true, fullName: true, phone: true } },
  doctor: { select: { id: true, fullName: true } },
  items: { include: { medicine: { select: { stock: true } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.PrescriptionInclude;

export type PrescriptionRow = Prisma.PrescriptionGetPayload<{ include: typeof prescriptionInclude }>;

export const toPrescriptionView = (p: PrescriptionRow): PrescriptionView => ({
  id: p.id,
  patient: p.patient,
  doctor: p.doctor,
  status: p.status,
  notes: p.notes,
  items: p.items.map((i) => ({
    id: i.id,
    medicineId: i.medicineId,
    medicineName: i.medicineName,
    dose: i.dose,
    quantity: i.quantity,
    inStockAtPrescribing: i.inStockAtPrescribing,
    dispensedQty: i.dispensedQty,
    currentStock: i.medicine?.stock ?? null,
  })),
  createdAt: p.createdAt.toISOString(),
  dispensedAt: p.dispensedAt?.toISOString() ?? null,
});
