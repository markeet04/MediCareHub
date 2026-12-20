import { Banknote, FlaskConical, MessageCircle, MessageCircleOff, MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { BOOKING_CHANNEL_LABELS, type SessionView, type TokenView } from '@hp/shared';
import { useCollectFee } from '@/api/clinical';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, EmptyState } from '@/components/ui';
import { FollowUpDialog } from '@/features/clinical/FollowUpDialog';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMinutes, formatPhone, formatTime } from '@/lib/format';
import { useQueueActions } from '../useQueueActions';
import { TokenStatusBadge } from './StatusBadges';

interface Props {
  session: SessionView;
  tokens: TokenView[];
  emptyText?: string;
}

/** The queue for one clinic, with the actions the current role is allowed to take. */
export function TokenList({ session, tokens, emptyText = 'No patients here yet.' }: Props) {
  if (tokens.length === 0) return <EmptyState title={emptyText} />;
  return (
    <ul className="divide-y divide-border">
      {tokens.map((t) => (
        <TokenRow key={t.id} session={session} token={t} />
      ))}
    </ul>
  );
}

function TokenRow({ session, token: t }: { session: SessionView; token: TokenView }) {
  const user = useUser();
  const { act, pendingTokenId } = useQueueActions();
  const collectFee = useCollectFee();
  const [rescheduling, setRescheduling] = useState(false);
  const busy = pendingTokenId === t.id;
  const active = session.status === 'ACTIVE';
  const ownClinic = user.role !== 'DOCTOR' || session.doctor.id === user.id;
  const finished = t.status === 'DONE' || t.status === 'NO_SHOW' || t.status === 'CANCELLED';

  return (
    <li className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3', t.status === 'IN_CONSULT' && 'bg-success-soft/50', finished && 'opacity-70')}>
      <div className="flex w-14 shrink-0 items-center justify-center rounded-xl border border-border bg-surface py-1.5">
        <span className="text-xl font-bold tabular-nums text-ink">#{t.tokenNo}</span>
      </div>

      <div className="min-w-0 flex-1 basis-48">
        <p className="flex items-center gap-1.5 truncate font-medium text-ink">
          {t.patient.fullName}
          {t.patient.whatsappOptIn ? (
            <MessageCircle className="size-3.5 shrink-0 text-success" aria-label="Receives WhatsApp updates" />
          ) : (
            <MessageCircleOff className="size-3.5 shrink-0 text-ink-subtle" aria-label="No WhatsApp consent" />
          )}
        </p>
        <p className="truncate text-xs text-ink-muted">
          {formatPhone(t.patient.phone)} · {BOOKING_CHANNEL_LABELS[t.channel]}
          {t.reason ? ` · ${t.reason}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
          <FeeBadge token={t} />
          {t.pendingResults > 0 && (
            <Badge tone="info" icon={<FlaskConical className="size-3" />}>
              {t.pendingResults} result(s) pending
            </Badge>
          )}
        </div>
      </div>

      <div className="flex min-w-36 flex-col items-start gap-1">
        <TokenStatusBadge status={t.status} />
        <span className="text-xs text-ink-muted">
          {t.status === 'BOOKED' || t.status === 'WAITING'
            ? t.ahead === 0
              ? 'Next in line'
              : `${t.ahead} ahead · ~${formatMinutes(t.etaMinutes)}`
            : t.status === 'DONE'
              ? `Seen ${formatTime(t.consultEndedAt)}`
              : t.status === 'IN_CONSULT'
                ? `Since ${formatTime(t.consultStartedAt)}`
                : t.status === 'CALLED'
                  ? `Called ${formatTime(t.calledAt)}`
                  : ''}
        </span>
      </div>

      {!finished && ownClinic && (
        <div className="flex flex-wrap gap-1.5">
          {!t.feeCollectedAt && !t.feeWaived && can(user.role, 'collectFee') && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Banknote className="size-3.5" />}
              loading={collectFee.isPending}
              onClick={() =>
                collectFee.mutate(
                  { tokenId: t.id },
                  { onSuccess: (r) => toast.success(`Fee Rs ${r.feeAmount?.toLocaleString('en-PK')} collected for #${r.tokenNo}`), onError: (e) => toast.error(errorMessage(e)) },
                )
              }
            >
              Collect fee
            </Button>
          )}
          {t.status === 'BOOKED' && can(user.role, 'checkIn') && (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => act(t, 'check-in')}>
              Check in
            </Button>
          )}
          {active && t.status === 'WAITING' && can(user.role, 'runQueue') && (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => act(t, 'call')}>
              Call
            </Button>
          )}
          {active && (t.status === 'CALLED' || t.status === 'WAITING') && can(user.role, 'runQueue') && (
            <Button size="sm" loading={busy} onClick={() => act(t, 'start')}>
              Start
            </Button>
          )}
          {t.status === 'IN_CONSULT' && can(user.role, 'runQueue') && (
            <Button size="sm" variant="success" loading={busy} onClick={() => act(t, 'complete')}>
              Done
            </Button>
          )}
          {(t.status === 'BOOKED' || t.status === 'WAITING' || t.status === 'CALLED') && (
            <TokenMenu
              token={t}
              canNoShow={can(user.role, 'noShow')}
              canCancel={can(user.role, 'cancelToken') && t.status !== 'CALLED'}
              onReschedule={can(user.role, 'reschedule') && t.status !== 'CALLED' ? () => setRescheduling(true) : undefined}
              onAct={act}
            />
          )}
        </div>
      )}
      <FollowUpDialog
        open={rescheduling}
        onClose={() => setRescheduling(false)}
        doctorId={session.doctor.id}
        patient={t.patient}
        rescheduleTokenId={t.id}
        excludeSessionId={session.id}
      />
    </li>
  );
}

function FeeBadge({ token: t }: { token: TokenView }) {
  if (t.feeWaived) return <Badge tone="success">Fee waived (delay)</Badge>;
  if (t.feeCollectedAt) return <Badge tone="neutral">Paid Rs {t.feeAmount?.toLocaleString('en-PK')}</Badge>;
  return null;
}

interface TokenMenuProps {
  token: TokenView;
  canNoShow: boolean;
  canCancel: boolean;
  onReschedule?: () => void;
  onAct: ReturnType<typeof useQueueActions>['act'];
}

function TokenMenu({ token, canNoShow, canCancel, onReschedule, onAct }: TokenMenuProps) {
  if (!canNoShow && !canCancel && !onReschedule) return null;
  return (
    <details className="relative">
      <summary className="list-none">
        <span className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2 text-ink-muted hover:bg-surface-muted" aria-label="More actions">
          <MoreHorizontal className="size-4" />
        </span>
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-pop">
        {onReschedule && (
          <button className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted" onClick={onReschedule}>
            Reschedule…
          </button>
        )}
        {canNoShow && (
          <button className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted" onClick={() => onAct(token, 'no-show')}>
            Mark no-show
          </button>
        )}
        {canCancel && (
          <button className="block w-full px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft" onClick={() => onAct(token, 'cancel')}>
            Cancel token
          </button>
        )}
      </div>
    </details>
  );
}
