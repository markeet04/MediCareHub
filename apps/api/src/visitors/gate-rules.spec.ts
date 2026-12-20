import { AdmissionStatus, GateDirection, VisitorPassStatus } from '@prisma/client';
import { decideGate, type GateInput } from './gate-rules';

const now = new Date('2026-10-17T10:00:00Z');
const base: GateInput = {
  direction: GateDirection.IN,
  now,
  nowMinute: 15 * 60, // 3:00 pm
  pass: { status: VisitorPassStatus.ACTIVE, validUntil: new Date('2026-10-20T00:00:00Z'), insideNow: false },
  admissionStatus: AdmissionStatus.ADMITTED,
  visiting: { startMinute: 14 * 60, endMinute: 18 * 60, maxVisitors: 2 },
  insideCount: 0,
};

describe('decideGate', () => {
  it('allows entry within visiting hours', () => {
    expect(decideGate(base)).toEqual({ result: 'ALLOWED', rule: 'within-visiting-hours' });
  });

  it('denies outside visiting hours', () => {
    expect(decideGate({ ...base, nowMinute: 11 * 60 })).toEqual({ result: 'DENIED', rule: 'outside-visiting-hours' });
    expect(decideGate({ ...base, nowMinute: 18 * 60 }).rule).toBe('outside-visiting-hours');
  });

  it('enforces the maximum number of visitors per patient', () => {
    expect(decideGate({ ...base, insideCount: 2 })).toEqual({ result: 'DENIED', rule: 'max-visitors' });
  });

  it('rejects unknown, revoked and expired passes, and discharged patients', () => {
    expect(decideGate({ ...base, pass: null }).rule).toBe('unknown-pass');
    expect(decideGate({ ...base, pass: { ...base.pass!, status: VisitorPassStatus.REVOKED } }).rule).toBe('pass-revoked');
    expect(decideGate({ ...base, pass: { ...base.pass!, validUntil: new Date('2026-10-16T00:00:00Z') } }).rule).toBe('pass-expired');
    expect(decideGate({ ...base, admissionStatus: AdmissionStatus.DISCHARGED }).rule).toBe('patient-discharged');
  });

  it('does not let the same pass in twice', () => {
    expect(decideGate({ ...base, pass: { ...base.pass!, insideNow: true } }).rule).toBe('already-inside');
  });

  it('always lets a visitor out, even after hours', () => {
    expect(decideGate({ ...base, direction: GateDirection.OUT, nowMinute: 23 * 60 })).toEqual({ result: 'ALLOWED', rule: 'exit' });
  });

  it('has no time restriction when the ward sets none', () => {
    expect(decideGate({ ...base, nowMinute: 2 * 60, visiting: { startMinute: null, endMinute: null, maxVisitors: 2 } }).rule).toBe('no-time-restriction');
  });
});
