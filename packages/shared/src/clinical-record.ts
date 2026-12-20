/**
 * Contracts for the features carried over from the Blazor HMS: the doctor's
 * patient list, medical-history entries (encounters), doctor notes, risk
 * assessments ("AI Predictions") and admin PDF reports.
 */
import type { Gender } from './enums';
import type { UserRef } from './contracts';

// ───────────────────────────── enums ─────────────────────────────

const e = <T extends string>(...keys: T[]) => Object.fromEntries(keys.map((k) => [k, k])) as { [K in T]: K };

export const ReportType = e('USER_STATISTICS', 'PATIENT_STATISTICS', 'APPOINTMENTS', 'LAB_ORDERS');
export type ReportType = (typeof ReportType)[keyof typeof ReportType];

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  USER_STATISTICS: 'User Statistics',
  PATIENT_STATISTICS: 'Patient Statistics',
  APPOINTMENTS: 'Appointments',
  LAB_ORDERS: 'Lab Results',
};

/** Options offered in the medical-history form (as in the Blazor app). */
export const ETHNICITY_OPTIONS = ['White', 'Indian', 'Pakistani', 'Bangladeshi', 'Other Asian', 'Black Caribbean', 'Black African', 'Chinese', 'Other'] as const;
export const SMOKING_OPTIONS = [
  { value: 'Non-smoker', label: 'Non-smoker' },
  { value: 'Ex-smoker', label: 'Ex-smoker' },
  { value: 'Light smoker', label: 'Light smoker (1-9/day)' },
  { value: 'Moderate smoker', label: 'Moderate smoker (10-19/day)' },
  { value: 'Heavy smoker', label: 'Heavy smoker (20+/day)' },
] as const;
export const DIABETES_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'Type1', label: 'Type 1' },
  { value: 'Type2', label: 'Type 2' },
] as const;
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

// ───────────────────────────── my patients ─────────────────────────────

/** A patient the doctor has seen or is treating (visit, admission, test or history entry). */
export interface MyPatientRow {
  id: number;
  fullName: string;
  cnic: string | null;
  phone: string;
  gender: Gender | null;
  dateOfBirth: string | null;
  age: number | null;
  lastSeenAt: string | null;
  historyEntries: number;
}

// ───────────────────────────── encounters (medical history) ─────────────────────────────

export interface EncounterInput {
  /** ISO date-time of the encounter; defaults to now. */
  encounterAt?: string;
  tokenId?: number | null;
  symptoms?: string | null;
  notes?: string | null;
  weightKg?: number | null;
  heightCm?: number | null;
  pulseBpm?: number | null;
  /** "120/80". */
  bloodPressure?: string | null;
  temperatureC?: number | null;
  respiratoryRate?: number | null;
  oxygenSatPct?: number | null;
  ethnicity?: string | null;
  smokingStatus?: string | null;
  totalCholesterol?: number | null;
  hdlCholesterol?: number | null;
  diabetesType?: string | null;
  familyCvdHistory?: boolean | null;
  onBpMedication?: boolean | null;
  onStatin?: boolean | null;
  waistCm?: number | null;
  physicalActivity?: boolean | null;
  eatsVegetablesDaily?: boolean | null;
  highBloodGlucoseHx?: boolean | null;
  familyDiabetesHistory?: boolean | null;
  confusion?: boolean | null;
  bloodUreaMmolPerL?: number | null;
}

export interface EncounterView extends Required<Omit<EncounterInput, 'encounterAt' | 'tokenId'>> {
  id: number;
  patientId: number;
  doctor: UserRef;
  tokenId: number | null;
  encounterAt: string;
  /** Computed from weight and height. */
  bmi: number | null;
  createdAt: string;
}

// ───────────────────────────── doctor notes ─────────────────────────────

export interface CreateDoctorNoteRequest {
  patientId: number;
  /** Visit the note belongs to (optional, "General Note" otherwise). */
  tokenId?: number | null;
  text: string;
}

export interface DoctorNoteView {
  id: number;
  patient: { id: number; fullName: string; cnic: string | null };
  doctor: UserRef;
  /** Linked visit, shown as "Visit #token, date". */
  visit: { tokenId: number; tokenNo: number; date: string } | null;
  text: string;
  createdAt: string;
}

export interface DoctorNoteQuery {
  patientId?: number;
  page?: number;
  pageSize?: number;
}

/** Visits of one patient with this doctor, for linking a note. */
export interface PatientVisitOption {
  tokenId: number;
  tokenNo: number;
  date: string;
  status: string;
}

// ───────────────────────────── risk assessment ─────────────────────────────

export interface RiskAssessmentView {
  patient: { id: number; fullName: string; age: number | null; gender: Gender | null };
  /** Latest history entry the scores were calculated from. */
  basedOn: EncounterView;
  cardiovascular: { riskPct: number; category: string };
  diabetes: { points: number; riskPct: number; category: string };
  pneumonia: { score: number; mortalityPct: number; category: string; recommendation: string };
  /** Values that were missing and replaced with the calculators' defaults. */
  assumptions: string[];
}

// ───────────────────────────── reports ─────────────────────────────

export interface GenerateReportRequest {
  type: ReportType;
  /** YYYY-MM-DD, inclusive. */
  startDate?: string;
  endDate?: string;
}

export interface ReportView {
  id: number;
  type: ReportType;
  /** Display name ("Patient Statistics", or the legacy label for imported reports). */
  label: string;
  startDate: string | null;
  endDate: string | null;
  createdBy: UserRef | null;
  createdAt: string;
  hasFile: boolean;
}

export const GENDER_LABELS: Record<Gender, string> = { FEMALE: 'Female', MALE: 'Male', OTHER: 'Other' };
