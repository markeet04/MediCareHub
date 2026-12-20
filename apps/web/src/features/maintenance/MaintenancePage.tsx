import { Plus, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FAULT_CATEGORY_LABELS, FAULT_STATUS_LABELS, FaultCategory, type FaultStatus, type FaultTicketView } from '@hp/shared';
import { useFaultAction, useFaults, useReportFault } from '@/api/service';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Pagination, Segmented, Select, Textarea, type Tone } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { dueIn, formatMinutes, timeAgo } from '@/lib/format';

const TONE: Record<FaultStatus, Tone> = { OPEN: 'warning', IN_PROGRESS: 'info', FIXED: 'success' };
type Filter = 'open' | 'overdue' | 'fixed' | 'all';

/** Pain point 10: QR fault tickets with an SLA; the reporter is told on WhatsApp when it's fixed. */
export function MaintenancePage() {
  const user = useUser();
  const canFix = can(user.role, 'fixFaults');
  const [filter, setFilter] = useState<Filter>('open');
  const [page, setPage] = useState(1);
  const [reporting, setReporting] = useState(false);
  const [fixing, setFixing] = useState<FaultTicketView | null>(null);
  const faults = useFaults({
    page,
    pageSize: 25,
    open: filter === 'open' || undefined,
    overdue: filter === 'overdue' || undefined,
    status: filter === 'fixed' ? 'FIXED' : undefined,
  });
  const action = useFaultAction();

  return (
    <>
      <PageHeader
        title="Faults"
        description="Reported by patients and staff by scanning the QR in each ward and washroom."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setReporting(true)}>
            Report a fault
          </Button>
        }
      />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'open', label: 'Open' },
          { value: 'overdue', label: 'Overdue' },
          { value: 'fixed', label: 'Fixed' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card>
        {faults.isPending ? (
          <PageSpinner />
        ) : faults.isError ? (
          <ErrorState error={faults.error} onRetry={() => void faults.refetch()} />
        ) : faults.data.items.length === 0 ? (
          <EmptyState icon={<Wrench className="size-6" />} title="No faults here" />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {faults.data.items.map((f) => {
                const due = dueIn(f.dueAt);
                return (
                  <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-medium">
                        <span className="font-mono text-sm text-ink-muted">{f.ticketNo}</span> {FAULT_CATEGORY_LABELS[f.category]}
                        {f.location && <span className="text-ink-muted"> · {f.location.label}</span>}
                      </p>
                      <p className="text-xs text-ink-muted">
                        Reported {timeAgo(f.createdAt)}
                        {f.description ? ` · “${f.description}”` : ''}
                        {f.assignee ? ` · ${f.assignee.fullName}` : ''}
                      </p>
                      {f.status === 'FIXED' && (
                        <p className="text-xs text-success">
                          Fixed in {formatMinutes(f.minutesToFix)}
                          {f.fixNote ? ` — ${f.fixNote}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {f.escalatedAt && <Badge tone="danger">Escalated</Badge>}
                      {f.status !== 'FIXED' && <Badge tone={due.overdue ? 'danger' : 'neutral'}>{due.text}</Badge>}
                      <Badge tone={TONE[f.status]}>{FAULT_STATUS_LABELS[f.status]}</Badge>
                      {canFix && f.status === 'OPEN' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={action.isPending && action.variables?.id === f.id}
                          onClick={() => action.mutate({ id: f.id, action: 'start' }, { onError: (e) => toast.error(errorMessage(e)) })}
                        >
                          On my way
                        </Button>
                      )}
                      {canFix && f.status !== 'FIXED' && (
                        <Button size="sm" variant="success" onClick={() => setFixing(f)}>
                          Fixed
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={25} total={faults.data.total} onChange={setPage} />
          </>
        )}
      </Card>
      <FixDialog fault={fixing} onClose={() => setFixing(null)} />
      <ReportFaultDialog open={reporting} onClose={() => setReporting(false)} />
    </>
  );
}

function FixDialog({ fault, onClose }: { fault: FaultTicketView | null; onClose: () => void }) {
  const action = useFaultAction();
  const [note, setNote] = useState('');
  useEffect(() => setNote(''), [fault]);
  return (
    <Dialog
      open={!!fault}
      onClose={onClose}
      size="sm"
      title={fault ? `Close ${fault.ticketNo}` : ''}
      description={fault?.phone ? 'The person who reported it will get a WhatsApp message.' : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="success"
            loading={action.isPending}
            onClick={() =>
              fault &&
              action.mutate(
                { id: fault.id, action: 'fix', note: note.trim() || undefined },
                {
                  onSuccess: () => {
                    toast.success(`${fault.ticketNo} fixed`);
                    onClose();
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                },
              )
            }
          >
            Mark fixed
          </Button>
        </>
      }
    >
      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done? (optional)" aria-label="Fix note" />
    </Dialog>
  );
}

function ReportFaultDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const report = useReportFault();
  const [category, setCategory] = useState<FaultCategory>('WATER');
  const [description, setDescription] = useState('');
  const [where, setWhere] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCategory('WATER');
      setDescription('');
      setWhere('');
      setError(null);
    }
  }, [open]);

  const submit = () =>
    report.mutate(
      { category, description: [where.trim(), description.trim()].filter(Boolean).join(' — ') || undefined },
      {
        onSuccess: (r) => {
          toast.success(`Ticket ${r.ticketNo} raised`, { description: `Target: fixed within ${r.slaHours} hours.` });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Report a fault"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={report.isPending} disabled={!where.trim()}>
            Raise ticket
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="What’s wrong" required>
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as FaultCategory)}>
              {Object.values(FaultCategory).map((c) => (
                <option key={c} value={c}>
                  {FAULT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Where" required>
          {(p) => <Input {...p} value={where} onChange={(e) => setWhere(e.target.value)} placeholder="e.g. Gynae ward, washroom 2" />}
        </Field>
        <Field label="Details">{(p) => <Textarea {...p} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
