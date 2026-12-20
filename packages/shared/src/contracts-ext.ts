/**
 * Contracts for the extended modules: labs & referrals, self-service info,
 * WhatsApp chat, feedback, visitors & gate, health-card claims, packages &
 * billing, pharmacy, maintenance. Same conventions as contracts.ts.
 */
import type { PageQuery, Ref, UserRef } from './contracts';
import type {
  BillItemCategory,
  BillStatus,
  ClaimStatus,
  FaultCategory,
  FaultStatus,
  GateDirection,
  GateResult,
  HealthCardType,
  LabOrderStatus,
  PrescriptionStatus,
  ProcedureType,
  ServiceCategory,
  VisitorPassStatus,
} from './enums-ext';
import type { MessageStatus } from './enums';
import type { MessageTemplateKey } from './templates';

type PatientRef = { id: number; fullName: string; phone: string };

// ───────────────────────────── labs & referrals ─────────────────────────────

export interface CreateLabOrderRequest {
  patientId: number;
  tokenId?: number;
  admissionId?: number;
  testName: string;
  notes?: string;
}

export interface LabOrderView {
  id: number;
  patient: PatientRef;
  testName: string;
  notes: string | null;
  status: LabOrderStatus;
  orderedBy: UserRef;
  assignedDoctor: UserRef;
  reassignedFrom: UserRef | null;
  /** Lab technician who took the order. */
  claimedBy: UserRef | null;
  tokenId: number | null;
  admissionId: number | null;
  resultText: string | null;
  hasReportFile: boolean;
  reportFileName: string | null;
  /** Public link that was sent to the patient (relative URL), once the report is ready. */
  patientLink: string | null;
  sampleCollectedAt: string | null;
  reportReadyAt: string | null;
  reviewedAt: string | null;
  reassignedAt: string | null;
  createdAt: string;
}

export interface LabOrderQuery extends PageQuery {
  status?: LabOrderStatus;
  /** Only orders assigned to me (doctor's "waiting for results"). */
  mine?: boolean;
  /** Only orders still waiting for a result or review. */
  open?: boolean;
  patientId?: number;
  /** Lab worklist: orders this technician has taken. */
  claimedByMe?: boolean;
  /** Lab worklist: orders nobody has taken yet. */
  unclaimed?: boolean;
}

export interface PublicLabReportView {
  hospitalName: string;
  patientName: string;
  testName: string;
  resultText: string | null;
  doctorName: string;
  reportReadyAt: string;
  /** Relative URL to download the report file, if one was uploaded. */
  fileUrl: string | null;
  fileName: string | null;
}

export interface CreateReferralRequest {
  patientId: number;
  tokenId?: number;
  toDepartmentId?: number;
  externalFacility?: string;
  reason: string;
}

export interface ReferralView {
  id: number;
  patient: PatientRef;
  fromDoctor: UserRef;
  toDepartment: Ref | null;
  externalFacility: string | null;
  reason: string;
  createdAt: string;
}

/** Everything ordered for a patient — the audit trail for tests and referrals. */
export interface PatientClinicalHistory {
  labOrders: LabOrderView[];
  referrals: ReferralView[];
  prescriptions: PrescriptionView[];
}

export interface ClinicalActivityRow {
  doctor: { id: number; fullName: string };
  consults: number;
  tests: number;
  referrals: number;
  prescriptions: number;
  testsPerConsult: number | null;
}

// ───────────────────────────── services, info & packages ─────────────────────────────

export interface UpsertServiceRequest {
  name: string;
  category: ServiceCategory;
  departmentId?: number | null;
  description?: string;
  location?: string;
  timings?: string;
  fee?: number | null;
  phone?: string;
  keywords?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface ServiceItemView {
  id: number;
  name: string;
  category: ServiceCategory;
  department: Ref | null;
  description: string | null;
  location: string | null;
  timings: string | null;
  fee: number | null;
  phone: string | null;
  keywords: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface UpsertInfoTopicRequest {
  key: string;
  title: string;
  body: string;
  isActive?: boolean;
}

export interface InfoTopicView {
  id: number;
  key: string;
  title: string;
  body: string;
  isActive: boolean;
}

export interface UpsertPackageRequest {
  name: string;
  departmentId?: number | null;
  price: number;
  inclusions: string[];
  exclusions: string[];
  isActive?: boolean;
}

export interface CarePackageView {
  id: number;
  name: string;
  department: Ref | null;
  price: number;
  inclusions: string[];
  exclusions: string[];
  isActive: boolean;
}

export interface PublicPackageView extends Omit<CarePackageView, 'isActive'> {
  hospitalName: string;
  helpline: string;
}

export interface SendPackageRequest {
  phone: string;
  name: string;
}

// ───────────────────────────── WhatsApp chat (demo phone & self-service) ─────────────────────────────

export interface ChatEntry {
  id: string;
  direction: 'IN' | 'OUT';
  body: string;
  at: string;
  status: MessageStatus | null;
  template: MessageTemplateKey | null;
}

export interface SimulateInboundRequest {
  phone: string;
  text: string;
}

// ───────────────────────────── feedback ─────────────────────────────

export interface FeedbackView {
  id: number;
  patient: PatientRef;
  doctor: UserRef;
  rating: number | null;
  comment: string | null;
  requestedAt: string;
  respondedAt: string | null;
  reviewInvitedAt: string | null;
  flaggedAt: string | null;
  handledBy: UserRef | null;
  handledAt: string | null;
  handlingNote: string | null;
  /** Suggested reply for a low rating (management edits before sending). */
  replyTemplate: string;
  /** A free-form reply can only be sent within 24 h of the patient's last message. */
  canReply: boolean;
}

export interface FeedbackQuery extends PageQuery {
  flagged?: boolean;
  unhandled?: boolean;
}

export interface HandleFeedbackRequest {
  note: string;
  /** Sent to the patient on WhatsApp if allowed (see canReply). */
  reply?: string;
}

export interface FeedbackSummary {
  responses: number;
  avgRating: number | null;
  distribution: Array<{ rating: number; count: number }>;
  byDoctor: Array<{ doctor: UserRef; responses: number; avgRating: number | null }>;
}

// ───────────────────────────── visitors & gate ─────────────────────────────

export interface CreateVisitorPassRequest {
  visitorName: string;
  visitorPhone: string;
  visitorCnic?: string;
  relation?: string;
  /** Days the pass stays valid (default: until discharge, max 14). */
  validDays?: number;
}

export interface VisitorPassView {
  id: number;
  code: string;
  admission: { id: number; patientName: string; ward: string; department: string };
  visitorName: string;
  visitorPhone: string;
  relation: string | null;
  validUntil: string;
  status: VisitorPassStatus;
  issuedBy: UserRef;
  insideNow: boolean;
  /** Public page with the QR code (relative URL). */
  link: string;
  createdAt: string;
}

export interface PublicVisitorPassView {
  code: string;
  hospitalName: string;
  visitorName: string;
  patientName: string;
  ward: string;
  department: string;
  validUntil: string;
  status: VisitorPassStatus;
  visitingHours: string | null;
}

export interface GateScanRequest {
  code: string;
  direction: GateDirection;
}

export interface GateEventView {
  id: number;
  direction: GateDirection;
  result: GateResult;
  rule: string;
  /** Human explanation of the rule outcome. */
  ruleText: string;
  reason: string | null;
  pass: { id: number; code: string; visitorName: string; relation: string | null } | null;
  admission: { id: number; patientName: string; ward: string; department: string } | null;
  guard: UserRef;
  approver: UserRef | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface GateExceptionRequest {
  reason: string;
}

export interface GateDecisionRequest {
  approve: boolean;
  note?: string;
}

export interface GateEventQuery extends PageQuery {
  pending?: boolean;
  exceptions?: boolean;
}

// ───────────────────────────── health-card claims ─────────────────────────────

export interface EligibilityResult {
  status: 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'UNKNOWN';
  note: string;
  /** Remaining yearly coverage if the scheme reports it. */
  remainingCoverage: number | null;
  /** SIMULATED until the Sehat card programme provides an API. */
  source: 'SIMULATED' | 'SEHAT_API';
}

export interface ClaimDeadlineView {
  id: number;
  title: string;
  dueAt: string;
  remindBeforeHours: number;
  remindedAt: string | null;
  completedAt: string | null;
  isOverdue: boolean;
}

export interface ClaimChecklistItemView {
  id: number;
  label: string;
  done: boolean;
  doneAt: string | null;
}

export interface HealthClaimView {
  id: number;
  admissionId: number;
  patient: PatientRef & { cnic: string | null; healthCardNumber: string | null };
  ward: string;
  cardType: HealthCardType;
  claimNumber: string | null;
  status: ClaimStatus;
  amount: number | null;
  deadlines: ClaimDeadlineView[];
  checklist: ClaimChecklistItemView[];
  createdBy: UserRef;
  createdAt: string;
}

export interface OpenClaimRequest {
  claimNumber?: string;
  amount?: number;
}

export interface UpdateClaimRequest {
  status?: ClaimStatus;
  claimNumber?: string | null;
  amount?: number | null;
}

export interface AddClaimDeadlineRequest {
  title: string;
  dueAt: string;
  remindBeforeHours?: number;
}

export interface ClaimQuery extends PageQuery {
  status?: ClaimStatus;
  /** Claims with an incomplete deadline in the next 48 hours or overdue. */
  attention?: boolean;
}

// ───────────────────────────── procedures & billing ─────────────────────────────

export interface CreateProcedureRequest {
  type: ProcedureType;
  description?: string;
  consultantId: number;
}

export interface ProcedureView {
  id: number;
  type: ProcedureType;
  description: string | null;
  consultant: UserRef;
  performedAt: string;
  attendanceLoggedAt: string | null;
  attendanceLoggedBy: UserRef | null;
  /** The consultant fee for this procedure is already on the bill. */
  feeBilled: boolean;
}

export interface AddBillItemRequest {
  category: BillItemCategory;
  /** Required except for CONSULTANT_FEE, whose line is generated from the procedure. */
  description?: string;
  quantity: number;
  unitPrice: number;
  /** Required for CONSULTANT_FEE: the procedure whose attendance was logged. */
  procedureId?: number;
}

export interface BillItemView {
  id: number;
  category: BillItemCategory;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  procedureId: number | null;
  addedBy: UserRef;
  createdAt: string;
}

export interface BillView {
  id: number;
  admissionId: number;
  status: BillStatus;
  items: BillItemView[];
  total: number;
  finalizedAt: string | null;
  sentAt: string | null;
  /** Public itemised bill (relative URL). */
  link: string;
}

export interface AdmissionFinance {
  procedures: ProcedureView[];
  bill: BillView | null;
}

export interface PublicBillView {
  hospitalName: string;
  patientName: string;
  ward: string;
  admittedAt: string;
  dischargedAt: string | null;
  packageName: string | null;
  items: Array<Pick<BillItemView, 'category' | 'description' | 'quantity' | 'unitPrice' | 'amount'>>;
  total: number;
  finalizedAt: string | null;
}

// ───────────────────────────── pharmacy ─────────────────────────────

export interface UpsertMedicineRequest {
  name: string;
  generic: string;
  form: string;
  strength?: string;
  reorderLevel?: number;
  unitPrice?: number | null;
  isActive?: boolean;
}

export interface MedicineView {
  id: number;
  name: string;
  generic: string;
  form: string;
  strength: string | null;
  stock: number;
  reorderLevel: number;
  unitPrice: number | null;
  isActive: boolean;
  lowStock: boolean;
}

export interface MedicineQuery {
  search?: string;
  lowStock?: boolean;
}

export interface StockChangeRequest {
  /** Positive to add (restock), negative to remove (adjustment). */
  change: number;
  note?: string;
}

export interface PrescriptionItemInput {
  /** Omit for a medicine the hospital does not stock. */
  medicineId?: number;
  medicineName: string;
  dose: string;
  quantity: number;
}

export interface CreatePrescriptionRequest {
  patientId: number;
  tokenId?: number;
  admissionId?: number;
  notes?: string;
  items: PrescriptionItemInput[];
}

export interface PrescriptionItemView {
  id: number;
  medicineId: number | null;
  medicineName: string;
  dose: string;
  quantity: number;
  inStockAtPrescribing: boolean;
  dispensedQty: number;
  currentStock: number | null;
}

export interface PrescriptionView {
  id: number;
  patient: PatientRef;
  doctor: UserRef;
  status: PrescriptionStatus;
  notes: string | null;
  items: PrescriptionItemView[];
  createdAt: string;
  dispensedAt: string | null;
}

export interface PrescriptionQuery extends PageQuery {
  status?: PrescriptionStatus;
  patientId?: number;
}

export interface DispenseRequest {
  items: Array<{ itemId: number; quantity: number }>;
}

// ───────────────────────────── maintenance ─────────────────────────────

export interface SubmitFaultRequest {
  qrCode?: string;
  category: FaultCategory;
  description?: string;
  phone?: string;
}

export interface SubmitFaultResponse {
  ticketNo: string;
  slaHours: number;
}

export interface FaultTicketView {
  id: number;
  ticketNo: string;
  category: FaultCategory;
  description: string | null;
  phone: string | null;
  status: FaultStatus;
  location: { id: number; label: string } | null;
  assignee: UserRef | null;
  dueAt: string;
  isOverdue: boolean;
  startedAt: string | null;
  fixedAt: string | null;
  fixNote: string | null;
  escalatedAt: string | null;
  /** Minutes from report to fix (null while open). */
  minutesToFix: number | null;
  createdAt: string;
}

export interface FaultQuery extends PageQuery {
  status?: FaultStatus;
  open?: boolean;
  overdue?: boolean;
}

export interface FixFaultRequest {
  note?: string;
}
