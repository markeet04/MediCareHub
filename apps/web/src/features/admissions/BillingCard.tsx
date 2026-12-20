import { CheckCircle2, ExternalLink, Plus, Send, Trash2, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BILL_ITEM_LABELS, BillItemCategory, PROCEDURE_TYPE_LABELS, ProcedureType, type AdmissionDetail, type ProcedureView } from '@hp/shared';
import { useDoctors } from '@/api/admin';
import { useUpdateAdmission } from '@/api/admissions';
import { useAddBillItem, useAddProcedure, useFinance, useLogAttendance, usePackages, useRemoveBillItem, useSendBill } from '@/api/inpatient';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, CardBody, CardHeader, Dialog, EmptyState, Field, InlineError, Input, PageSpinner, Select, Table, Td, Th, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

const rs = (n: number) => `Rs ${n.toLocaleString('en-PK')}`;

/**
 * Pain point 8: a package chosen up front, procedures with the consultant's
 * attendance logged (no attendance → no consultant fee), and an itemised bill
 * the family receives on WhatsApp.
 */
export function BillingCard({ admission: a }: { admission: AdmissionDetail }) {
  const user = useUser();
  const finance = useFinance(a.id);
  const packages = usePackages();
  const update = useUpdateAdmission();
  const attendance = useLogAttendance();
  const removeItem = useRemoveBillItem();
  const sendBill = useSendBill(a.id);
  const [addingProcedure, setAddingProcedure] = useState(false);
  const [addingItem, setAddingItem] = useState(false);
  const billing = can(user.role, 'billing');
  const finalized = finance.data?.bill?.status === 'FINALIZED';
  const editable = billing && !finalized;
  const onError = (e: unknown) => toast.error(errorMessage(e));

  if (finance.isPending) return <PageSpinner />;
  const { procedures, bill } = finance.data ?? { procedures: [], bill: null };

  return (
    <Card>
      <CardHeader
        title="Package & bill"
        description={bill ? `${bill.items.length} item(s) · total ${rs(bill.total)}` : 'No charges yet'}
        actions={
          bill && (
            <a href={bill.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary-ink hover:underline">
              Patient view <ExternalLink className="size-3.5" />
            </a>
          )
        }
      />
      <CardBody className="space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Package" className="min-w-64 flex-1">
            {(p) => (
              <Select
                {...p}
                disabled={!editable || update.isPending}
                value={a.package?.id ?? ''}
                onChange={(e) =>
                  update.mutate(
                    { id: a.id, packageId: e.target.value ? Number(e.target.value) : null },
                    { onSuccess: () => toast.success('Package updated — the bill has been adjusted'), onError },
                  )
                }
              >
                <option value="">No package (itemised)</option>
                {packages.data?.map((pk) => (
                  <option key={pk.id} value={pk.id}>
                    {pk.name} — {rs(pk.price)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Procedures</h3>
            {a.status === 'ADMITTED' && can(user.role, 'procedures') && (
              <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setAddingProcedure(true)}>
                Add procedure
              </Button>
            )}
          </div>
          {procedures.length === 0 ? (
            <p className="text-sm text-ink-muted">None recorded.</p>
          ) : (
            <ul className="space-y-2">
              {procedures.map((pr) => (
                <ProcedureRow
                  key={pr.id}
                  procedure={pr}
                  canLog={can(user.role, 'procedures') || user.id === pr.consultant.id}
                  logging={attendance.isPending && attendance.variables === pr.id}
                  onLog={() => attendance.mutate(pr.id, { onSuccess: () => toast.success(`${pr.consultant.fullName} marked present`), onError })}
                />
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Bill</h3>
            {editable && (
              <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setAddingItem(true)}>
                Add charge
              </Button>
            )}
          </div>
          {!bill || bill.items.length === 0 ? (
            <EmptyState title="Nothing billed yet" className="py-6" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th className="text-right">Qty</Th>
                  <Th className="text-right">Amount</Th>
                  {editable && <Th />}
                </tr>
              </thead>
              <tbody>
                {bill.items.map((i) => (
                  <Tr key={i.id}>
                    <Td>
                      <p>{i.description}</p>
                      <p className="text-xs text-ink-muted">{BILL_ITEM_LABELS[i.category]}</p>
                    </Td>
                    <Td className="text-right tabular-nums">{i.quantity}</Td>
                    <Td className="text-right tabular-nums">{rs(i.amount)}</Td>
                    {editable && (
                      <Td className="text-right">
                        {i.category !== 'PACKAGE' && (
                          <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => removeItem.mutate(i.id, { onError })}>
                            <Trash2 className="size-4 text-danger" />
                          </Button>
                        )}
                      </Td>
                    )}
                  </Tr>
                ))}
                <Tr>
                  <Td className="font-semibold">Total</Td>
                  <Td />
                  <Td className="text-right font-semibold tabular-nums">{rs(bill.total)}</Td>
                  {editable && <Td />}
                </Tr>
              </tbody>
            </Table>
          )}
          {bill && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                {bill.sentAt ? `Sent to the family ${formatDateTime(bill.sentAt)}` : finalized ? `Finalised ${formatDateTime(bill.finalizedAt)}` : 'The bill is finalised and sent automatically at discharge.'}
              </p>
              {billing && bill.items.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Send className="size-4" />}
                  loading={sendBill.isPending}
                  onClick={() => sendBill.mutate(undefined, { onSuccess: () => toast.success('Itemised bill sent on WhatsApp'), onError })}
                >
                  {bill.sentAt ? 'Send again' : 'Finalise & send'}
                </Button>
              )}
            </div>
          )}
        </section>
      </CardBody>
      <ProcedureDialog admission={a} open={addingProcedure} onClose={() => setAddingProcedure(false)} />
      <BillItemDialog admissionId={a.id} procedures={procedures} open={addingItem} onClose={() => setAddingItem(false)} />
    </Card>
  );
}

function ProcedureRow({ procedure: p, canLog, logging, onLog }: { procedure: ProcedureView; canLog: boolean; logging: boolean; onLog: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium">
          {PROCEDURE_TYPE_LABELS[p.type]}
          {p.description ? ` — ${p.description}` : ''}
        </p>
        <p className="text-xs text-ink-muted">
          {p.consultant.fullName} · {formatDateTime(p.performedAt)}
        </p>
      </div>
      {p.attendanceLoggedAt ? (
        <Badge tone="success" icon={<CheckCircle2 className="size-3" />}>
          Consultant present{p.attendanceLoggedBy ? ` (logged by ${p.attendanceLoggedBy.fullName})` : ''}
        </Badge>
      ) : canLog ? (
        <Button size="sm" variant="secondary" icon={<UserCheck className="size-4" />} loading={logging} onClick={onLog}>
          Consultant was present
        </Button>
      ) : (
        <Badge tone="warning">Attendance not logged — no consultant fee</Badge>
      )}
      {p.feeBilled && <Badge tone="neutral">Fee billed</Badge>}
    </li>
  );
}

function ProcedureDialog({ admission: a, open, onClose }: { admission: AdmissionDetail; open: boolean; onClose: () => void }) {
  const add = useAddProcedure(a.id);
  const doctors = useDoctors(a.department.id);
  const [type, setType] = useState<ProcedureType>('NORMAL_DELIVERY');
  const [consultantId, setConsultantId] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setType('NORMAL_DELIVERY');
      setConsultantId('');
      setDescription('');
      setError(null);
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Record a procedure"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!consultantId}
            loading={add.isPending}
            onClick={() =>
              add.mutate(
                { type, consultantId: Number(consultantId), description: description.trim() || undefined },
                {
                  onSuccess: () => {
                    toast.success('Procedure recorded', { description: 'Log the consultant’s attendance so their fee can be billed.' });
                    onClose();
                  },
                  onError: (e) => setError(errorMessage(e)),
                },
              )
            }
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Procedure" required>
          {(p) => (
            <Select {...p} value={type} onChange={(e) => setType(e.target.value as ProcedureType)}>
              {Object.values(ProcedureType).map((t) => (
                <option key={t} value={t}>
                  {PROCEDURE_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Consultant" required>
          {(p) => (
            <Select {...p} value={consultantId} onChange={(e) => setConsultantId(e.target.value)}>
              <option value="">Select…</option>
              {doctors.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Notes">{(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

const ITEM_CATEGORIES = Object.values(BillItemCategory).filter((c) => c !== 'PACKAGE');

function BillItemDialog({ admissionId, procedures, open, onClose }: { admissionId: number; procedures: ProcedureView[]; open: boolean; onClose: () => void }) {
  const add = useAddBillItem(admissionId);
  const [category, setCategory] = useState<BillItemCategory>('MEDICINE');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [procedureId, setProcedureId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const billable = procedures.filter((p) => p.attendanceLoggedAt && !p.feeBilled);
  const isFee = category === 'CONSULTANT_FEE';

  useEffect(() => {
    if (open) {
      setCategory('MEDICINE');
      setDescription('');
      setQuantity(1);
      setUnitPrice(0);
      setProcedureId('');
      setError(null);
    }
  }, [open]);

  const ready = unitPrice > 0 && quantity > 0 && (isFee ? !!procedureId : description.trim().length >= 2);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add a charge"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!ready}
            loading={add.isPending}
            onClick={() =>
              add.mutate(
                { category, quantity, unitPrice, description: isFee ? undefined : description.trim(), procedureId: isFee ? Number(procedureId) : undefined },
                {
                  onSuccess: () => {
                    toast.success('Charge added');
                    onClose();
                  },
                  onError: (e) => setError(errorMessage(e)),
                },
              )
            }
          >
            Add
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <InlineError>{error}</InlineError>
          </div>
        )}
        <Field label="Type" required>
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as BillItemCategory)}>
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {BILL_ITEM_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {isFee ? (
          <Field label="For procedure" required hint={billable.length ? undefined : 'Only procedures with the consultant’s attendance logged can be billed.'}>
            {(p) => (
              <Select {...p} value={procedureId} onChange={(e) => setProcedureId(e.target.value)} disabled={!billable.length}>
                <option value="">Select…</option>
                {billable.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {PROCEDURE_TYPE_LABELS[pr.type]} — {pr.consultant.fullName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <Field label="Description" required>
            {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
        )}
        <Field label="Quantity" required>
          {(p) => <Input {...p} type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} />}
        </Field>
        <Field label="Unit price (Rs)" required>
          {(p) => <Input {...p} type="number" min={0} value={unitPrice || ''} onChange={(e) => setUnitPrice(Math.max(0, Number(e.target.value)))} />}
        </Field>
      </div>
    </Dialog>
  );
}
