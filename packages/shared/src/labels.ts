import type {
  AdmissionStatus,
  AttendantUpdateType,
  BookingChannel,
  ComplaintStatus,
  MessageStatus,
  QrLocationType,
  Role,
  SessionStatus,
  TokenStatus,
} from './enums';

/** Display labels, shared so the web app and server-rendered texts agree. */

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrator',
  MANAGER: 'Management',
  RECEPTIONIST: 'Reception',
  NURSE: 'Nurse',
  DOCTOR: 'Doctor',
  LAB_TECH: 'Lab technician',
  PHARMACIST: 'Pharmacist',
};

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  SCHEDULED: 'Not arrived',
  ACTIVE: 'In clinic',
  CLOSED: 'Left',
  CANCELLED: 'Cancelled',
};

export const TOKEN_STATUS_LABELS: Record<TokenStatus, string> = {
  BOOKED: 'Booked',
  WAITING: 'Waiting',
  CALLED: 'Called',
  IN_CONSULT: 'With doctor',
  DONE: 'Done',
  NO_SHOW: 'No show',
  CANCELLED: 'Cancelled',
};

export const BOOKING_CHANNEL_LABELS: Record<BookingChannel, string> = {
  RECEPTION: 'Reception',
  PHONE: 'Phone call',
  WHATSAPP: 'WhatsApp',
  WALK_IN: 'Walk-in',
};

export const ADMISSION_STATUS_LABELS: Record<AdmissionStatus, string> = {
  ADMITTED: 'Admitted',
  DISCHARGED: 'Discharged',
};

export const ATTENDANT_UPDATE_LABELS: Record<AttendantUpdateType, string> = {
  IN_THEATRE: 'In theatre',
  OUT_OF_THEATRE: 'Out of theatre',
  DELIVERED: 'Delivered',
  MEDICINE_NEEDED: 'Medicine needed',
  READY_FOR_DISCHARGE: 'Ready for discharge',
  CALL_ATTENDANT: 'Call attendant',
  CUSTOM: 'Custom message',
};

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
};

export const QR_LOCATION_TYPE_LABELS: Record<QrLocationType, string> = {
  WAITING_AREA: 'Waiting area',
  WARD: 'Ward',
  WASHROOM: 'Washroom',
  OTHER: 'Other',
};

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  QUEUED: 'Queued',
  SENT: 'Sent',
  DELIVERED: 'Delivered',
  READ: 'Read',
  FAILED: 'Failed',
  SKIPPED: 'Skipped (no opt-in)',
};

export const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** The hospital's time zone; all dates/times in the UI and scheduling use it. */
export const HOSPITAL_TIME_ZONE = 'Asia/Karachi';
