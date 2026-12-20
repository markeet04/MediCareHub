import { SessionStatus, TokenStatus } from '@prisma/client';
import { computeQueue, formatEta, type QueueTokenInput } from './eta';

const now = new Date('2026-10-16T05:00:00Z');
const minutesFromNow = (m: number) => new Date(now.getTime() + m * 60_000);
const token = (id: number, status: TokenStatus, extra: Partial<QueueTokenInput> = {}): QueueTokenInput => ({
  id,
  tokenNo: id,
  status,
  calledAt: null,
  consultStartedAt: null,
  ...extra,
});

describe('computeQueue', () => {
  it('estimates ahead × average consult time once the doctor is in', () => {
    const state = computeQueue({
      now,
      sessionStatus: SessionStatus.ACTIVE,
      scheduledStart: minutesFromNow(-30),
      avgConsultMinutes: 10,
      tokens: [token(1, TokenStatus.WAITING), token(2, TokenStatus.WAITING), token(3, TokenStatus.BOOKED)],
    });
    expect(state.positions.get(1)).toEqual({ ahead: 0, etaMinutes: 0 });
    expect(state.positions.get(2)).toEqual({ ahead: 1, etaMinutes: 10 });
    expect(state.positions.get(3)).toEqual({ ahead: 2, etaMinutes: 20 });
  });

  it('adds the time until the clinic starts when the doctor has not arrived', () => {
    const state = computeQueue({
      now,
      sessionStatus: SessionStatus.SCHEDULED,
      scheduledStart: minutesFromNow(45),
      avgConsultMinutes: 8,
      tokens: [token(1, TokenStatus.BOOKED), token(2, TokenStatus.BOOKED)],
    });
    expect(state.positions.get(1)?.etaMinutes).toBe(45);
    expect(state.positions.get(2)?.etaMinutes).toBe(53);
  });

  it('counts only the remaining part of an ongoing consultation', () => {
    const state = computeQueue({
      now,
      sessionStatus: SessionStatus.ACTIVE,
      scheduledStart: minutesFromNow(-60),
      avgConsultMinutes: 10,
      tokens: [
        token(1, TokenStatus.IN_CONSULT, { calledAt: minutesFromNow(-7), consultStartedAt: minutesFromNow(-6) }),
        token(2, TokenStatus.WAITING),
      ],
    });
    expect(state.nowServing).toBe(1);
    expect(state.positions.get(1)).toEqual({ ahead: 0, etaMinutes: 0 });
    expect(state.positions.get(2)).toEqual({ ahead: 1, etaMinutes: 4 });
  });

  it('ignores finished, cancelled and no-show tokens', () => {
    const state = computeQueue({
      now,
      sessionStatus: SessionStatus.ACTIVE,
      scheduledStart: minutesFromNow(-60),
      avgConsultMinutes: 10,
      tokens: [token(1, TokenStatus.DONE), token(2, TokenStatus.NO_SHOW), token(3, TokenStatus.CANCELLED), token(4, TokenStatus.WAITING)],
    });
    expect(state.positions.has(1)).toBe(false);
    expect(state.positions.get(4)).toEqual({ ahead: 0, etaMinutes: 0 });
    expect(state.queue.map((t) => t.id)).toEqual([4]);
  });

  it('reports the most recently called token as now serving', () => {
    const state = computeQueue({
      now,
      sessionStatus: SessionStatus.ACTIVE,
      scheduledStart: minutesFromNow(-60),
      avgConsultMinutes: 10,
      tokens: [token(3, TokenStatus.IN_CONSULT, { calledAt: minutesFromNow(-10) }), token(5, TokenStatus.CALLED, { calledAt: minutesFromNow(-1) })],
    });
    expect(state.nowServing).toBe(5);
  });
});

describe('formatEta', () => {
  it.each([
    [2, 'less than 5 min'],
    [38, 'about 40 min'],
    [60, 'about 1 h'],
    [77, 'about 1 h 15 min'],
  ])('%i min → %s', (minutes, text) => expect(formatEta(minutes)).toBe(text));
});
