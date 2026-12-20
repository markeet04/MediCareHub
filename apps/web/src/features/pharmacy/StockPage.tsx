import { AlertTriangle, Pencil, Plus, Search, Warehouse } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { MedicineView, UpsertMedicineRequest } from '@hp/shared';
import { useMedicines, useSaveMedicine, useStockChange } from '@/api/clinical';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Segmented, Table, Td, Th, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

/** Stock levels; falling below the reorder level alerts the pharmacist and admin once. */
export function StockPage() {
  const user = useUser();
  const editable = can(user.role, 'manageStock');
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const meds = useMedicines({ search: term || undefined, lowStock: filter === 'low' || undefined });
  const [adjusting, setAdjusting] = useState<MedicineView | null>(null);
  const [editing, setEditing] = useState<MedicineView | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title="Pharmacy stock"
        description="Doctors see these numbers while prescribing."
        actions={
          editable && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              Add medicine
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'low', label: 'Low / out of stock' },
          ]}
        />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or generic" className="pl-9" aria-label="Search" />
        </div>
      </div>
      <Card>
        {meds.isPending ? (
          <PageSpinner />
        ) : meds.isError ? (
          <ErrorState error={meds.error} onRetry={() => void meds.refetch()} />
        ) : meds.data.length === 0 ? (
          <EmptyState icon={<Warehouse className="size-6" />} title="No medicines found" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Medicine</Th>
                <Th>Generic</Th>
                <Th className="text-right">Stock</Th>
                <Th className="text-right">Reorder at</Th>
                <Th className="text-right">Price</Th>
                {editable && <Th />}
              </tr>
            </thead>
            <tbody>
              {meds.data.map((m) => (
                <Tr key={m.id} className={m.isActive ? undefined : 'opacity-60'}>
                  <Td>
                    <p className="font-medium">
                      {m.name} {m.strength}
                    </p>
                    <p className="text-xs text-ink-muted">{m.form}</p>
                  </Td>
                  <Td className="text-ink-muted">{m.generic}</Td>
                  <Td className="text-right">
                    {m.stock === 0 ? (
                      <Badge tone="danger">Out of stock</Badge>
                    ) : m.lowStock ? (
                      <Badge tone="warning" icon={<AlertTriangle className="size-3" />}>
                        {m.stock}
                      </Badge>
                    ) : (
                      <span className="tabular-nums">{m.stock}</span>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums text-ink-muted">{m.reorderLevel}</Td>
                  <Td className="text-right tabular-nums">{m.unitPrice != null ? `Rs ${m.unitPrice.toLocaleString('en-PK')}` : '—'}</Td>
                  {editable && (
                    <Td className="whitespace-nowrap text-right">
                      <Button size="sm" variant="secondary" onClick={() => setAdjusting(m)}>
                        Restock / adjust
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(m)}>
                        <Pencil className="size-4" />
                      </Button>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <StockDialog medicine={adjusting} onClose={() => setAdjusting(null)} />
      <MedicineDialog medicine={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function StockDialog({ medicine, onClose }: { medicine: MedicineView | null; onClose: () => void }) {
  const change = useStockChange();
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [qty, setQty] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (medicine) {
      setMode('add');
      setQty(0);
      setNote('');
      setError(null);
    }
  }, [medicine]);

  const submit = () =>
    medicine &&
    change.mutate(
      { id: medicine.id, change: mode === 'add' ? qty : -qty, note: note.trim() || undefined },
      {
        onSuccess: (m) => {
          toast.success(`${m.name}: ${m.stock} in stock`);
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!medicine}
      onClose={onClose}
      size="sm"
      title={medicine ? `${medicine.name} — ${medicine.stock} in stock` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={change.isPending} disabled={qty <= 0 || (mode === 'remove' && medicine !== null && qty > medicine.stock)}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'add', label: 'Restock' },
            { value: 'remove', label: 'Remove (expired / damaged)' },
          ]}
        />
        <Field label="Quantity" required>
          {(p) => <Input {...p} type="number" min={1} value={qty || ''} onChange={(e) => setQty(Math.max(0, Number(e.target.value)))} />}
        </Field>
        <Field label="Note">{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Supplier invoice 4411" />}</Field>
      </div>
    </Dialog>
  );
}

const EMPTY: UpsertMedicineRequest = { name: '', generic: '', form: 'Tablet', strength: '', reorderLevel: 20, unitPrice: null, isActive: true };

function MedicineDialog({ medicine, onClose }: { medicine: MedicineView | 'new' | null; onClose: () => void }) {
  const save = useSaveMedicine();
  const [form, setForm] = useState<UpsertMedicineRequest>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const existing = medicine && medicine !== 'new' ? medicine : null;

  useEffect(() => {
    if (!medicine) return;
    setError(null);
    setForm(
      existing
        ? { name: existing.name, generic: existing.generic, form: existing.form, strength: existing.strength ?? '', reorderLevel: existing.reorderLevel, unitPrice: existing.unitPrice, isActive: existing.isActive }
        : EMPTY,
    );
  }, [medicine, existing]);

  const set = <K extends keyof UpsertMedicineRequest>(k: K, v: UpsertMedicineRequest[K]) => setForm((f) => ({ ...f, [k]: v }));
  const submit = () =>
    save.mutate(
      { ...form, strength: form.strength?.trim() || undefined, id: existing?.id },
      {
        onSuccess: () => {
          toast.success(existing ? 'Medicine updated' : 'Medicine added');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!medicine}
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Add medicine'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={!form.name.trim() || !form.generic.trim() || !form.form.trim()}>
            Save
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
        <Field label="Brand name" required>
          {(p) => <Input {...p} value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <Field label="Generic" required hint="Used to suggest in-stock alternatives">
          {(p) => <Input {...p} value={form.generic} onChange={(e) => set('generic', e.target.value)} />}
        </Field>
        <Field label="Form" required>
          {(p) => <Input {...p} value={form.form} onChange={(e) => set('form', e.target.value)} placeholder="Tablet, Syrup, Injection…" />}
        </Field>
        <Field label="Strength">{(p) => <Input {...p} value={form.strength ?? ''} onChange={(e) => set('strength', e.target.value)} placeholder="500 mg" />}</Field>
        <Field label="Reorder level">
          {(p) => <Input {...p} type="number" min={0} value={form.reorderLevel ?? 0} onChange={(e) => set('reorderLevel', Math.max(0, Number(e.target.value)))} />}
        </Field>
        <Field label="Unit price (Rs)">
          {(p) => <Input {...p} type="number" min={0} value={form.unitPrice ?? ''} onChange={(e) => set('unitPrice', e.target.value === '' ? null : Number(e.target.value))} />}
        </Field>
      </div>
    </Dialog>
  );
}
