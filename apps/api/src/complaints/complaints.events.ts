export class ComplaintCreatedEvent {
  static readonly key = 'complaint.created';
  constructor(readonly complaintId: number) {}
}

export class ComplaintResolvedEvent {
  static readonly key = 'complaint.resolved';
  constructor(readonly complaintId: number) {}
}

export class ComplaintEscalatedEvent {
  static readonly key = 'complaint.escalated';
  constructor(readonly complaintId: number) {}
}

export class ComplaintAssignedEvent {
  static readonly key = 'complaint.assigned';
  constructor(
    readonly complaintId: number,
    readonly assigneeId: number,
  ) {}
}
