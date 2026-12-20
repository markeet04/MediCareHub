import { AlarmClock, ShieldAlert } from 'lucide-react';
import { COMPLAINT_STATUS_LABELS, type ComplaintStatus, type ComplaintView } from '@hp/shared';
import { Badge, type Tone } from '@/components/ui';
import { dueIn } from '@/lib/format';

const TONES: Record<ComplaintStatus, Tone> = { OPEN: 'info', IN_PROGRESS: 'warning', RESOLVED: 'success' };

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  return <Badge tone={TONES[status]}>{COMPLAINT_STATUS_LABELS[status]}</Badge>;
}

/** Deadline / overdue / escalated indicator. */
export function SlaBadge({ complaint: c }: { complaint: Pick<ComplaintView, 'status' | 'dueAt' | 'escalatedAt' | 'isOverdue'> }) {
  if (c.status === 'RESOLVED') return c.escalatedAt ? <Badge tone="neutral">Was escalated</Badge> : null;
  if (c.escalatedAt) return <Badge tone="danger" icon={<ShieldAlert className="size-3" />}>Escalated</Badge>;
  const due = dueIn(c.dueAt);
  return (
    <Badge tone={due.overdue ? 'danger' : 'neutral'} icon={<AlarmClock className="size-3" />}>
      {due.text}
    </Badge>
  );
}
