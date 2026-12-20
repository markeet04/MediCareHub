import { DoorOpen } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { GateEventView } from '@hp/shared';
import { useGateDecision, useGateEvents } from '@/api/inpatient';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner, Pagination, Segmented } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { GateEventRow } from './components';

/** Exceptions the guard asked for. Every decision is recorded with the approver's name. */
export function GateApprovalsPage() {
  const [filter, setFilter] = useState<'pending' | 'history'>('pending');
  const [page, setPage] = useState(1);
  const events = useGateEvents({ page, pageSize: 20, pending: filter === 'pending' || undefined, exceptions: filter === 'history' || undefined });

  return (
    <>
      <PageHeader title="Gate approvals" description="Visitors the gate refused, where the guard asked for an exception." />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'pending', label: 'Waiting for a decision' },
          { value: 'history', label: 'All exceptions' },
        ]}
      />
      <Card>
        {events.isPending ? (
          <PageSpinner />
        ) : events.isError ? (
          <ErrorState error={events.error} onRetry={() => void events.refetch()} />
        ) : events.data.items.length === 0 ? (
          <EmptyState icon={<DoorOpen className="size-6" />} title={filter === 'pending' ? 'Nobody is waiting at the gate' : 'No exceptions yet'} />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {events.data.items.map((e) => (
                <GateEventRow key={e.id} event={e}>
                  {e.result === 'PENDING_APPROVAL' && <Decide event={e} />}
                </GateEventRow>
              ))}
            </ul>
            <Pagination page={page} pageSize={20} total={events.data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function Decide({ event }: { event: GateEventView }) {
  const decide = useGateDecision();
  const [note, setNote] = useState('');
  const go = (approve: boolean) =>
    decide.mutate(
      { id: event.id, approve, note: note.trim() || undefined },
      { onSuccess: () => toast.success(approve ? 'Approved — the guard can let them in' : 'Rejected'), onError: (e) => toast.error(errorMessage(e)) },
    );
  return (
    <div className="flex flex-wrap items-center gap-2 pt-2">
      <Input className="min-w-48 flex-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" />
      <Button variant="success" loading={decide.isPending && decide.variables?.approve} onClick={() => go(true)}>
        Approve
      </Button>
      <Button variant="danger" loading={decide.isPending && !decide.variables?.approve} onClick={() => go(false)}>
        Reject
      </Button>
    </div>
  );
}
