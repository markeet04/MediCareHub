import { ChevronRight, DoorOpen, MapPin } from 'lucide-react';
import { Link } from 'react-router';
import type { SessionView } from '@hp/shared';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, Card } from '@/components/ui';
import { formatTime, todayLocal } from '@/lib/format';
import { useQueueActions } from '../useQueueActions';
import { SessionStatusBadge } from './StatusBadges';

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="text-center">
      <p className={`text-xl font-semibold tabular-nums ${tone ?? 'text-ink'}`}>{value}</p>
      <p className="text-xs text-ink-muted">{label}</p>
    </div>
  );
}

/** One doctor's clinic for the day, as shown on the reception board. */
export function SessionCard({ session }: { session: SessionView }) {
  const user = useUser();
  const { arrive, arriving } = useQueueActions();
  const isToday = session.date === todayLocal();

  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{session.doctor.fullName}</p>
          <p className="text-sm text-ink-muted">
            {session.doctor.specialty} · {formatTime(session.scheduledStart)}–{formatTime(session.scheduledEnd)}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-ink-subtle">
            <MapPin className="size-3" />
            {session.department.name}
            {session.room ? ` · ${session.room}` : ''}
          </p>
        </div>
        {session.nowServing !== null && (
          <div className="rounded-xl bg-primary-soft px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-primary-ink">Now</p>
            <p className="text-2xl font-bold tabular-nums text-primary-ink">#{session.nowServing}</p>
          </div>
        )}
      </div>

      <div className="px-4">
        <SessionStatusBadge session={session} />
      </div>

      <div className="mx-4 my-3 grid grid-cols-4 gap-2 rounded-xl bg-surface-muted py-2.5">
        <Count label="Booked" value={session.counts.booked} />
        <Count label="Waiting" value={session.counts.waiting} tone="text-info" />
        <Count label="Seen" value={session.counts.done} tone="text-primary-ink" />
        <Count label="No-show" value={session.counts.noShow} tone="text-ink-muted" />
      </div>

      <div className="mt-auto flex gap-2 border-t border-border p-3">
        {session.status === 'SCHEDULED' && isToday && can(user.role, 'markArrived') && (
          <Button variant="success" size="sm" icon={<DoorOpen className="size-4" />} loading={arriving} onClick={() => arrive(session.id)}>
            Mark arrived
          </Button>
        )}
        <Link to={`/opd/sessions/${session.id}`} className="ml-auto">
          <Button variant="secondary" size="sm">
            Open queue <ChevronRight className="size-4" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}
