import { CalendarCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useIssueToken } from '@/api/opd';
import { useReschedule, useUpcomingSessions } from '@/api/clinical';
import { Button, Dialog, EmptyState, InlineError, PageSpinner } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDate, formatTime } from '@/lib/format';

interface Props {
  open: boolean;
  onClose: () => void;
  doctorId: number;
  patient: { id: number; fullName: string };
  /** When set, the existing booking is moved instead of a new one created. */
  rescheduleTokenId?: number;
  excludeSessionId?: number;
}

/**
 * Follow-up / reschedule: only the dates when this doctor actually sits are
 * offered (pain point 2), straight from the clinic schedule.
 */
export function FollowUpDialog({ open, onClose, doctorId, patient, rescheduleTokenId, excludeSessionId }: Props) {
  const sessions = useUpcomingSessions(open ? doctorId : null);
  const issue = useIssueToken();
  const reschedule = useReschedule();
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelected(null);
      setError(null);
    }
  }, [open]);

  const options = (sessions.data ?? []).filter((s) => s.id !== excludeSessionId && new Date(s.scheduledEnd).getTime() > Date.now());
  const busy = issue.isPending || reschedule.isPending;

  const submit = () => {
    if (!selected) return;
    const onSuccess = () => {
      const s = options.find((o) => o.id === selected)!;
      toast.success(rescheduleTokenId ? 'Booking moved' : 'Follow-up booked', {
        description: `${patient.fullName} — ${formatDate(s.scheduledStart)}, ${formatTime(s.scheduledStart)}. Confirmation sent on WhatsApp.`,
      });
      onClose();
    };
    const onError = (e: unknown) => setError(errorMessage(e));
    if (rescheduleTokenId) reschedule.mutate({ tokenId: rescheduleTokenId, sessionId: selected }, { onSuccess, onError });
    else issue.mutate({ sessionId: selected, patientId: patient.id, channel: 'RECEPTION', reason: 'Follow-up' }, { onSuccess, onError });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={rescheduleTokenId ? `Reschedule — ${patient.fullName}` : `Book follow-up — ${patient.fullName}`}
      description="Only days when this doctor has a clinic are shown."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!selected} loading={busy} icon={<CalendarCheck className="size-4" />}>
            {rescheduleTokenId ? 'Move booking' : 'Book'}
          </Button>
        </>
      }
    >
      {error && <InlineError>{error}</InlineError>}
      {sessions.isPending ? (
        <PageSpinner />
      ) : options.length === 0 ? (
        <EmptyState title="No upcoming clinics for this doctor" />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s.id)}
              className={cn(
                'rounded-xl border p-3 text-left transition',
                selected === s.id ? 'border-primary bg-primary-soft ring-2 ring-primary/30' : 'border-border hover:bg-surface-muted',
              )}
            >
              <p className="font-medium">{formatDate(s.scheduledStart)}</p>
              <p className="text-sm text-ink-muted">
                {formatTime(s.scheduledStart)}–{formatTime(s.scheduledEnd)} · {s.department.name}
              </p>
              <p className="mt-1 text-xs text-ink-subtle">{s.counts.total} booked</p>
            </button>
          ))}
        </div>
      )}
    </Dialog>
  );
}
