import type {
  BillItemCategory,
  ClaimStatus,
  EligibilityStatus,
  FaultCategory,
  FaultStatus,
  GateResult,
  HealthCardType,
  LabOrderStatus,
  PrescriptionStatus,
  ProcedureType,
  ServiceCategory,
} from './enums-ext';

export const LAB_STATUS_LABELS: Record<LabOrderStatus, string> = {
  ORDERED: 'Ordered',
  SAMPLE_COLLECTED: 'Sample collected',
  REPORT_READY: 'Report ready',
  REVIEWED: 'Reviewed',
  CANCELLED: 'Cancelled',
};

export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  CLINIC: 'Clinic',
  DIAGNOSTIC: 'Diagnostics',
  EMERGENCY: 'Emergency',
  BLOOD_BANK: 'Blood bank',
  DIALYSIS: 'Dialysis',
  PHARMACY: 'Pharmacy',
  OTHER: 'Other',
};

export const HEALTH_CARD_LABELS: Record<HealthCardType, string> = {
  NONE: 'No health card',
  SEHAT_PUNJAB: 'Sehat card (Punjab)',
  SEHAT_KPK: 'Sehat card (KPK)',
};

export const ELIGIBILITY_LABELS: Record<EligibilityStatus, string> = {
  UNKNOWN: 'Not checked',
  ELIGIBLE: 'Eligible',
  NOT_ELIGIBLE: 'Not eligible',
};

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  OPEN: 'Opened',
  DOCUMENTS_PENDING: 'Documents pending',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  PAID: 'Paid',
};

export const GATE_RESULT_LABELS: Record<GateResult, string> = {
  ALLOWED: 'Allowed',
  DENIED: 'Denied',
  PENDING_APPROVAL: 'Waiting for approval',
  EXCEPTION_APPROVED: 'Exception approved',
  EXCEPTION_REJECTED: 'Exception rejected',
};

export const PROCEDURE_TYPE_LABELS: Record<ProcedureType, string> = {
  NORMAL_DELIVERY: 'Normal delivery',
  C_SECTION: 'C-section',
  PROCEDURE: 'Procedure',
};

export const BILL_ITEM_LABELS: Record<BillItemCategory, string> = {
  PACKAGE: 'Package',
  CONSULTANT_FEE: 'Consultant fee',
  MEDICINE: 'Medicine',
  TEST: 'Test',
  ROOM: 'Room',
  OTHER: 'Other',
};

export const PRESCRIPTION_STATUS_LABELS: Record<PrescriptionStatus, string> = {
  ISSUED: 'Waiting at pharmacy',
  PARTIAL: 'Partly dispensed',
  DISPENSED: 'Dispensed',
};

export const FAULT_CATEGORY_LABELS: Record<FaultCategory, string> = {
  WATER: 'No water',
  ELECTRICAL: 'Lights / electrical',
  FAN_AC: 'Fan or AC not working',
  CLEANLINESS: 'Dirty, needs cleaning',
  PLUMBING: 'Leak or blocked drain',
  FURNITURE: 'Broken bed, chair or door',
  OTHER: 'Something else',
};

export const FAULT_STATUS_LABELS: Record<FaultStatus, string> = {
  OPEN: 'Reported',
  IN_PROGRESS: 'Being fixed',
  FIXED: 'Fixed',
};

/** What reception goes through with the family when a Sehat card claim is opened at admission. */
export const DEFAULT_CLAIM_CHECKLIST: readonly string[] = [
  'Original CNIC of the patient checked and copied',
  'Sehat card eligibility confirmation printed',
  'Family told the package covers stay, procedure and medicines, so no cash for covered items',
  'Attendant told to keep all discharge papers and return them to the Sehat desk',
  'Attendant mobile number confirmed for deadline reminders',
];

/** Deadlines created with every new claim (days after admission). */
export const DEFAULT_CLAIM_DEADLINES: ReadonlyArray<{ title: string; daysAfterAdmission: number }> = [
  { title: 'Submit CNIC copy and Sehat card printout at the Sehat desk', daysAfterAdmission: 1 },
  { title: 'Submit discharge papers at the Sehat desk', daysAfterAdmission: 5 },
];
