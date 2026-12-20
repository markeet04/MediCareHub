import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { HEALTH_CARD_LABELS, type EligibilityStatus, type PatientView } from '@hp/shared';
import { useCheckEligibility } from '@/api/service';
import { Badge, Button, type Tone } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const TONE: Record<EligibilityStatus, Tone> = { ELIGIBLE: 'success', NOT_ELIGIBLE: 'danger', UNKNOWN: 'neutral' };
const TEXT: Record<EligibilityStatus, string> = { ELIGIBLE: 'eligible', NOT_ELIGIBLE: 'not eligible', UNKNOWN: 'not checked' };

/** Pain point 7: health-card type with the result of the eligibility check, re-checkable. */
export function HealthCardStatus({ patient: p, canCheck }: { patient: PatientView; canCheck: boolean }) {
  const check = useCheckEligibility();
  if (p.healthCard === 'NONE') return <span className="text-ink-subtle">—</span>;
  return (
    <div className="flex items-center gap-1.5">
      <Badge tone={TONE[p.eligibility]} className="cursor-help">
        <span title={p.eligibilityNote ?? undefined}>
          {HEALTH_CARD_LABELS[p.healthCard]} · {TEXT[p.eligibility]}
        </span>
      </Badge>
      {canCheck && (
        <Button
          size="sm"
          variant="ghost"
          className="px-1.5"
          aria-label="Check eligibility again"
          loading={check.isPending}
          onClick={() =>
            check.mutate(p.id, {
              onSuccess: (r) => toast(r.eligibility === 'ELIGIBLE' ? 'Eligible' : r.eligibility === 'NOT_ELIGIBLE' ? 'Not eligible' : 'Could not confirm', { description: r.eligibilityNote ?? undefined }),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        >
          {!check.isPending && <RefreshCw className="size-3.5" />}
        </Button>
      )}
    </div>
  );
}
