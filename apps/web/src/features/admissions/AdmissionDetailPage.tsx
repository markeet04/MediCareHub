import { ArrowLeft, Baby, BellRing, HeartPulse, LogOut, PenLine, Pill, Scissors, Stethoscope } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ATTENDANT_UPDATE_LABELS, type AdmissionDetail, type AttendantUpdateType } from '@hp/shared';
import { useAdmission, useDischarge, useSendAttendantUpdate } from '@/api/admissions';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Dialog, ErrorState, Field, Input, KeyValue, PageHeader, PageSpinner, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatDateTime, formatPhone } from '@/lib/format';
import { ClinicalActions } from '@/features/clinical/ClinicalActions';
import { BillingCard } from './BillingCard';
import { ClaimCard } from './ClaimCard';
import { UpdateTimeline } from './components';
import { VisitorPassesCard } from './VisitorPassesCard';

interface QuickAction {
  type: AttendantUpdateType;
  icon: ReactNode;
  /** What the nurse must fill in before sending, if anything. */
  input?: { field: 'detail' | 'place'; label: string; placeholder: string; required: boolean; multiline?: boolean };
}

const ACTIONS: QuickAction[] = [
  { type: 'IN_THEATRE', icon: <Scissors className="size-6" /> },
  { type: 'OUT_OF_THEATRE', icon: <HeartPulse className="size-6" /> },
  { type: 'DELIVERED', icon: <Baby className="size-6" />, input: { field: 'detail', label: 'Details (optional)', placeholder: 'Baby girl, 3.1 kg. Mother and baby are stable.', required: false } },
  { type: 'MEDICINE_NEEDED', icon: <Pill className="size-6" />, input: { field: 'detail', label: 'Medicine to buy', placeholder: 'Inj. Ceftriaxone 1g × 2', required: true } },
  { type: 'READY_FOR_DISCHARGE', icon: <Stethoscope className="size-6" />, input: { field: 'detail', label: 'Discharge time', placeholder: '4:00 PM today', required: true } },
  { type: 'CALL_ATTENDANT', icon: <BellRing className="size-6" />, input: { field: 'place', label: 'Where should they come?', placeholder: 'Gynae basement entrance', required: true } },
  { type: 'CUSTOM', icon: <PenLine className="size-6" />, input: { field: 'detail', label: 'Message', placeholder: 'Type the update…', required: true, multiline: true } },
];

export function AdmissionDetailPage() {
  const id = Number(useParams().id);
  const admission = useAdmission(id);
  if (admission.isPending) return <PageSpinner />;
  if (admission.isError) return <ErrorState error={admission.error} onRetry={() => void admission.refetch()} />;
  return <Detail admission={admission.data} />;
}

function Detail({ admission: a }: { admission: AdmissionDetail }) {
  const user = useUser();
  const send = useSendAttendantUpdate();
  const discharge = useDischarge();
  const [pending, setPending] = useState<QuickAction | null>(null);
  const [value, setValue] = useState('');
  const [confirmDischarge, setConfirmDischarge] = useState(false);
  const canUpdate = a.status === 'ADMITTED' && can(user.role, 'attendantUpdates');

  const dispatch = (action: QuickAction, input?: string) =>
    send.mutate(
      { id: a.id, type: action.type, ...(action.input && input ? { [action.input.field]: input } : {}) },
      {
        onSuccess: () => {
          toast.success(`“${ATTENDANT_UPDATE_LABELS[action.type]}” sent to ${a.attendant.name}`, {
            description: a.attendant.whatsappOptIn ? 'Delivered via WhatsApp' : 'Logged only — the attendant has not consented to WhatsApp',
          });
          setPending(null);
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );

  const tap = (action: QuickAction) => {
    if (action.input) {
      setValue(action.type === 'CALL_ATTENDANT' ? `${a.department.name} entrance` : '');
      setPending(action);
    } else dispatch(action);
  };

  return (
    <>
      <PageHeader
        back={
          <Link to="/admissions" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Admissions
          </Link>
        }
        title={a.patient.fullName}
        description={`${a.ward}${a.bed ? ` · Bed ${a.bed}` : ''} · ${a.department.name}`}
        actions={
          a.status === 'ADMITTED' && can(user.role, 'discharge') ? (
            <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={() => setConfirmDischarge(true)}>
              Discharge
            </Button>
          ) : (
            <Badge>Discharged {formatDateTime(a.dischargedAt)}</Badge>
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {canUpdate && (
            <Card>
              <CardHeader title="Send an update" description={`Goes to ${a.attendant.name} on WhatsApp with one tap.`} />
              <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {ACTIONS.map((action) => (
                  <button
                    key={action.type}
                    type="button"
                    disabled={send.isPending}
                    onClick={() => tap(action)}
                    className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-3 text-center font-medium text-ink transition hover:border-primary hover:bg-primary-soft active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="text-primary-ink">{action.icon}</span>
                    {ATTENDANT_UPDATE_LABELS[action.type]}
                  </button>
                ))}
              </CardBody>
            </Card>
          )}
          {a.status === 'ADMITTED' && user.role === 'DOCTOR' && (
            <Card>
              <CardHeader title="Clinical" description="Tests, prescriptions and referrals for this patient." />
              <CardBody>
                <ClinicalActions patient={a.patient} doctorId={user.id} admissionId={a.id} />
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Updates sent" />
            <CardBody>
              <UpdateTimeline updates={a.updates} />
            </CardBody>
          </Card>
          <BillingCard admission={a} />
          <VisitorPassesCard admission={a} />
        </div>

        <div className="space-y-6">
        <Card className="h-fit">
          <CardHeader title="Attendant" />
          <CardBody>
            <dl className="grid gap-4">
              <KeyValue label="Name">
                {a.attendant.name}
                {a.attendant.relation ? ` (${a.attendant.relation})` : ''}
              </KeyValue>
              <KeyValue label="Mobile">{formatPhone(a.attendant.phone)}</KeyValue>
              <KeyValue label="WhatsApp consent">{a.attendant.whatsappOptIn ? <Badge tone="success">Yes</Badge> : <Badge tone="warning">No — updates are logged only</Badge>}</KeyValue>
              <KeyValue label="Patient mobile">{formatPhone(a.patient.phone)}</KeyValue>
              <KeyValue label="Admitted">{formatDateTime(a.admittedAt)}</KeyValue>
            </dl>
          </CardBody>
        </Card>
        <ClaimCard admission={a} />
        </div>
      </div>

      <Dialog
        open={!!pending}
        onClose={() => setPending(null)}
        title={pending ? ATTENDANT_UPDATE_LABELS[pending.type] : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button loading={send.isPending} disabled={!!pending?.input?.required && !value.trim()} onClick={() => pending && dispatch(pending, value.trim())}>
              Send to attendant
            </Button>
          </>
        }
      >
        {pending?.input && (
          <Field label={pending.input.label} required={pending.input.required}>
            {(p) =>
              pending.input!.multiline ? (
                <Textarea {...p} value={value} onChange={(e) => setValue(e.target.value)} placeholder={pending.input!.placeholder} autoFocus />
              ) : (
                <Input {...p} value={value} onChange={(e) => setValue(e.target.value)} placeholder={pending.input!.placeholder} autoFocus />
              )
            }
          </Field>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmDischarge}
        onClose={() => setConfirmDischarge(false)}
        title="Discharge patient?"
        confirmLabel="Discharge"
        loading={discharge.isPending}
        onConfirm={() =>
          discharge.mutate(a.id, {
            onSuccess: () => {
              toast.success(`${a.patient.fullName} discharged`);
              setConfirmDischarge(false);
            },
            onError: (err) => toast.error(errorMessage(err)),
          })
        }
      >
        Attendant updates stop, visitor passes are revoked, and the itemised bill is finalised and sent to the family.
      </ConfirmDialog>
    </>
  );
}
