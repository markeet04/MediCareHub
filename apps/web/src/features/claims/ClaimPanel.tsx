import { CalendarPlus, CheckSquare, Square } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { CLAIM_STATUS_LABELS, ClaimStatus, HEALTH_CARD_LABELS, type ClaimStatus as ClaimStatusT, type HealthClaimView } from '@hp/shared';
import { useClaimAction } from '@/api/inpatient';
import { Badge, Button, Input, Select, type Tone } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dueIn, formatDateTime } from '@/lib/format';

const TONE: Record<ClaimStatusT, Tone> = {
  OPEN: 'neutral',
  DOCUMENTS_PENDING: 'warning',
  SUBMITTED: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
  PAID: 'success',
};

export function ClaimStatusBadge({ status }: { status: ClaimStatusT }) {
  return <Badge tone={TONE[status]}>{CLAIM_STATUS_LABELS[status]}</Badge>;
}

/**
 * Pain point 7: one place for a Sehat card claim — the paperwork checklist and
 * the deadlines that trigger reminders before they're missed.
 */
export function ClaimPanel({ claim }: { claim: HealthClaimView }) {
  const action = useClaimAction();
  const [claimNumber, setClaimNumber] = useState(claim.claimNumber ?? '');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const onError = (e: unknown) => toast.error(errorMessage(e));
  const done = claim.checklist.filter((i) => i.done).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="primary">{HEALTH_CARD_LABELS[claim.cardType]}</Badge>
        <span className="text-sm text-ink-muted">Card {claim.patient.healthCardNumber ?? claim.patient.cnic ?? '—'}</span>
        <Select
          aria-label="Claim status"
          className="ml-auto w-auto"
          value={claim.status}
          onChange={(e) => action.mutate({ kind: 'update', claimId: claim.id, body: { status: e.target.value as ClaimStatusT } }, { onError })}
        >
          {Object.values(ClaimStatus).map((s) => (
            <option key={s} value={s}>
              {CLAIM_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          action.mutate({ kind: 'update', claimId: claim.id, body: { claimNumber: claimNumber.trim() || null } }, { onSuccess: () => toast.success('Saved'), onError });
        }}
      >
        <Input value={claimNumber} onChange={(e) => setClaimNumber(e.target.value)} placeholder="Claim / reference number" aria-label="Claim number" />
        <Button type="submit" variant="secondary" disabled={claimNumber === (claim.claimNumber ?? '')}>
          Save
        </Button>
      </form>

      <section>
        <h3 className="mb-2 text-sm font-semibold">
          Documents{' '}
          <span className="font-normal text-ink-muted">
            {done}/{claim.checklist.length}
          </span>
        </h3>
        <ul className="space-y-1">
          {claim.checklist.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => action.mutate({ kind: 'toggle', itemId: i.id }, { onError })}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-muted"
              >
                {i.done ? <CheckSquare className="size-4 text-success" /> : <Square className="size-4 text-ink-subtle" />}
                <span className={cn(i.done && 'text-ink-muted line-through')}>{i.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Deadlines</h3>
          <Button size="sm" variant="ghost" icon={<CalendarPlus className="size-4" />} onClick={() => setAdding((v) => !v)}>
            Add
          </Button>
        </div>
        {adding && (
          <form
            className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              action.mutate(
                { kind: 'deadline', claimId: claim.id, body: { title: title.trim(), dueAt: new Date(due).toISOString() } },
                {
                  onSuccess: () => {
                    setAdding(false);
                    setTitle('');
                    setDue('');
                  },
                  onError,
                },
              );
            }}
          >
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Submit discharge summary" aria-label="Deadline" />
            <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due" />
            <Button type="submit" disabled={title.trim().length < 3 || !due}>
              Add
            </Button>
          </form>
        )}
        <ul className="space-y-2">
          {claim.deadlines.map((d) => {
            const rel = dueIn(d.dueAt);
            return (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <div>
                  <p className={cn('font-medium', d.completedAt && 'text-ink-muted line-through')}>{d.title}</p>
                  <p className="text-xs text-ink-muted">
                    {formatDateTime(d.dueAt)}
                    {d.remindedAt && ' · reminder sent'}
                  </p>
                </div>
                {d.completedAt ? (
                  <Badge tone="success">Done</Badge>
                ) : (
                  <div className="flex items-center gap-2">
                    <Badge tone={rel.overdue ? 'danger' : 'neutral'}>{rel.text}</Badge>
                    <Button size="sm" variant="secondary" onClick={() => action.mutate({ kind: 'complete', deadlineId: d.id }, { onError })}>
                      Done
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
