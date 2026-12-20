import { SessionStatus, TokenStatus } from '@prisma/client';

export interface QueueTokenInput {
  id: number;
  tokenNo: number;
  status: TokenStatus;
  calledAt: Date | null;
  consultStartedAt: Date | null;
}

export interface QueueInput {
  now: Date;
  sessionStatus: SessionStatus;
  scheduledStart: Date;
  avgConsultMinutes: number;
  tokens: QueueTokenInput[];
}

export interface QueuePosition {
  /** Patients ahead of this one (including those currently with the doctor). */
  ahead: number;
  etaMinutes: number;
}

export interface QueueState {
  positions: Map<number, QueuePosition>;
  /** Token number currently with / called by the doctor (most recently called). */
  nowServing: number | null;
  /** Waiting tokens in calling order. */
  queue: QueueTokenInput[];
}

const IN_SERVICE: TokenStatus[] = [TokenStatus.CALLED, TokenStatus.IN_CONSULT];
const QUEUED: TokenStatus[] = [TokenStatus.BOOKED, TokenStatus.WAITING];

/**
 * Wait estimate = time until the doctor is available + (patients ahead × the doctor's
 * average consultation time). Patients being seen right now only count for the
 * part of their consultation that is still expected to remain.
 */
export function computeQueue(input: QueueInput): QueueState {
  const { now, avgConsultMinutes: avg } = input;
  const inService = input.tokens.filter((t) => IN_SERVICE.includes(t.status));
  const queue = input.tokens.filter((t) => QUEUED.includes(t.status)).sort((a, b) => a.tokenNo - b.tokenNo);

  const minutesUntilStart =
    input.sessionStatus === SessionStatus.SCHEDULED ? Math.max(0, (input.scheduledStart.getTime() - now.getTime()) / 60_000) : 0;

  let running = minutesUntilStart;
  for (const t of inService) {
    if (t.status === TokenStatus.IN_CONSULT && t.consultStartedAt) {
      const elapsed = (now.getTime() - t.consultStartedAt.getTime()) / 60_000;
      running += Math.max(avg - elapsed, 1);
    } else {
      running += avg;
    }
  }

  const positions = new Map<number, QueuePosition>();
  for (const t of inService) positions.set(t.id, { ahead: 0, etaMinutes: 0 });
  queue.forEach((t, i) => {
    positions.set(t.id, { ahead: inService.length + i, etaMinutes: Math.round(running) });
    running += avg;
  });

  const lastCalled = [...inService].sort((a, b) => (b.calledAt?.getTime() ?? 0) - (a.calledAt?.getTime() ?? 0))[0];
  return { positions, nowServing: lastCalled?.tokenNo ?? null, queue };
}

/** Patient-facing wording: "about 40 min", "about 1 h 15 min", "less than 5 min". */
export function formatEta(minutes: number): string {
  if (minutes < 5) return 'less than 5 min';
  const rounded = Math.round(minutes / 5) * 5;
  if (rounded < 60) return `about ${rounded} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m ? `about ${h} h ${m} min` : `about ${h} h`;
}
