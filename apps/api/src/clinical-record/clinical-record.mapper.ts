import { Prisma } from '@prisma/client';
import type { DoctorNoteView, EncounterInput, EncounterView } from '@hp/shared';
import { dateOnly } from '../common/time';

const user = { select: { id: true, fullName: true } } as const;

export const encounterInclude = { doctor: user } satisfies Prisma.EncounterInclude;
export type EncounterRow = Prisma.EncounterGetPayload<{ include: typeof encounterInclude }>;

const num = (d: Prisma.Decimal | null) => (d === null ? null : d.toNumber());

export function toEncounterView(e: EncounterRow): EncounterView {
  return {
    id: e.id,
    patientId: e.patientId,
    doctor: e.doctor,
    tokenId: e.tokenId,
    encounterAt: e.encounterAt.toISOString(),
    symptoms: e.symptoms,
    notes: e.notes,
    weightKg: num(e.weightKg),
    heightCm: num(e.heightCm),
    bmi: num(e.bmi),
    pulseBpm: e.pulseBpm,
    bloodPressure: e.bloodPressure,
    temperatureC: num(e.temperatureC),
    respiratoryRate: e.respiratoryRate,
    oxygenSatPct: num(e.oxygenSatPct),
    ethnicity: e.ethnicity,
    smokingStatus: e.smokingStatus,
    totalCholesterol: num(e.totalCholesterol),
    hdlCholesterol: num(e.hdlCholesterol),
    diabetesType: e.diabetesType,
    familyCvdHistory: e.familyCvdHistory,
    onBpMedication: e.onBpMedication,
    onStatin: e.onStatin,
    waistCm: num(e.waistCm),
    physicalActivity: e.physicalActivity,
    eatsVegetablesDaily: e.eatsVegetablesDaily,
    highBloodGlucoseHx: e.highBloodGlucoseHx,
    familyDiabetesHistory: e.familyDiabetesHistory,
    confusion: e.confusion,
    bloodUreaMmolPerL: num(e.bloodUreaMmolPerL),
    createdAt: e.createdAt.toISOString(),
  };
}

/** BMI = kg / m², one decimal; recomputed on every save (the form shows it read-only). */
export function bmiOf(weightKg?: number | null, heightCm?: number | null): number | null {
  if (!weightKg || !heightCm) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/** DTO → Prisma data (shared by create and update). */
export function encounterData(dto: EncounterInput) {
  const { encounterAt, tokenId, ...fields } = dto;
  return {
    ...fields,
    ...(encounterAt ? { encounterAt: new Date(encounterAt) } : {}),
    ...(tokenId !== undefined ? { tokenId } : {}),
    bmi: bmiOf(dto.weightKg, dto.heightCm),
  };
}

export const noteInclude = {
  patient: { select: { id: true, fullName: true, cnic: true } },
  doctor: user,
  token: { select: { id: true, tokenNo: true, session: { select: { date: true } } } },
} satisfies Prisma.DoctorNoteInclude;
export type NoteRow = Prisma.DoctorNoteGetPayload<{ include: typeof noteInclude }>;

export function toNoteView(n: NoteRow): DoctorNoteView {
  return {
    id: n.id,
    patient: n.patient,
    doctor: n.doctor,
    visit: n.token ? { tokenId: n.token.id, tokenNo: n.token.tokenNo, date: dateOnly.fromDb(n.token.session.date) } : null,
    text: n.text,
    createdAt: n.createdAt.toISOString(),
  };
}
