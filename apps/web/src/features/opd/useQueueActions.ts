import { toast } from 'sonner';
import { TOKEN_STATUS_LABELS, type TokenView } from '@hp/shared';
import { useArrive, useCallNext, useTokenAction, type TokenAction } from '@/api/opd';
import { errorMessage } from '@/lib/api-client';

const DONE_MESSAGES: Record<TokenAction, (t: TokenView) => string> = {
  'check-in': (t) => `Token #${t.tokenNo} checked in`,
  call: (t) => `Called #${t.tokenNo} — ${t.patient.fullName}`,
  start: (t) => `#${t.tokenNo} is with the doctor`,
  complete: (t) => `#${t.tokenNo} done`,
  'no-show': (t) => `#${t.tokenNo} marked as no-show`,
  cancel: (t) => `#${t.tokenNo} cancelled`,
};

/** Queue mutations with consistent success/error toasts. */
export function useQueueActions() {
  const tokenAction = useTokenAction();
  const callNext = useCallNext();
  const arrive = useArrive();

  return {
    act: (token: TokenView, action: TokenAction) =>
      tokenAction.mutate(
        { tokenId: token.id, action },
        {
          onSuccess: (t) => toast.success(DONE_MESSAGES[action](t), { description: action === 'call' ? 'WhatsApp “your turn” message sent' : TOKEN_STATUS_LABELS[t.status] }),
          onError: (err) => toast.error(errorMessage(err)),
        },
      ),
    pendingTokenId: tokenAction.isPending ? tokenAction.variables?.tokenId : undefined,

    callNext: (sessionId: number) =>
      callNext.mutate(sessionId, {
        onSuccess: (t) => toast.success(`Calling #${t.tokenNo} — ${t.patient.fullName}`, { description: 'WhatsApp “your turn” message sent' }),
        onError: (err) => toast.error(errorMessage(err)),
      }),
    callingNext: callNext.isPending,

    arrive: (sessionId: number) =>
      arrive.mutate(sessionId, {
        onSuccess: (s) =>
          toast.success('Checked in — the clinic is open', {
            description: s.lateNotifiedAt ? 'Patients who were told about the delay are being messaged now.' : 'Waiting patients will be messaged as their turn approaches.',
          }),
        onError: (err) => toast.error(errorMessage(err)),
      }),
    arriving: arrive.isPending,
  };
}
