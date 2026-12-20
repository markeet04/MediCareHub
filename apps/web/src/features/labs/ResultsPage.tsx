import { CheckCheck, TestTubeDiagonal } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { LabOrderView } from '@hp/shared';
import { useLabAction, useLabOrders } from '@/api/clinical';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageSpinner, Pagination, Segmented } from '@/components/ui';
import { FollowUpDialog } from '@/features/clinical/FollowUpDialog';
import { errorMessage } from '@/lib/api-client';
import { formatPhone, timeAgo } from '@/lib/format';
import { LabStatusBadge, ReportFileButton } from './components';
import { OnDutyCard } from './OnDutyCard';

type Filter = 'open' | 'ready' | 'all';

/**
 * Pain point 1: the doctor's "waiting for results" list. Ready reports sit at
 * the top; if the doctor leaves, these are handed to the on-duty doctor.
 * Nurses and managers see every open order (to spot patients left without a doctor).
 */
export function ResultsPage() {
  const user = useUser();
  const isDoctor = user.role === 'DOCTOR';
  const [filter, setFilter] = useState<Filter>('open');
  const [page, setPage] = useState(1);
  const orders = useLabOrders({
    page,
    pageSize: 20,
    mine: isDoctor || undefined,
    open: filter === 'open' || undefined,
    status: filter === 'ready' ? 'REPORT_READY' : undefined,
  });

  return (
    <>
      <PageHeader
        title={isDoctor ? 'Lab Orders' : 'Pending test results'}
        description={
          isDoctor
            ? 'Patients you ordered tests for. If you leave, they are handed to the on-duty doctor and told on WhatsApp.'
            : 'All open lab orders across the hospital, with the doctor responsible for each.'
        }
      />
      {!isDoctor && can(user.role, 'setOnDuty') && <OnDutyCard />}
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'open', label: 'Waiting' },
          { value: 'ready', label: 'Report ready' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card>
        {orders.isPending ? (
          <PageSpinner />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : orders.data.items.length === 0 ? (
          <EmptyState icon={<TestTubeDiagonal className="size-6" />} title="No patients waiting for results" />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {orders.data.items.map((o) => (
                <ResultRow key={o.id} order={o} canReview={isDoctor ? o.assignedDoctor.id === user.id : user.role === 'ADMIN'} showDoctor={!isDoctor} />
              ))}
            </ul>
            <Pagination page={page} pageSize={20} total={orders.data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function ResultRow({ order: o, canReview, showDoctor }: { order: LabOrderView; canReview: boolean; showDoctor: boolean }) {
  const action = useLabAction();
  const [followUp, setFollowUp] = useState(false);
  const review = () =>
    action.mutate(
      { id: o.id, action: 'review' },
      { onSuccess: () => toast.success(`Reviewed ${o.testName} for ${o.patient.fullName}`), onError: (e) => toast.error(errorMessage(e)) },
    );

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {o.patient.fullName} <span className="text-ink-muted">· {o.testName}</span>
          </p>
          <p className="text-xs text-ink-muted">
            {formatPhone(o.patient.phone)} · ordered {timeAgo(o.createdAt)} by {o.orderedBy.fullName}
            {showDoctor && ` · with ${o.assignedDoctor.fullName}`}
          </p>
          {o.reassignedFrom && (
            <Badge tone="info" className="mt-1">
              Handed over from {o.reassignedFrom.fullName}
            </Badge>
          )}
        </div>
        <LabStatusBadge status={o.status} />
      </div>
      {(o.resultText || o.hasReportFile) && (
        <div className="rounded-lg bg-surface-muted p-3 text-sm">
          {o.resultText && <p className="whitespace-pre-wrap">{o.resultText}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ReportFileButton order={o} />
            {o.reportReadyAt && <span className="text-xs text-ink-muted">Report ready {timeAgo(o.reportReadyAt)} — the patient has the link on WhatsApp</span>}
          </div>
        </div>
      )}
      {canReview && o.status !== 'CANCELLED' && (
        <div className="flex flex-wrap gap-2">
          {o.status === 'REPORT_READY' && (
            <Button size="sm" icon={<CheckCheck className="size-4" />} loading={action.isPending} onClick={review}>
              Mark reviewed
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setFollowUp(true)}>
            Book follow-up
          </Button>
        </div>
      )}
      <FollowUpDialog open={followUp} onClose={() => setFollowUp(false)} doctorId={o.assignedDoctor.id} patient={o.patient} />
    </li>
  );
}
