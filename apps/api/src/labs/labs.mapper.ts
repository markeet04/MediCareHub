import { Prisma } from '@prisma/client';
import type { LabOrderView, ReferralView } from '@hp/shared';

const user = { select: { id: true, fullName: true } } as const;
const patient = { select: { id: true, fullName: true, phone: true } } as const;

export const labInclude = {
  patient,
  orderedBy: user,
  assignedDoctor: user,
  claimedBy: user,
} satisfies Prisma.LabOrderInclude;

export type LabRow = Prisma.LabOrderGetPayload<{ include: typeof labInclude }>;

export function toLabView(o: LabRow, reassignedFrom: { id: number; fullName: string } | null = null): LabOrderView {
  return {
    id: o.id,
    patient: o.patient,
    testName: o.testName,
    notes: o.notes,
    status: o.status,
    orderedBy: o.orderedBy,
    assignedDoctor: o.assignedDoctor,
    reassignedFrom,
    claimedBy: o.claimedBy,
    tokenId: o.tokenId,
    admissionId: o.admissionId,
    resultText: o.resultText,
    hasReportFile: !!o.reportFileKey,
    reportFileName: o.reportFileName,
    patientLink: o.reportToken ? `/r/${o.reportToken}` : null,
    sampleCollectedAt: o.sampleCollectedAt?.toISOString() ?? null,
    reportReadyAt: o.reportReadyAt?.toISOString() ?? null,
    reviewedAt: o.reviewedAt?.toISOString() ?? null,
    reassignedAt: o.reassignedAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
  };
}

export const referralInclude = {
  patient,
  fromDoctor: user,
  toDepartment: { select: { id: true, name: true } },
} satisfies Prisma.ReferralInclude;

export type ReferralRow = Prisma.ReferralGetPayload<{ include: typeof referralInclude }>;

export const toReferralView = (r: ReferralRow): ReferralView => ({
  id: r.id,
  patient: r.patient,
  fromDoctor: r.fromDoctor,
  toDepartment: r.toDepartment,
  externalFacility: r.externalFacility,
  reason: r.reason,
  createdAt: r.createdAt.toISOString(),
});
