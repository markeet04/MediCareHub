/**
 * HTTP request/response contracts. API DTO classes `implement` the request
 * interfaces and services return the response interfaces, so a change here
 * breaks the build on both sides instead of silently drifting.
 *
 * All timestamps are ISO-8601 strings (UTC). Dates without time are `YYYY-MM-DD`
 * in the hospital time zone. Times of day are `HH:mm` in the hospital time zone.
 */
import type {
  AdmissionStatus,
  AttendantUpdateType,
  BookingChannel,
  ComplaintEventType,
  ComplaintStatus,
  Gender,
  MessageProvider,
  MessageStatus,
  PatientSource,
  QrLocationType,
  Role,
  SessionStatus,
  TokenStatus,
} from './enums';
import type { EligibilityStatus, HealthCardType, LabOrderStatus } from './enums-ext';
import type { MessageTemplateKey } from './templates';

// ───────────────────────────── common ─────────────────────────────

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
  details?: unknown;
}

export interface Ref {
  id: number;
  name: string;
}

export interface UserRef {
  id: number;
  fullName: string;
}

// ───────────────────────────── auth ─────────────────────────────

export interface LoginRequest {
  username: string;
  password: string;
  /** Role card the user signed in from; an account of another role is refused. */
  role?: Role;
}

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: Role;
  departmentId: number | null;
  mustChangePassword: boolean;
}

export interface LoginResponse {
  accessToken: string;
  /** Seconds until the access token expires. Refresh happens via the httpOnly cookie. */
  expiresIn: number;
  user: AuthUser;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// ───────────────────────────── users ─────────────────────────────

export interface DoctorProfileInput {
  specialty: string;
  qualifications?: string;
  consultationFee?: number;
}

export interface CreateUserRequest {
  username: string;
  fullName: string;
  phone?: string;
  role: Role;
  departmentId?: number;
  /** Required when role is DOCTOR. */
  doctorProfile?: DoctorProfileInput;
}

export interface UpdateUserRequest {
  fullName?: string;
  phone?: string | null;
  role?: Role;
  departmentId?: number | null;
  isActive?: boolean;
  doctorProfile?: Partial<DoctorProfileInput>;
}

export interface UserView {
  id: number;
  username: string;
  fullName: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  department: Ref | null;
  doctorProfile: {
    specialty: string;
    qualifications: string | null;
    consultationFee: number | null;
    avgConsultMinutes: number | null;
  } | null;
  createdAt: string;
}

export interface CreateUserResponse {
  user: UserView;
  /** Shown once to the admin; the user must change it at first login. */
  temporaryPassword: string;
}

export interface ResetPasswordResponse {
  temporaryPassword: string;
}

export interface UserQuery {
  role?: Role;
  departmentId?: number;
  search?: string;
  includeInactive?: boolean;
}

// ───────────────────────────── departments ─────────────────────────────

export interface CreateDepartmentRequest {
  name: string;
  code: string;
  block?: string;
  floor?: string;
  room?: string;
  directions?: string;
  headUserId?: number | null;
  /** Doctor who takes over patients with pending results when a consultant leaves. */
  onDutyDoctorId?: number | null;
  /** Visiting hours `HH:mm`; both null = no time restriction. */
  visitingStart?: string | null;
  visitingEnd?: string | null;
  maxVisitorsPerPatient?: number;
}

export type UpdateDepartmentRequest = Partial<CreateDepartmentRequest> & { isActive?: boolean };

export interface DepartmentView {
  id: number;
  name: string;
  code: string;
  block: string | null;
  floor: string | null;
  room: string | null;
  directions: string | null;
  /** Human-readable "Block B, Basement, Room 4 — next to the pharmacy". */
  locationText: string;
  head: UserRef | null;
  onDutyDoctor: UserRef | null;
  visitingStart: string | null;
  visitingEnd: string | null;
  maxVisitorsPerPatient: number;
  isActive: boolean;
}

export interface DepartmentAdminView extends DepartmentView {
  /** Secret used by the waiting-room TV screen. */
  displayKey: string;
}

// ───────────────────────────── doctors & schedules ─────────────────────────────

export interface DoctorView {
  id: number;
  fullName: string;
  specialty: string;
  qualifications: string | null;
  consultationFee: number | null;
  avgConsultMinutes: number;
  department: Ref | null;
}

export interface CreateScheduleRequest {
  doctorId: number;
  departmentId: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  startTime: string;
  endTime: string;
  room?: string;
}

export type UpdateScheduleRequest = Partial<Omit<CreateScheduleRequest, 'doctorId'>> & { isActive?: boolean };

export interface ScheduleView {
  id: number;
  doctor: UserRef;
  department: Ref;
  weekday: number;
  startTime: string;
  endTime: string;
  room: string | null;
  isActive: boolean;
}

export interface ScheduleQuery {
  doctorId?: number;
  departmentId?: number;
}

// ───────────────────────────── sessions & queue ─────────────────────────────

export interface SessionQuery {
  date?: string;
  departmentId?: number;
  doctorId?: number;
}

export interface SessionCounts {
  booked: number;
  waiting: number;
  inProgress: number;
  done: number;
  noShow: number;
  cancelled: number;
  total: number;
}

export interface SessionView {
  id: number;
  date: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: SessionStatus;
  arrivedAt: string | null;
  leftAt: string | null;
  /** Minutes the doctor was (or still is) late. 0 if on time / not yet due. */
  delayMinutes: number;
  isLate: boolean;
  lateNotifiedAt: string | null;
  doctor: { id: number; fullName: string; specialty: string };
  department: { id: number; name: string; locationText: string };
  room: string | null;
  /** Where patients should go for this clinic (department location with the clinic's room). */
  locationText: string;
  counts: SessionCounts;
  avgConsultMinutes: number;
  nowServing: number | null;
}

export interface TokenView {
  id: number;
  sessionId: number;
  tokenNo: number;
  status: TokenStatus;
  channel: BookingChannel;
  reason: string | null;
  patient: { id: number; fullName: string; phone: string; whatsappOptIn: boolean };
  /** Patients ahead in the queue; null once the token is no longer active. */
  ahead: number | null;
  etaMinutes: number | null;
  checkedInAt: string | null;
  calledAt: string | null;
  consultStartedAt: string | null;
  consultEndedAt: string | null;
  feeAmount: number | null;
  feeCollectedAt: string | null;
  /** Free reschedule granted after a long doctor delay. */
  feeWaived: boolean;
  /** Lab orders from this visit still waiting for a result or review. */
  pendingResults: number;
  createdAt: string;
}

export interface SessionDetail extends SessionView {
  tokens: TokenView[];
}

export interface IssueTokenRequest {
  sessionId: number;
  patientId: number;
  channel: BookingChannel;
  reason?: string;
}

export interface CloseSessionRequest {
  /** Close even though patients are still in the queue. */
  force?: boolean;
}

export interface CloseSessionConflict {
  message: string;
  remaining: Array<Pick<TokenView, 'id' | 'tokenNo' | 'status'> & { patientName: string }>;
  /** Patients this doctor still owes test results to ("waiting for results"). */
  pendingResults: Array<{ id: number; testName: string; patientName: string; status: LabOrderStatus }>;
  /** Who those patients will be handed to if the doctor leaves anyway. */
  reassignTo: UserRef | null;
}

export interface CollectFeeRequest {
  /** Defaults to the doctor's consultation fee. */
  amount?: number;
}

export interface RescheduleTokenRequest {
  sessionId: number;
}

export interface UpcomingSessionsQuery {
  doctorId: number;
  /** Days ahead to look (default 14). */
  days?: number;
}

// ───────────────────────────── patients ─────────────────────────────

export interface CreatePatientRequest {
  fullName: string;
  phone: string;
  cnic?: string;
  gender?: Gender;
  dateOfBirth?: string;
  address?: string | null;
  bloodGroup?: string | null;
  whatsappOptIn: boolean;
  healthCard?: HealthCardType;
  healthCardNumber?: string;
}

export type UpdatePatientRequest = Partial<CreatePatientRequest>;

export interface PatientView {
  id: number;
  fullName: string;
  phone: string;
  cnic: string | null;
  gender: Gender | null;
  dateOfBirth: string | null;
  address: string | null;
  bloodGroup: string | null;
  whatsappOptIn: boolean;
  source: PatientSource;
  externalRef: string | null;
  healthCard: HealthCardType;
  healthCardNumber: string | null;
  eligibility: EligibilityStatus;
  eligibilityNote: string | null;
  eligibilityCheckedAt: string | null;
  createdAt: string;
}

export interface PatientQuery extends PageQuery {
  search?: string;
}

// ───────────────────────────── admissions & attendants ─────────────────────────────

export interface AttendantInput {
  name: string;
  phone: string;
  relation?: string;
  whatsappOptIn: boolean;
}

export interface CreateAdmissionRequest {
  patientId: number;
  departmentId: number;
  ward: string;
  bed?: string;
  attendant: AttendantInput;
}

export interface UpdateAdmissionRequest {
  ward?: string;
  bed?: string | null;
  attendant?: Partial<AttendantInput>;
  /** Selecting a package adds it to the bill. Send null to clear. */
  packageId?: number | null;
}

export interface SendAttendantUpdateRequest {
  type: AttendantUpdateType;
  /** Free text for CUSTOM, medicine name for MEDICINE_NEEDED, time for READY_FOR_DISCHARGE, extra detail otherwise. */
  detail?: string;
  /** Meeting place for CALL_ATTENDANT, e.g. "Gynae basement entrance". */
  place?: string;
}

export interface AttendantUpdateView {
  id: number;
  type: AttendantUpdateType;
  text: string;
  sentBy: UserRef;
  messageStatus: MessageStatus | null;
  createdAt: string;
}

export interface AdmissionView {
  id: number;
  patient: { id: number; fullName: string; phone: string };
  department: Ref;
  ward: string;
  bed: string | null;
  status: AdmissionStatus;
  admittedAt: string;
  dischargedAt: string | null;
  attendant: { name: string; phone: string; relation: string | null; whatsappOptIn: boolean };
  lastUpdate: AttendantUpdateView | null;
  package: { id: number; name: string; price: number } | null;
  /** Visitors currently inside (from gate scans). */
  visitorsInside: number;
}

export interface AdmissionDetail extends AdmissionView {
  updates: AttendantUpdateView[];
}

export interface AdmissionQuery {
  status?: AdmissionStatus;
  departmentId?: number;
  search?: string;
}

// ───────────────────────────── complaints ─────────────────────────────

export interface PublicQrLocationView {
  code: string;
  label: string;
  /** Washroom/ward codes open the fault form first; waiting areas open complaints. */
  type: QrLocationType;
  department: string | null;
  hospitalName: string;
}

export interface SubmitComplaintRequest {
  qrCode?: string;
  description: string;
  phone?: string;
  staffNamed?: string;
}

export interface SubmitComplaintResponse {
  ticketNo: string;
  slaHours: number;
}

export interface StaffCreateComplaintRequest extends SubmitComplaintRequest {
  departmentId?: number;
}

export interface ComplaintView {
  id: number;
  ticketNo: string;
  description: string;
  phone: string | null;
  staffNamed: string | null;
  status: ComplaintStatus;
  department: Ref | null;
  location: { id: number; label: string } | null;
  assignee: UserRef | null;
  dueAt: string;
  isOverdue: boolean;
  escalatedAt: string | null;
  resolution: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ComplaintEventView {
  id: number;
  type: ComplaintEventType;
  note: string | null;
  actor: UserRef | null;
  createdAt: string;
}

export interface ComplaintDetail extends ComplaintView {
  events: ComplaintEventView[];
}

export interface ComplaintQuery extends PageQuery {
  status?: ComplaintStatus;
  /** Only complaints that are not resolved yet. */
  open?: boolean;
  departmentId?: number;
  assignedToMe?: boolean;
  overdue?: boolean;
  search?: string;
}

export interface AssignComplaintRequest {
  departmentId?: number;
  assigneeId?: number;
}

export interface ComplaintNoteRequest {
  note: string;
}

export interface ResolveComplaintRequest {
  resolution: string;
}

// ───────────────────────────── QR locations ─────────────────────────────

export interface CreateQrLocationRequest {
  label: string;
  type: QrLocationType;
  departmentId?: number | null;
}

export type UpdateQrLocationRequest = Partial<CreateQrLocationRequest> & { isActive?: boolean };

export interface QrLocationView {
  id: number;
  code: string;
  label: string;
  type: QrLocationType;
  department: Ref | null;
  isActive: boolean;
  complaintCount: number;
}

// ───────────────────────────── messaging ─────────────────────────────

export interface MessageView {
  id: number;
  provider: MessageProvider;
  toPhone: string;
  recipientName: string | null;
  template: MessageTemplateKey;
  body: string;
  status: MessageStatus;
  error: string | null;
  attempts: number;
  entityType: string | null;
  entityId: number | null;
  createdAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
}

export interface MessageQuery extends PageQuery {
  phone?: string;
  status?: MessageStatus;
  template?: MessageTemplateKey;
}

export interface ConversationSummary {
  phone: string;
  recipientName: string | null;
  lastMessage: string;
  lastAt: string;
  count: number;
}

// ───────────────────────────── notifications (in-app, staff) ─────────────────────────────

export interface NotificationView {
  id: number;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationList {
  items: NotificationView[];
  unread: number;
}

// ───────────────────────────── settings ─────────────────────────────

export interface SettingsView {
  hospitalName: string;
  helpline: string;
  lateThresholdMinutes: number;
  longDelayMinutes: number;
  offerFreeReschedule: boolean;
  collectFeeAfterArrival: boolean;
  nearTurnThreshold: number;
  defaultConsultMinutes: number;
  complaintSlaHours: number;
  /** Hours to fix a reported fault before it is escalated. */
  faultSlaHours: number;
  /** Ask patients for a 1–5 rating after their consultation. */
  feedbackEnabled: boolean;
  feedbackDelayMinutes: number;
  /** Where 4–5 star patients are invited to post a Google review. */
  googleReviewUrl: string;
  /** Read-only: configured by the server environment. */
  messagingProvider: MessageProvider;
}

export type UpdateSettingsRequest = Partial<Omit<SettingsView, 'messagingProvider'>>;

// ───────────────────────────── audit ─────────────────────────────

export interface AuditLogView {
  id: number;
  actor: UserRef | null;
  action: string;
  entityType: string | null;
  entityId: number | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditQuery extends PageQuery {
  entityType?: string;
  actorId?: number;
}

// ───────────────────────────── dashboard ─────────────────────────────

export interface DateRangeQuery {
  from?: string;
  to?: string;
}

export interface DashboardOverview {
  range: { from: string; to: string };
  today: {
    sessions: number;
    activeSessions: number;
    lateSessions: number;
    waiting: number;
    seen: number;
    avgWaitMinutes: number | null;
  };
  complaints: { open: number; overdue: number; receivedInRange: number; resolvedInRange: number };
  messages: { sentInRange: number; failedInRange: number };
  admissions: { current: number; updatesInRange: number };
  faults: { open: number; overdue: number; fixedInRange: number; avgHoursToFix: number | null };
  feedback: { responses: number; avgRating: number | null; flaggedOpen: number };
  labs: { pendingResults: number; reportsReadyUnreviewed: number };
  pharmacy: { lowStock: number; outOfStock: number };
  gate: { pendingExceptions: number; exceptionsInRange: number };
  claims: { open: number; deadlinesNext48h: number };
}

export interface PunctualityRow {
  doctor: { id: number; fullName: string; specialty: string };
  sessions: number;
  lateSessions: number;
  avgDelayMinutes: number;
  maxDelayMinutes: number;
  patientsAffected: number;
}

export interface WaitTimesReport {
  byDoctor: Array<{
    doctor: { id: number; fullName: string };
    consults: number;
    avgWaitMinutes: number | null;
    avgConsultMinutes: number | null;
  }>;
  byDay: Array<{ date: string; patients: number; avgWaitMinutes: number | null }>;
}

export interface ComplaintsReport {
  byDepartment: Array<{ department: Ref | null; total: number; open: number; overdue: number }>;
  byStaffNamed: Array<{ name: string; count: number }>;
  byWeek: Array<{ weekStart: string; count: number }>;
  byStatus: Array<{ status: ComplaintStatus; count: number }>;
  avgResolutionHours: number | null;
}

// ───────────────────────────── TV board (public, device-key protected) ─────────────────────────────

export interface TvBoard {
  hospitalName: string;
  department: { id: number; name: string; locationText: string };
  sessions: Array<{
    id: number;
    doctorName: string;
    room: string | null;
    status: SessionStatus;
    isLate: boolean;
    delayMinutes: number;
    nowServing: number | null;
    upNext: number[];
    waiting: number;
    avgConsultMinutes: number;
  }>;
  generatedAt: string;
}
