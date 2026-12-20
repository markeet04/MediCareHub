import { Flag, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { FeedbackView } from '@hp/shared';
import { useFeedback, useFeedbackSummary, useHandleFeedback } from '@/api/service';
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, ErrorState, Field, InlineError, PageHeader, PageSpinner, Pagination, Segmented, StatCard, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { addDaysLocal, formatPhone, timeAgo, todayLocal } from '@/lib/format';

type Filter = 'flagged' | 'all';

export function Stars({ rating }: { rating: number | null }) {
  if (rating == null) return <span className="text-xs text-ink-muted">No reply yet</span>;
  return (
    <span className="inline-flex" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={i <= rating ? 'size-4 fill-amber-400 text-amber-400' : 'size-4 text-border-strong'} />
      ))}
    </span>
  );
}

/**
 * Pain point 6: after each visit patients rate on WhatsApp. 4–5 stars get a
 * Google review link; 1–2 stars are flagged here for management to follow up.
 */
export function FeedbackPage() {
  const [filter, setFilter] = useState<Filter>('flagged');
  const [page, setPage] = useState(1);
  const [handling, setHandling] = useState<FeedbackView | null>(null);
  const today = todayLocal();
  const summary = useFeedbackSummary({ from: addDaysLocal(today, -29), to: today });
  const list = useFeedback({ page, pageSize: 20, flagged: filter === 'flagged' || undefined });
  const s = summary.data;
  const invited = list.data?.items.filter((f) => f.reviewInvitedAt).length;

  return (
    <>
      <PageHeader title="Ratings & reviews" description="Last 30 days. Happy patients are sent your Google review link; unhappy ones come here first." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard solid label="Average rating" value={s?.avgRating != null ? s.avgRating.toFixed(1) : '—'} icon={<Star className="size-4" />} />
        <StatCard label="Responses" value={s?.responses ?? '—'} icon={<i className="bi bi-chat-square-text text-2xl" />} tone="success" />
        <StatCard label="4–5 stars" value={s ? s.distribution.filter((d) => d.rating >= 4).reduce((n, d) => n + d.count, 0) : '—'} tone="success" hint="Sent the Google review link" icon={<i className="bi bi-hand-thumbs-up text-2xl" />} />
        <StatCard label="1–2 stars" value={s ? s.distribution.filter((d) => d.rating <= 2).reduce((n, d) => n + d.count, 0) : '—'} tone="danger" icon={<Flag className="size-4" />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card>
          <div className="border-b border-border px-4 py-3">
            <Segmented
              value={filter}
              onChange={(f) => {
                setFilter(f);
                setPage(1);
              }}
              options={[
                { value: 'flagged', label: 'Flagged (1–2 stars)' },
                { value: 'all', label: 'All ratings' },
              ]}
            />
          </div>
          {list.isPending ? (
            <PageSpinner />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.items.length === 0 ? (
            <EmptyState icon={<Star className="size-6" />} title="Nothing here" />
          ) : (
            <>
              <ul className="divide-y divide-border">
                {list.data.items.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{f.patient.fullName}</p>
                        <Stars rating={f.rating} />
                      </div>
                      <p className="text-xs text-ink-muted">
                        {formatPhone(f.patient.phone)} · saw {f.doctor.fullName} · {timeAgo(f.requestedAt)}
                      </p>
                      {f.comment && <p className="mt-1 text-sm">“{f.comment}”</p>}
                      {f.handledAt && <p className="mt-1 text-xs text-ink-muted">Handled by {f.handledBy?.fullName}: {f.handlingNote}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {f.reviewInvitedAt && <Badge tone="success">Review link sent</Badge>}
                      {f.flaggedAt && !f.handledAt && (
                        <Button size="sm" onClick={() => setHandling(f)}>
                          Follow up
                        </Button>
                      )}
                      {f.handledAt && <Badge tone="neutral">Handled</Badge>}
                    </div>
                  </li>
                ))}
              </ul>
              <Pagination page={page} pageSize={20} total={list.data.total} onChange={setPage} summary={invited ? `${invited} on this page were invited to review` : undefined} />
            </>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader title="By doctor" />
          {s && s.byDoctor.length > 0 ? (
            <ul className="divide-y divide-border">
              {s.byDoctor.map((d) => (
                <li key={d.doctor.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span>{d.doctor.fullName}</span>
                  <span className="flex items-center gap-2 tabular-nums">
                    {d.avgRating?.toFixed(1) ?? '—'} <Star className="size-3.5 fill-amber-400 text-amber-400" />
                    <span className="text-xs text-ink-muted">({d.responses})</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No ratings yet" />
          )}
        </Card>
      </div>
      <HandleDialog feedback={handling} onClose={() => setHandling(null)} />
    </>
  );
}

function HandleDialog({ feedback, onClose }: { feedback: FeedbackView | null; onClose: () => void }) {
  const handle = useHandleFeedback();
  const [note, setNote] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (feedback) {
      setNote('');
      setReply(feedback.canReply ? feedback.replyTemplate : '');
      setError(null);
    }
  }, [feedback]);

  const submit = () =>
    feedback &&
    handle.mutate(
      { id: feedback.id, note: note.trim(), reply: feedback.canReply && reply.trim() ? reply.trim() : undefined },
      {
        onSuccess: () => {
          toast.success('Marked as handled', { description: feedback.canReply && reply.trim() ? 'Your reply was sent on WhatsApp.' : undefined });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!feedback}
      onClose={onClose}
      title={feedback ? `Follow up — ${feedback.patient.fullName}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={handle.isPending} disabled={note.trim().length < 3}>
            {feedback?.canReply && reply.trim() ? 'Send reply & close' : 'Close'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        {feedback?.comment && <p className="rounded-lg bg-surface-muted p-3 text-sm">“{feedback.comment}”</p>}
        <Field label="What was done" required>
          {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called the patient, apologised, spoke to the clinic staff" />}
        </Field>
        {feedback?.canReply ? (
          <Field label="Reply on WhatsApp" hint="Edit before sending, or clear it to close without a reply.">
            {(p) => <Textarea {...p} rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />}
          </Field>
        ) : (
          <p className="text-sm text-ink-muted">
            The patient last wrote more than 24 hours ago, so WhatsApp does not allow a free-form reply. Call them on {feedback && formatPhone(feedback.patient.phone)}.
          </p>
        )}
      </div>
    </Dialog>
  );
}
