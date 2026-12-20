import { AdmissionStatus, GateDirection, GateResult, VisitorPassStatus } from '@prisma/client';

export type GateRule =
  | 'unknown-pass'
  | 'pass-revoked'
  | 'pass-expired'
  | 'patient-discharged'
  | 'exit'
  | 'outside-visiting-hours'
  | 'already-inside'
  | 'max-visitors'
  | 'within-visiting-hours'
  | 'no-time-restriction'
  | 'exception';

export const RULE_TEXT: Record<GateRule, string> = {
  'unknown-pass': 'No pass with this code',
  'pass-revoked': 'This pass has been cancelled',
  'pass-expired': 'This pass has expired',
  'patient-discharged': 'The patient has been discharged',
  exit: 'Visitor leaving',
  'outside-visiting-hours': 'Outside visiting hours',
  'already-inside': 'This visitor is already inside',
  'max-visitors': 'Maximum visitors for this patient are already inside',
  'within-visiting-hours': 'Within visiting hours',
  'no-time-restriction': 'Ward has no visiting-hour restriction',
  exception: 'Exception approved by staff',
};

export interface GateInput {
  direction: GateDirection;
  now: Date;
  /** Minutes after local midnight (hospital time zone). */
  nowMinute: number;
  pass: { status: VisitorPassStatus; validUntil: Date; insideNow: boolean } | null;
  admissionStatus: AdmissionStatus | null;
  visiting: { startMinute: number | null; endMinute: number | null; maxVisitors: number };
  /** Visitors of this patient currently inside. */
  insideCount: number;
}

export interface GateDecision {
  result: typeof GateResult.ALLOWED | typeof GateResult.DENIED;
  rule: GateRule;
}

/**
 * The gate's rules, in priority order. Every scan records which rule decided it,
 * so "who got in, when, and under which rule" is always answerable.
 */
export function decideGate(i: GateInput): GateDecision {
  const deny = (rule: GateRule): GateDecision => ({ result: GateResult.DENIED, rule });
  const allow = (rule: GateRule): GateDecision => ({ result: GateResult.ALLOWED, rule });

  if (!i.pass) return deny('unknown-pass');
  if (i.pass.status === VisitorPassStatus.REVOKED) return deny('pass-revoked');
  if (i.direction === GateDirection.OUT) return allow('exit');
  if (i.pass.validUntil < i.now) return deny('pass-expired');
  if (i.admissionStatus !== AdmissionStatus.ADMITTED) return deny('patient-discharged');

  const { startMinute, endMinute, maxVisitors } = i.visiting;
  const restricted = startMinute != null && endMinute != null;
  if (restricted && (i.nowMinute < startMinute || i.nowMinute >= endMinute)) return deny('outside-visiting-hours');
  if (i.pass.insideNow) return deny('already-inside');
  if (i.insideCount >= maxVisitors) return deny('max-visitors');
  return allow(restricted ? 'within-visiting-hours' : 'no-time-restriction');
}
