import { IdCard } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useParams } from 'react-router';
import { usePublicPass } from '@/api/service';
import { PublicShell, PublicState } from '@/components/PublicShell';
import { Badge } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

/** /p/:code — the visitor's pass; the guard scans this QR at the gate (pain point 5). */
export function PublicPassPage() {
  const code = useParams().code ?? '';
  const pass = usePublicPass(code);
  const p = pass.data;
  const expired = p && new Date(p.validUntil).getTime() < Date.now();
  const valid = p && p.status === 'ACTIVE' && !expired;

  return (
    <PublicShell
      hospital={p?.hospitalName}
      badge={
        <>
          <IdCard className="size-4" /> Visitor pass
        </>
      }
    >
      {!p ? (
        <PublicState loading={pass.isPending} missing="This pass is not valid. Please ask the ward nurse for a new one." />
      ) : (
        <div className="space-y-5 text-center">
          <div>
            <h1 className="text-2xl font-semibold">{p.visitorName}</h1>
            <p className="text-sm text-ink-muted">
              Visiting {p.patientName} · {p.department}, {p.ward}
            </p>
          </div>
          <div className={valid ? 'mx-auto w-fit rounded-2xl bg-white p-4' : 'mx-auto w-fit rounded-2xl bg-white p-4 opacity-30'}>
            <QRCodeSVG value={window.location.href} size={220} level="M" />
          </div>
          <p className="font-mono text-2xl font-bold tracking-[0.3em]">{p.code}</p>
          {valid ? (
            <Badge tone="success">Valid until {formatDateTime(p.validUntil)}</Badge>
          ) : (
            <Badge tone="danger">{p.status === 'REVOKED' ? 'This pass has been cancelled' : 'This pass has expired'}</Badge>
          )}
          {p.visitingHours && <p className="text-sm text-ink-muted">Visiting hours: {p.visitingHours}</p>}
          <p className="text-xs text-ink-subtle">Show this screen at the gate. The pass is for you only — the guard checks the name.</p>
        </div>
      )}
    </PublicShell>
  );
}
