/**
 * Domain events raised by the OPD module after the database change has committed.
 * Listeners turn them into patient messages, staff notifications and live updates.
 */

export class TokenIssuedEvent {
  static readonly key = 'opd.token.issued';
  constructor(readonly tokenId: number) {}
}

/** Consultation finished — triggers the feedback request. */
export class TokenCompletedEvent {
  static readonly key = 'opd.token.completed';
  constructor(readonly tokenId: number) {}
}

export class TokenCalledEvent {
  static readonly key = 'opd.token.called';
  constructor(readonly tokenId: number) {}
}

/** Any change in a session's queue order or progress. */
export class QueueChangedEvent {
  static readonly key = 'opd.queue.changed';
  constructor(
    readonly sessionId: number,
    readonly departmentId: number,
  ) {}
}

export class DoctorArrivedEvent {
  static readonly key = 'opd.session.arrived';
  constructor(
    readonly sessionId: number,
    /** Patients were told the doctor was late, so they now get an "arrived" message. */
    readonly patientsWereWarned: boolean,
  ) {}
}

export class DoctorLateEvent {
  static readonly key = 'opd.session.late';
  constructor(readonly sessionId: number) {}
}

export class LongDelayEvent {
  static readonly key = 'opd.session.long_delay';
  constructor(readonly sessionId: number) {}
}

export class SessionClosedEvent {
  static readonly key = 'opd.session.closed';
  constructor(
    readonly sessionId: number,
    readonly cancelledTokenIds: number[],
    readonly closedById: number,
  ) {}
}
