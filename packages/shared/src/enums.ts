/**
 * Domain enums. Values must match the Prisma enums one-to-one; the API has a
 * compile-time check (apps/api/src/common/enum-parity.ts) that fails the build on drift.
 */

const values = <T extends Record<string, string>>(e: T) => Object.values(e) as T[keyof T][];

export const Role = {
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  RECEPTIONIST: 'RECEPTIONIST',
  NURSE: 'NURSE',
  DOCTOR: 'DOCTOR',
  LAB_TECH: 'LAB_TECH',
  PHARMACIST: 'PHARMACIST',
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = values(Role);

export const SessionStatus = {
  /** Session exists for the day; doctor has not checked in. */
  SCHEDULED: 'SCHEDULED',
  /** Doctor tapped "Arrived". */
  ACTIVE: 'ACTIVE',
  /** Doctor tapped "Leaving" / session ended. */
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
} as const;
export type SessionStatus = (typeof SessionStatus)[keyof typeof SessionStatus];

export const TokenStatus = {
  /** Booked ahead, patient not yet at the hospital. */
  BOOKED: 'BOOKED',
  /** Checked in at reception, in the waiting area (or car/canteen). */
  WAITING: 'WAITING',
  /** Called to the room. */
  CALLED: 'CALLED',
  IN_CONSULT: 'IN_CONSULT',
  DONE: 'DONE',
  NO_SHOW: 'NO_SHOW',
  CANCELLED: 'CANCELLED',
} as const;
export type TokenStatus = (typeof TokenStatus)[keyof typeof TokenStatus];

/** Statuses that still occupy a place in the queue. */
export const ACTIVE_TOKEN_STATUSES: readonly TokenStatus[] = [
  TokenStatus.BOOKED,
  TokenStatus.WAITING,
  TokenStatus.CALLED,
  TokenStatus.IN_CONSULT,
];

export const BookingChannel = {
  RECEPTION: 'RECEPTION',
  PHONE: 'PHONE',
  WHATSAPP: 'WHATSAPP',
  WALK_IN: 'WALK_IN',
} as const;
export type BookingChannel = (typeof BookingChannel)[keyof typeof BookingChannel];

export const AdmissionStatus = {
  ADMITTED: 'ADMITTED',
  DISCHARGED: 'DISCHARGED',
} as const;
export type AdmissionStatus = (typeof AdmissionStatus)[keyof typeof AdmissionStatus];

export const AttendantUpdateType = {
  IN_THEATRE: 'IN_THEATRE',
  OUT_OF_THEATRE: 'OUT_OF_THEATRE',
  DELIVERED: 'DELIVERED',
  MEDICINE_NEEDED: 'MEDICINE_NEEDED',
  READY_FOR_DISCHARGE: 'READY_FOR_DISCHARGE',
  CALL_ATTENDANT: 'CALL_ATTENDANT',
  CUSTOM: 'CUSTOM',
} as const;
export type AttendantUpdateType = (typeof AttendantUpdateType)[keyof typeof AttendantUpdateType];

export const ComplaintStatus = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
} as const;
export type ComplaintStatus = (typeof ComplaintStatus)[keyof typeof ComplaintStatus];

export const ComplaintEventType = {
  CREATED: 'CREATED',
  ASSIGNED: 'ASSIGNED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  NOTE: 'NOTE',
  ESCALATED: 'ESCALATED',
  RESOLVED: 'RESOLVED',
} as const;
export type ComplaintEventType = (typeof ComplaintEventType)[keyof typeof ComplaintEventType];

export const QrLocationType = {
  WAITING_AREA: 'WAITING_AREA',
  WARD: 'WARD',
  WASHROOM: 'WASHROOM',
  OTHER: 'OTHER',
} as const;
export type QrLocationType = (typeof QrLocationType)[keyof typeof QrLocationType];

export const MessageStatus = {
  QUEUED: 'QUEUED',
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  FAILED: 'FAILED',
  /** Not sent because the recipient has not opted in. */
  SKIPPED: 'SKIPPED',
} as const;
export type MessageStatus = (typeof MessageStatus)[keyof typeof MessageStatus];

export const MessageProvider = {
  /** Messages are stored and shown in the in-app demo phone. Nothing leaves the server. */
  SIMULATOR: 'SIMULATOR',
  /** Meta WhatsApp Cloud API. */
  WHATSAPP: 'WHATSAPP',
} as const;
export type MessageProvider = (typeof MessageProvider)[keyof typeof MessageProvider];

export const PatientSource = {
  /** Registered in this platform (keyed on phone / CNIC). */
  LOCAL: 'LOCAL',
  /** Synced from the hospital HMIS. */
  HMIS: 'HMIS',
  /** Imported from the legacy Blazor HMS. */
  LEGACY: 'LEGACY',
} as const;
export type PatientSource = (typeof PatientSource)[keyof typeof PatientSource];

export const Gender = {
  FEMALE: 'FEMALE',
  MALE: 'MALE',
  OTHER: 'OTHER',
} as const;
export type Gender = (typeof Gender)[keyof typeof Gender];
