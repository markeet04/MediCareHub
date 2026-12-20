/**
 * Compile-time guarantee that Prisma enums and @hp/shared enums have identical values.
 * If either side changes, `tsc` fails here. Nothing in this file runs.
 */
import type * as Db from '@prisma/client';
import type * as Shared from '@hp/shared';

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

export type EnumParity = [
  Assert<Same<Db.Role, Shared.Role>>,
  Assert<Same<Db.ReportType, Shared.ReportType>>,
  Assert<Same<Db.SessionStatus, Shared.SessionStatus>>,
  Assert<Same<Db.TokenStatus, Shared.TokenStatus>>,
  Assert<Same<Db.BookingChannel, Shared.BookingChannel>>,
  Assert<Same<Db.Gender, Shared.Gender>>,
  Assert<Same<Db.PatientSource, Shared.PatientSource>>,
  Assert<Same<Db.AdmissionStatus, Shared.AdmissionStatus>>,
  Assert<Same<Db.AttendantUpdateType, Shared.AttendantUpdateType>>,
  Assert<Same<Db.ComplaintStatus, Shared.ComplaintStatus>>,
  Assert<Same<Db.ComplaintEventType, Shared.ComplaintEventType>>,
  Assert<Same<Db.QrLocationType, Shared.QrLocationType>>,
  Assert<Same<Db.MessageStatus, Shared.MessageStatus>>,
  Assert<Same<Db.MessageProvider, Shared.MessageProvider>>,
  Assert<Same<Db.LabOrderStatus, Shared.LabOrderStatus>>,
  Assert<Same<Db.ServiceCategory, Shared.ServiceCategory>>,
  Assert<Same<Db.HealthCardType, Shared.HealthCardType>>,
  Assert<Same<Db.EligibilityStatus, Shared.EligibilityStatus>>,
  Assert<Same<Db.ClaimStatus, Shared.ClaimStatus>>,
  Assert<Same<Db.VisitorPassStatus, Shared.VisitorPassStatus>>,
  Assert<Same<Db.GateDirection, Shared.GateDirection>>,
  Assert<Same<Db.GateResult, Shared.GateResult>>,
  Assert<Same<Db.ProcedureType, Shared.ProcedureType>>,
  Assert<Same<Db.BillStatus, Shared.BillStatus>>,
  Assert<Same<Db.BillItemCategory, Shared.BillItemCategory>>,
  Assert<Same<Db.PrescriptionStatus, Shared.PrescriptionStatus>>,
  Assert<Same<Db.StockReason, Shared.StockReason>>,
  Assert<Same<Db.FaultCategory, Shared.FaultCategory>>,
  Assert<Same<Db.FaultStatus, Shared.FaultStatus>>,
];
