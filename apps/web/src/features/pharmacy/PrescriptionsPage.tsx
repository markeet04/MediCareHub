import { Pill } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PRESCRIPTION_STATUS_LABELS, type PrescriptionStatus, type PrescriptionView } from '@hp/shared';
import { useDispense, useMedicines, usePrescriptions } from '@/api/clinical';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, InlineError, Input, PageHeader, PageSpinner, Pagination, Segmented, StatCard, type Tone } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatPhone, timeAgo } from '@/lib/format';

const TONE: Record<PrescriptionStatus, Tone> = { ISSUED: 'warning', PARTIAL: 'info', DISPENSED: 'success' };

type Filter = PrescriptionStatus | 'all';

/** Pain point 9: prescriptions arrive here as the doctor writes them; dispensing decrements stock. */
export function PrescriptionsPage() {
  const user = useUser();
  const [filter, setFilter] = useState<Filter>('ISSUED');
  const [page, setPage] = useState(1);
  const [dispensing, setDispensing] = useState<PrescriptionView | null>(null);
  const list = usePrescriptions({ page, pageSize: 20, status: filter === 'all' ? undefined : filter });

  return (
    <>
      <PageHeader title={`Welcome back, ${user.fullName}`} description="Prescriptions from the doctors, checked against live stock" />
      <PharmacyKpis />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'ISSUED', label: 'To dispense' },
          { value: 'PARTIAL', label: 'Partly dispensed' },
          { value: 'DISPENSED', label: 'Dispensed' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card>
        {list.isPending ? (
          <PageSpinner />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <EmptyState icon={<Pill className="size-6" />} title="No prescriptions here" />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {list.data.items.map((rx) => (
                <li key={rx.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{rx.patient.fullName}</p>
                      <p className="text-xs text-ink-muted">
                        {formatPhone(rx.patient.phone)} · {rx.doctor.fullName} · {timeAgo(rx.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={TONE[rx.status]}>{PRESCRIPTION_STATUS_LABELS[rx.status]}</Badge>
                      {rx.status !== 'DISPENSED' && can(user.role, 'dispense') && (
                        <Button size="sm" onClick={() => setDispensing(rx)}>
                          Dispense
                        </Button>
                      )}
                    </div>
                  </div>
                  <ul className="grid gap-1 text-sm sm:grid-cols-2">
                    {rx.items.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted px-3 py-1.5">
                        <span className="min-w-0 truncate">
                          {i.medicineName} × {i.quantity} <span className="text-ink-muted">— {i.dose}</span>
                        </span>
                        {!i.inStockAtPrescribing ? (
                          <Badge tone="neutral">Buy outside</Badge>
                        ) : i.dispensedQty >= i.quantity ? (
                          <Badge tone="success">Given</Badge>
                        ) : i.dispensedQty > 0 ? (
                          <Badge tone="info">
                            {i.dispensedQty}/{i.quantity}
                          </Badge>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {rx.notes && <p className="text-xs text-ink-muted">Note: {rx.notes}</p>}
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={20} total={list.data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <DispenseDialog rx={dispensing} onClose={() => setDispensing(null)} />
    </>
  );
}

function PharmacyKpis() {
  const issued = usePrescriptions({ status: 'ISSUED', pageSize: 1 });
  const partial = usePrescriptions({ status: 'PARTIAL', pageSize: 1 });
  const low = useMedicines({ lowStock: true });
  const out = low.data?.filter((m) => m.stock === 0).length ?? 0;
  return (
    <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard solid label="To Dispense" value={issued.data?.total ?? '—'} hint="New prescriptions" icon={<i className="bi bi-prescription2 text-2xl" />} />
      <StatCard label="Partly Dispensed" value={partial.data?.total ?? '—'} hint="Waiting for the rest" icon={<i className="bi bi-hourglass-split text-2xl" />} />
      <StatCard label="Running Low" value={low.data ? low.data.length - out : '—'} tone="warning" hint="At or below reorder level" icon={<i className="bi bi-exclamation-triangle text-2xl" />} />
      <StatCard label="Out of Stock" value={low.data ? out : '—'} tone="danger" hint="Doctors see alternatives" icon={<i className="bi bi-x-octagon text-2xl" />} />
    </div>
  );
}

function DispenseDialog({ rx, onClose }: { rx: PrescriptionView | null; onClose: () => void }) {
  const dispense = useDispense();
  const [qty, setQty] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const items = rx?.items.filter((i) => i.medicineId && i.inStockAtPrescribing && i.dispensedQty < i.quantity) ?? [];

  useEffect(() => {
    if (rx) {
      setError(null);
      setQty(
        Object.fromEntries(
          rx.items.filter((i) => i.medicineId && i.inStockAtPrescribing).map((i) => [i.id, Math.max(0, Math.min(i.quantity - i.dispensedQty, i.currentStock ?? 0))]),
        ),
      );
    }
  }, [rx]);

  const submit = () =>
    rx &&
    dispense.mutate(
      { id: rx.id, items: items.map((i) => ({ itemId: i.id, quantity: qty[i.id] ?? 0 })).filter((i) => i.quantity > 0) },
      {
        onSuccess: (r) => {
          toast.success(r.status === 'DISPENSED' ? 'Fully dispensed' : 'Partly dispensed', { description: r.patient.fullName });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!rx}
      onClose={onClose}
      title={rx ? `Dispense — ${rx.patient.fullName}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={dispense.isPending} disabled={!items.some((i) => (qty[i.id] ?? 0) > 0)}>
            Dispense
          </Button>
        </>
      }
    >
      {error && <InlineError>{error}</InlineError>}
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing left to dispense from the hospital pharmacy.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{i.medicineName}</p>
                <p className="text-xs text-ink-muted">
                  {i.quantity - i.dispensedQty} to give · {i.currentStock ?? 0} in stock
                </p>
              </div>
              <Input
                type="number"
                className="w-24"
                min={0}
                max={Math.min(i.quantity - i.dispensedQty, i.currentStock ?? 0)}
                value={qty[i.id] ?? 0}
                onChange={(e) => setQty((q) => ({ ...q, [i.id]: Math.max(0, Number(e.target.value)) }))}
                aria-label={`Quantity of ${i.medicineName}`}
              />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
