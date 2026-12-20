import { FlaskConical, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { LabOrderQuery, LabOrderView } from '@hp/shared';
import { useLabAction, useLabOrders, useSubmitResult } from '@/api/clinical';
import { useUser } from '@/auth/AuthProvider';
import { Button, Card, Dialog, EmptyState, ErrorState, Field, InlineError, PageHeader, PageSpinner, Pagination, Segmented, StatCard, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatPhone, timeAgo } from '@/lib/format';
import { LabStatusBadge, ReportFileButton } from './components';

type Filter = 'available' | 'mine' | 'REPORT_READY' | 'all';

const MAX_FILE = 10 * 1024 * 1024;

const QUERY: Record<Filter, LabOrderQuery> = {
  available: { open: true, unclaimed: true },
  mine: { open: true, claimedByMe: true },
  REPORT_READY: { status: 'REPORT_READY' },
  all: {},
};

/**
 * Lab technician's worklist, as in the Blazor lab portal: take a test from the
 * available ones, collect the sample, then upload the report (the patient gets it on WhatsApp).
 */
export function LabWorklistPage() {
  const user = useUser();
  const [filter, setFilter] = useState<Filter>('available');
  const [page, setPage] = useState(1);
  const [entering, setEntering] = useState<LabOrderView | null>(null);
  const orders = useLabOrders({ page, pageSize: 25, ...QUERY[filter] });
  const action = useLabAction();
  const busy = (o: LabOrderView) => action.isPending && action.variables?.id === o.id;

  const run = (o: LabOrderView, a: 'claim' | 'collect-sample', done: string) =>
    action.mutate({ id: o.id, action: a }, { onSuccess: () => toast.success(`${done} — ${o.patient.fullName}`), onError: (e) => toast.error(errorMessage(e)) });
  const collect = (o: LabOrderView) => run(o, 'collect-sample', 'Sample collected');

  return (
    <>
      <PageHeader title={`Welcome back, ${user.fullName}`} description="Monitor and manage your lab operations" />
      <LabKpis />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'available', label: 'Available tests' },
          { value: 'mine', label: 'My tests' },
          { value: 'REPORT_READY', label: 'Reported' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card>
        {orders.isPending ? (
          <PageSpinner />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : orders.data.items.length === 0 ? (
          <EmptyState icon={<FlaskConical className="size-6" />} title="Nothing here" />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {orders.data.items.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="font-medium">
                      {o.testName} <span className="text-ink-muted">· {o.patient.fullName}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      {formatPhone(o.patient.phone)} · {o.orderedBy.fullName} · {timeAgo(o.createdAt)}
                      {o.notes ? ` · “${o.notes}”` : ''}
                    </p>
                    {o.claimedBy && (
                      <p className="text-xs text-ink-muted">
                        <i className="bi bi-person-check me-1" />
                        {o.claimedBy.id === user.id ? 'Taken by you' : `Taken by ${o.claimedBy.fullName}`}
                      </p>
                    )}
                  </div>
                  <LabStatusBadge status={o.status} />
                  <div className="flex flex-wrap gap-2">
                    {!o.claimedBy && (o.status === 'ORDERED' || o.status === 'SAMPLE_COLLECTED') && (
                      <Button size="sm" variant="secondary" icon={<i className="bi bi-hand-index" />} loading={busy(o)} onClick={() => run(o, 'claim', 'Test taken')}>
                        Take this test
                      </Button>
                    )}
                    {o.status === 'ORDERED' && (
                      <Button size="sm" variant="secondary" loading={busy(o)} onClick={() => collect(o)}>
                        Sample collected
                      </Button>
                    )}
                    {(o.status === 'ORDERED' || o.status === 'SAMPLE_COLLECTED') && (
                      <Button size="sm" icon={<Upload className="size-3.5" />} onClick={() => setEntering(o)}>
                        Enter result
                      </Button>
                    )}
                    <ReportFileButton order={o} />
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={25} total={orders.data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <ResultDialog order={entering} onClose={() => setEntering(null)} />
    </>
  );
}

/** KPI row from the Blazor lab dashboard (Pending Tests, Completed Tests). */
function LabKpis() {
  const available = useLabOrders({ ...QUERY.available, pageSize: 1 });
  const mine = useLabOrders({ ...QUERY.mine, pageSize: 1 });
  const reported = useLabOrders({ status: 'REPORT_READY', pageSize: 1 });
  const reviewed = useLabOrders({ status: 'REVIEWED', pageSize: 1 });
  return (
    <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard solid label="Pending Tests" value={available.data?.total ?? '—'} hint="Not taken by anyone yet" icon={<i className="bi bi-hourglass-split text-2xl" />} />
      <StatCard label="My Tests" value={mine.data?.total ?? '—'} hint="Taken by you, result to enter" icon={<i className="bi bi-person-check text-2xl" />} />
      <StatCard label="Awaiting Review" value={reported.data?.total ?? '—'} tone="warning" hint="Reported, doctor to review" icon={<i className="bi bi-eye text-2xl" />} />
      <StatCard label="Completed Tests" value={reviewed.data?.total ?? '—'} tone="success" hint="Reviewed by the doctor" icon={<i className="bi bi-check-circle text-2xl" />} />
    </div>
  );
}

function ResultDialog({ order, onClose }: { order: LabOrderView | null; onClose: () => void }) {
  const submit = useSubmitResult();
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (order) {
      setText('');
      setFile(null);
      setError(null);
    }
  }, [order]);

  const pick = (f: File | null) => {
    if (f && f.size > MAX_FILE) return setError('The file must be 10 MB or smaller');
    setError(null);
    setFile(f);
  };

  const send = () =>
    order &&
    submit.mutate(
      { id: order.id, resultText: text.trim() || undefined, file },
      {
        onSuccess: () => {
          toast.success('Result uploaded', { description: `${order.patient.fullName} has been sent the report link on WhatsApp.` });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!order}
      onClose={onClose}
      title={order ? `${order.testName} — ${order.patient.fullName}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} loading={submit.isPending} disabled={!text.trim() && !file}>
            Upload & notify patient
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Result summary">{(p) => <Textarea {...p} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Hb 11.2 g/dL (low-normal)" />}</Field>
        <Field label="Report file" hint="PDF, JPG or PNG, up to 10 MB">
          {(p) => (
            <input
              {...p}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:text-primary-ink"
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
