/**
 * Enums for the extended modules (labs, self-service, visitors, claims, billing,
 * pharmacy, maintenance). Values mirror the Prisma enums; see enum-parity.ts.
 */

const e = <T extends string>(...keys: T[]) => Object.fromEntries(keys.map((k) => [k, k])) as { [K in T]: K };

export const LabOrderStatus = e('ORDERED', 'SAMPLE_COLLECTED', 'REPORT_READY', 'REVIEWED', 'CANCELLED');
export type LabOrderStatus = (typeof LabOrderStatus)[keyof typeof LabOrderStatus];
/** Results still owed to a patient by a doctor ("waiting for results"). */
export const OPEN_LAB_STATUSES: readonly LabOrderStatus[] = ['ORDERED', 'SAMPLE_COLLECTED', 'REPORT_READY'];

export const ServiceCategory = e('CLINIC', 'DIAGNOSTIC', 'EMERGENCY', 'BLOOD_BANK', 'DIALYSIS', 'PHARMACY', 'OTHER');
export type ServiceCategory = (typeof ServiceCategory)[keyof typeof ServiceCategory];

export const HealthCardType = e('NONE', 'SEHAT_PUNJAB', 'SEHAT_KPK');
export type HealthCardType = (typeof HealthCardType)[keyof typeof HealthCardType];

export const EligibilityStatus = e('UNKNOWN', 'ELIGIBLE', 'NOT_ELIGIBLE');
export type EligibilityStatus = (typeof EligibilityStatus)[keyof typeof EligibilityStatus];

export const ClaimStatus = e('OPEN', 'DOCUMENTS_PENDING', 'SUBMITTED', 'APPROVED', 'REJECTED', 'PAID');
export type ClaimStatus = (typeof ClaimStatus)[keyof typeof ClaimStatus];

export const VisitorPassStatus = e('ACTIVE', 'REVOKED');
export type VisitorPassStatus = (typeof VisitorPassStatus)[keyof typeof VisitorPassStatus];

export const GateDirection = e('IN', 'OUT');
export type GateDirection = (typeof GateDirection)[keyof typeof GateDirection];

export const GateResult = e('ALLOWED', 'DENIED', 'PENDING_APPROVAL', 'EXCEPTION_APPROVED', 'EXCEPTION_REJECTED');
export type GateResult = (typeof GateResult)[keyof typeof GateResult];

export const ProcedureType = e('NORMAL_DELIVERY', 'C_SECTION', 'PROCEDURE');
export type ProcedureType = (typeof ProcedureType)[keyof typeof ProcedureType];

export const BillStatus = e('OPEN', 'FINALIZED');
export type BillStatus = (typeof BillStatus)[keyof typeof BillStatus];

export const BillItemCategory = e('PACKAGE', 'CONSULTANT_FEE', 'MEDICINE', 'TEST', 'ROOM', 'OTHER');
export type BillItemCategory = (typeof BillItemCategory)[keyof typeof BillItemCategory];

export const PrescriptionStatus = e('ISSUED', 'PARTIAL', 'DISPENSED');
export type PrescriptionStatus = (typeof PrescriptionStatus)[keyof typeof PrescriptionStatus];

export const StockReason = e('RESTOCK', 'DISPENSE', 'ADJUST');
export type StockReason = (typeof StockReason)[keyof typeof StockReason];

export const FaultCategory = e('WATER', 'ELECTRICAL', 'FAN_AC', 'CLEANLINESS', 'PLUMBING', 'FURNITURE', 'OTHER');
export type FaultCategory = (typeof FaultCategory)[keyof typeof FaultCategory];

export const FaultStatus = e('OPEN', 'IN_PROGRESS', 'FIXED');
export type FaultStatus = (typeof FaultStatus)[keyof typeof FaultStatus];
