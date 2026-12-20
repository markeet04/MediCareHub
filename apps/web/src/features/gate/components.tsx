import type { ReactNode } from 'react';
import { GATE_RESULT_LABELS, type GateEventView, type GateResult } from '@hp/shared';
import { Badge, type Tone } from '@/components/ui';
import { formatTime, timeAgo } from '@/lib/format';

const TONE: Record<GateResult, Tone> = {
  ALLOWED: 'success',
  DENIED: 'danger',
  PENDING_APPROVAL: 'warning',
  EXCEPTION_APPROVED: 'success',
  EXCEPTION_REJECTED: 'danger',
};

export function GateResultBadge({ result }: { result: GateResult }) {
  return (
    <Badge tone={TONE[result]} live={result === 'PENDING_APPROVAL'}>
      {GATE_RESULT_LABELS[result]}
    </Badge>
  );
}

/** A QR on the pass encodes its public URL (…/p/CODE); guards may also type the code. */
export function normalizePassCode(raw: string): string {
  const fromUrl = raw.match(/\/p\/([A-Za-z0-9]+)/);
  return (fromUrl?.[1] ?? raw).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function GateEventRow({ event: e, children }: { event: GateEventView; children?: ReactNode }) {
  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            {e.pass ? (
              <>
                {e.pass.visitorName}
                {e.pass.relation && <span className="text-ink-muted"> ({e.pass.relation})</span>}
              </>
            ) : (
              'Unknown pass'
            )}{' '}
            <span className="text-xs font-normal text-ink-muted">
              {e.direction === 'IN' ? '→ in' : '← out'} · {formatTime(e.createdAt)} · {timeAgo(e.createdAt)}
            </span>
          </p>
          {e.admission && (
            <p className="text-xs text-ink-muted">
              Visiting {e.admission.patientName} · {e.admission.department}, {e.admission.ward}
            </p>
          )}
        </div>
        <GateResultBadge result={e.result} />
      </div>
      <p className="text-sm text-ink-muted">{e.ruleText}</p>
      {e.reason && <p className="text-sm">Guard’s reason: “{e.reason}”</p>}
      {e.approver && (
        <p className="text-xs text-ink-muted">
          Decided by {e.approver.fullName}
          {e.decidedAt ? ` at ${formatTime(e.decidedAt)}` : ''}
        </p>
      )}
      {children}
    </li>
  );
}
