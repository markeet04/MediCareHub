import { Receipt } from 'lucide-react';
import { useParams } from 'react-router';
import { BILL_ITEM_LABELS } from '@hp/shared';
import { usePublicBill } from '@/api/service';
import { PublicShell, PublicState } from '@/components/PublicShell';
import { KeyValue } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

const rs = (n: number) => `Rs ${n.toLocaleString('en-PK')}`;

/** /b/:token — the itemised bill sent to the family (pain point 8). */
export function PublicBillPage() {
  const token = useParams().token ?? '';
  const bill = usePublicBill(token);
  const b = bill.data;
  return (
    <PublicShell
      hospital={b?.hospitalName}
      badge={
        <>
          <Receipt className="size-4" /> Itemised bill
        </>
      }
    >
      {!b ? (
        <PublicState loading={bill.isPending} missing="This bill link is not valid. Please ask at the billing counter." />
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-semibold">{b.patientName}</h1>
            <p className="text-sm text-ink-muted">{b.ward}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <KeyValue label="Admitted">{formatDateTime(b.admittedAt)}</KeyValue>
            <KeyValue label="Discharged">{b.dischargedAt ? formatDateTime(b.dischargedAt) : 'Still admitted'}</KeyValue>
            {b.packageName && <KeyValue label="Package">{b.packageName}</KeyValue>}
          </dl>
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {b.items.map((i, n) => (
              <li key={n} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p>{i.description}</p>
                  <p className="text-xs text-ink-muted">
                    {BILL_ITEM_LABELS[i.category]}
                    {i.quantity > 1 ? ` · ${i.quantity} × ${rs(i.unitPrice)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 tabular-nums">{rs(i.amount)}</span>
              </li>
            ))}
            <li className="flex justify-between px-3 py-3 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{rs(b.total)}</span>
            </li>
          </ul>
          <p className="text-center text-xs text-ink-subtle">
            {b.finalizedAt ? `Final bill, ${formatDateTime(b.finalizedAt)}.` : 'Provisional — charges may still be added.'} Consultant fees are charged only when the consultant was present.
          </p>
        </div>
      )}
    </PublicShell>
  );
}
