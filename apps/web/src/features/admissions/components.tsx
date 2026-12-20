import { ATTENDANT_UPDATE_LABELS, type AttendantUpdateView } from '@hp/shared';
import { DeliveryStatus } from '@/components/DeliveryStatus';
import { formatDateTime, timeAgo } from '@/lib/format';

export function UpdateTimeline({ updates }: { updates: AttendantUpdateView[] }) {
  if (updates.length === 0) return <p className="py-6 text-center text-sm text-ink-muted">No updates sent yet.</p>;
  return (
    <ol className="relative space-y-5 border-l-2 border-border pl-5">
      {updates.map((u) => (
        <li key={u.id} className="relative">
          <span className="absolute -left-[1.6rem] top-1 size-3 rounded-full border-2 border-surface bg-primary" />
          <p className="text-sm font-medium text-ink">{ATTENDANT_UPDATE_LABELS[u.type]}</p>
          <p className="mt-0.5 text-sm text-ink-muted">{u.text}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-ink-subtle">
            <span title={formatDateTime(u.createdAt)}>{timeAgo(u.createdAt)}</span>
            <span>by {u.sentBy.fullName}</span>
            <DeliveryStatus status={u.messageStatus} />
          </p>
        </li>
      ))}
    </ol>
  );
}
