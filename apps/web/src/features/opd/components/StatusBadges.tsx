import { Clock3 } from 'lucide-react';
import { SESSION_STATUS_LABELS, TOKEN_STATUS_LABELS, type SessionView, type TokenStatus } from '@hp/shared';
import { Badge, type Tone } from '@/components/ui';
import { formatMinutes } from '@/lib/format';

export function SessionStatusBadge({ session }: { session: Pick<SessionView, 'status' | 'delayMinutes' | 'isLate' | 'scheduledStart'> }) {
  if (session.status === 'SCHEDULED') {
    if (session.delayMinutes > 0) {
      return (
        <Badge tone={session.isLate ? 'danger' : 'warning'} icon={<Clock3 className="size-3" />}>
          Not arrived · {formatMinutes(session.delayMinutes)} late
        </Badge>
      );
    }
    return <Badge tone="neutral">Not arrived yet</Badge>;
  }
  if (session.status === 'ACTIVE') {
    return (
      <Badge tone="success" live>
        In clinic{session.delayMinutes > 0 ? ` · arrived ${formatMinutes(session.delayMinutes)} late` : ''}
      </Badge>
    );
  }
  return <Badge tone="neutral">{SESSION_STATUS_LABELS[session.status]}</Badge>;
}

const TOKEN_TONES: Record<TokenStatus, Tone> = {
  BOOKED: 'neutral',
  WAITING: 'info',
  CALLED: 'warning',
  IN_CONSULT: 'success',
  DONE: 'primary',
  NO_SHOW: 'danger',
  CANCELLED: 'neutral',
};

export function TokenStatusBadge({ status }: { status: TokenStatus }) {
  return (
    <Badge tone={TOKEN_TONES[status]} live={status === 'IN_CONSULT' || status === 'CALLED'}>
      {TOKEN_STATUS_LABELS[status]}
    </Badge>
  );
}
