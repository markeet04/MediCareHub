import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LAB_STATUS_LABELS, type CloseSessionConflict, type SessionView } from '@hp/shared';
import { useCloseSession } from '@/api/opd';
import { Button, Dialog, InlineError } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api-client';

/**
 * "Leaving" flow. First attempt is a normal close; if patients are still waiting
 * the API answers 409 with their names, and the doctor must confirm explicitly.
 */
export function CloseSessionDialog({ session, open, onClose }: { session: SessionView; open: boolean; onClose: () => void }) {
  const close = useCloseSession();
  const [conflict, setConflict] = useState<CloseSessionConflict | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setConflict(null);
      setError(null);
    }
  }, [open]);

  const attempt = (force: boolean) =>
    close.mutate(
      { sessionId: session.id, force },
      {
        onSuccess: () => {
          toast.success('Clinic closed', {
            description: force && conflict?.pendingResults.length ? 'Patients waiting for results have been handed over.' : force ? 'Reception has been asked to arrange another doctor.' : undefined,
          });
          onClose();
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409 && (err.body as CloseSessionConflict).remaining) setConflict(err.body as CloseSessionConflict);
          else setError(errorMessage(err));
        },
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Leaving the clinic?"
      size="sm"
      footer={
        conflict ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Stay
            </Button>
            <Button variant="danger" loading={close.isPending} onClick={() => attempt(true)}>
              Leave anyway
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="warning" loading={close.isPending} onClick={() => attempt(false)}>
              Close clinic
            </Button>
          </>
        )
      }
    >
      {error && <InlineError>{error}</InlineError>}
      {conflict ? (
        <div className="space-y-3">
          <div className="flex gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>{conflict.message}.</p>
          </div>
          {conflict.remaining.length > 0 && (
            <>
              <p className="text-sm text-ink-muted">In the queue — their tokens are cancelled and reception is alerted to arrange another doctor:</p>
              <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm">
                {conflict.remaining.map((t) => (
                  <li key={t.id} className="flex justify-between px-3 py-2">
                    <span>
                      <span className="font-semibold tabular-nums">#{t.tokenNo}</span> {t.patientName}
                    </span>
                    <span className="text-ink-muted">{t.status.toLowerCase().replace('_', ' ')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {conflict.pendingResults.length > 0 && (
            <>
              <p className="text-sm text-ink-muted">
                Waiting for test results —{' '}
                {conflict.reassignTo ? (
                  <>
                    they will be handed to <span className="font-medium text-ink">{conflict.reassignTo.fullName}</span> and told on WhatsApp who will see them:
                  </>
                ) : (
                  'no other doctor is on duty; the nurse in charge will be alerted:'
                )}
              </p>
              <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm">
                {conflict.pendingResults.map((o) => (
                  <li key={o.id} className="flex justify-between gap-3 px-3 py-2">
                    <span className="truncate">{o.patientName}</span>
                    <span className="shrink-0 text-ink-muted">
                      {o.testName} · {LAB_STATUS_LABELS[o.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <p className="text-sm text-ink-muted">This marks {session.doctor.fullName} as having left. The TV screen and reception board update immediately.</p>
      )}
    </Dialog>
  );
}
