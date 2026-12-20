import { ArrowLeft, CheckCircle2, CircleDot, Flag, MessageSquareText, PlayCircle, Send, ShieldAlert, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import type { ComplaintDetail, ComplaintEventType } from '@hp/shared';
import { useDepartments, useUsers } from '@/api/admin';
import { useComplaint, useComplaintAction } from '@/api/complaints';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, Card, CardBody, CardHeader, Dialog, ErrorState, Field, KeyValue, PageHeader, PageSpinner, Select, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatDateTime, formatPhone, timeAgo } from '@/lib/format';
import { ComplaintStatusBadge, SlaBadge } from './ComplaintBadges';

export function ComplaintDetailPage() {
  const id = Number(useParams().id);
  const complaint = useComplaint(id);
  if (complaint.isPending) return <PageSpinner />;
  if (complaint.isError) return <ErrorState error={complaint.error} onRetry={() => void complaint.refetch()} />;
  return <Detail complaint={complaint.data} />;
}

const EVENT_ICONS: Record<ComplaintEventType, React.ReactNode> = {
  CREATED: <Flag className="size-3.5" />,
  ASSIGNED: <UserCheck className="size-3.5" />,
  STATUS_CHANGED: <PlayCircle className="size-3.5" />,
  NOTE: <MessageSquareText className="size-3.5" />,
  ESCALATED: <ShieldAlert className="size-3.5 text-danger" />,
  RESOLVED: <CheckCircle2 className="size-3.5 text-success" />,
};

const EVENT_LABELS: Record<ComplaintEventType, string> = {
  CREATED: 'Received',
  ASSIGNED: 'Assigned',
  STATUS_CHANGED: 'Status changed',
  NOTE: 'Note',
  ESCALATED: 'Escalated',
  RESOLVED: 'Resolved',
};

function Detail({ complaint: c }: { complaint: ComplaintDetail }) {
  const user = useUser();
  const action = useComplaintAction(c.id);
  const { data: departments } = useDepartments();
  const isManagement = can(user.role, 'management');
  const isHead = departments?.some((d) => d.id === c.department?.id && d.head?.id === user.id) ?? false;
  const canManage = isManagement || isHead || c.assignee?.id === user.id;
  const open = c.status !== 'RESOLVED';

  const [note, setNote] = useState('');
  const [resolving, setResolving] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const run = (a: Parameters<typeof action.mutate>[0], success: string, after?: () => void) =>
    action.mutate(a, {
      onSuccess: () => {
        toast.success(success);
        after?.();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });

  return (
    <>
      <PageHeader
        back={
          <Link to="/complaints" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Complaints
          </Link>
        }
        title={<span className="font-mono">{c.ticketNo}</span>}
        description={`Received ${formatDateTime(c.createdAt)}${c.location ? ` via QR at ${c.location.label}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ComplaintStatusBadge status={c.status} />
            <SlaBadge complaint={c} />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card>
            <CardBody>
              <p className="whitespace-pre-wrap text-lg leading-relaxed text-ink">{c.description}</p>
              {c.resolution && (
                <div className="mt-5 rounded-xl border border-success/30 bg-success-soft p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-success">Outcome sent to complainant</p>
                  <p className="mt-1 text-ink">{c.resolution}</p>
                </div>
              )}
            </CardBody>
            {canManage && open && (
              <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
                {c.status === 'OPEN' && (
                  <Button variant="secondary" icon={<PlayCircle className="size-4" />} loading={action.isPending} onClick={() => run({ kind: 'start' }, 'Marked as in progress')}>
                    Start investigation
                  </Button>
                )}
                <Button variant="success" icon={<CheckCircle2 className="size-4" />} onClick={() => setResolving(true)}>
                  Resolve
                </Button>
                {(isManagement || isHead) && (
                  <Button variant="ghost" icon={<UserCheck className="size-4" />} onClick={() => setAssigning(true)}>
                    Reassign
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Timeline" />
            <CardBody className="space-y-5">
              <ol className="space-y-4">
                {c.events.map((e) => (
                  <li key={e.id} className="flex gap-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-muted">{EVENT_ICONS[e.type] ?? <CircleDot className="size-3.5" />}</span>
                    <div className="min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{EVENT_LABELS[e.type]}</span>
                        {e.actor && <span className="text-ink-muted"> by {e.actor.fullName}</span>}
                        <span className="text-ink-subtle"> · {timeAgo(e.createdAt)}</span>
                      </p>
                      {e.note && <p className="mt-0.5 text-sm text-ink-muted">{e.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
              {canManage && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (note.trim().length >= 2) run({ kind: 'notes', body: { note: note.trim() } }, 'Note added', () => setNote(''));
                  }}
                >
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note (not sent to the complainant)" className="min-h-10" rows={1} aria-label="Internal note" />
                  <Button type="submit" variant="secondary" icon={<Send className="size-4" />} disabled={note.trim().length < 2} loading={action.isPending}>
                    Add
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Details" />
          <CardBody>
            <dl className="grid gap-4">
              <KeyValue label="Department">{c.department?.name ?? <span className="text-warning">Not assigned</span>}</KeyValue>
              <KeyValue label="Assignee">{c.assignee?.fullName ?? '—'}</KeyValue>
              <KeyValue label="Deadline">{formatDateTime(c.dueAt)}</KeyValue>
              {c.escalatedAt && <KeyValue label="Escalated">{formatDateTime(c.escalatedAt)}</KeyValue>}
              <KeyValue label="Staff named">{c.staffNamed ?? '—'}</KeyValue>
              <KeyValue label="Complainant mobile">{c.phone ? formatPhone(c.phone) : 'Anonymous'}</KeyValue>
            </dl>
          </CardBody>
        </Card>
      </div>

      <ResolveDialog
        open={resolving}
        onClose={() => setResolving(false)}
        hasPhone={!!c.phone}
        loading={action.isPending}
        onResolve={(resolution) => run({ kind: 'resolve', body: { resolution } }, 'Complaint resolved', () => setResolving(false))}
      />
      <AssignDialog
        open={assigning}
        onClose={() => setAssigning(false)}
        complaint={c}
        canPickPerson={isManagement}
        loading={action.isPending}
        onAssign={(body) => run({ kind: 'assign', body }, 'Complaint reassigned', () => setAssigning(false))}
      />
    </>
  );
}

function ResolveDialog({ open, onClose, onResolve, hasPhone, loading }: { open: boolean; onClose: () => void; onResolve: (r: string) => void; hasPhone: boolean; loading: boolean }) {
  const [text, setText] = useState('');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Resolve complaint"
      description={hasPhone ? 'This outcome is sent to the complainant on WhatsApp — write it for them.' : 'The complainant left no number; the outcome is kept on record.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="success" disabled={text.trim().length < 5} loading={loading} onClick={() => onResolve(text.trim())}>
            Resolve
          </Button>
        </>
      }
    >
      <Field label="Outcome" required>
        {(p) => <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. The fan was replaced the same day. Thank you for telling us." autoFocus />}
      </Field>
    </Dialog>
  );
}

function AssignDialog({
  open,
  onClose,
  onAssign,
  complaint,
  canPickPerson,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onAssign: (b: { departmentId?: number; assigneeId?: number }) => void;
  complaint: ComplaintDetail;
  canPickPerson: boolean;
  loading: boolean;
}) {
  const { data: departments } = useDepartments();
  const users = useUsers({}, canPickPerson && open);
  const [departmentId, setDepartmentId] = useState<number | ''>(complaint.department?.id ?? '');
  const [assigneeId, setAssigneeId] = useState<number | ''>('');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Reassign complaint"
      description="Choosing a department assigns it to that department’s head unless you pick a person."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} disabled={!departmentId && !assigneeId} onClick={() => onAssign({ departmentId: departmentId || undefined, assigneeId: assigneeId || undefined })}>
            Reassign
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Department">
          {(p) => (
            <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Keep current</option>
              {departments?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.head ? `(head: ${d.head.fullName})` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {canPickPerson && (
          <Field label="Person" hint="Optional">
            {(p) => (
              <Select {...p} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Department head</option>
                {users.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} — {u.department?.name ?? u.role.toLowerCase()}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
