import { AlertTriangle, CheckCircle2, Plus, Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { MedicineView, PrescriptionItemInput } from '@hp/shared';
import { useAlternatives, useMedicines, usePrescribe } from '@/api/clinical';
import { Badge, Button, Dialog, InlineError, Input, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

interface Props {
  open: boolean;
  onClose: () => void;
  patient: { id: number; fullName: string };
  tokenId?: number;
  admissionId?: number;
}

interface Line extends PrescriptionItemInput {
  key: number;
  stock: number | null;
}

let lineKey = 0;

/**
 * Prescribing with the pharmacy's live stock (pain point 9). Out-of-stock items
 * show in-stock alternatives; anything left out of stock is listed for the
 * patient as "buy outside" in the WhatsApp message.
 */
export function PrescribeDialog({ open, onClose, patient, tokenId, admissionId }: Props) {
  const prescribe = usePrescribe();
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const medicines = useMedicines({ search: term || undefined }, open && term.length >= 2);
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLines([]);
      setSearch('');
      setNotes('');
      setError(null);
    }
  }, [open]);

  const add = (m: MedicineView | null, name?: string) => {
    setLines((ls) => [
      ...ls,
      { key: ++lineKey, medicineId: m?.id, medicineName: m ? `${m.name}${m.strength ? ` ${m.strength}` : ''}` : name!, dose: '', quantity: 10, stock: m ? m.stock : null },
    ]);
    setSearch('');
  };
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: number) => setLines((ls) => ls.filter((l) => l.key !== key));

  const valid = lines.length > 0 && lines.every((l) => l.dose.trim() && l.quantity > 0);
  const outside = lines.filter((l) => l.stock === null || l.stock < l.quantity);

  const submit = () =>
    prescribe.mutate(
      {
        patientId: patient.id,
        tokenId,
        admissionId,
        notes: notes.trim() || undefined,
        items: lines.map(({ medicineId, medicineName, dose, quantity }) => ({ medicineId, medicineName, dose: dose.trim(), quantity })),
      },
      {
        onSuccess: () => {
          toast.success('Prescription sent', {
            description: outside.length
              ? `${patient.fullName} has been told on WhatsApp to buy ${outside.map((l) => l.medicineName).join(', ')} outside.`
              : 'Everything is available at the hospital pharmacy.',
          });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Prescribe — ${patient.fullName}`}
      description="Live pharmacy stock is shown as you add medicines."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={prescribe.isPending} disabled={!valid}>
            Send prescription
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search medicine or generic name" className="pl-9" aria-label="Search medicines" autoFocus />
        </div>
        {term.length >= 2 && (
          <ul className="max-h-56 overflow-y-auto rounded-xl border border-border">
            {medicines.data?.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => add(m)} className="flex w-full items-center justify-between gap-3 border-b border-border px-4 py-2.5 text-left last:border-0 hover:bg-surface-muted">
                  <span>
                    <span className="font-medium">
                      {m.name} {m.strength}
                    </span>
                    <span className="block text-xs text-ink-muted">
                      {m.generic} · {m.form}
                    </span>
                  </span>
                  {m.stock === 0 ? <Badge tone="danger">Out of stock</Badge> : m.lowStock ? <Badge tone="warning">{m.stock} left</Badge> : <Badge tone="success">{m.stock} in stock</Badge>}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => add(null, term)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-primary-ink hover:bg-surface-muted">
                <Plus className="size-4" /> Prescribe “{term}” (not stocked — patient buys outside)
              </button>
            </li>
          </ul>
        )}

        {lines.length > 0 && (
          <ul className="space-y-3">
            {lines.map((l) => (
              <PrescriptionLine key={l.key} line={l} onChange={(p) => update(l.key, p)} onRemove={() => remove(l.key)} />
            ))}
          </ul>
        )}
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" rows={2} aria-label="Notes" />
      </div>
    </Dialog>
  );
}

function PrescriptionLine({ line, onChange, onRemove }: { line: Line; onChange: (p: Partial<Line>) => void; onRemove: () => void }) {
  const shortfall = line.stock !== null && line.stock < line.quantity;
  const alternatives = useAlternatives(shortfall && line.medicineId ? line.medicineId : null);
  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{line.medicineName}</p>
          {line.stock === null ? (
            <p className="text-xs text-warning">Not stocked — patient will be told to buy outside</p>
          ) : shortfall ? (
            <p className="flex items-center gap-1 text-xs text-danger">
              <AlertTriangle className="size-3.5" /> Only {line.stock} in stock
            </p>
          ) : (
            <p className="flex items-center gap-1 text-xs text-success">
              <CheckCircle2 className="size-3.5" /> Available at the pharmacy
            </p>
          )}
        </div>
        <Button size="sm" variant="ghost" aria-label="Remove" onClick={onRemove}>
          <Trash2 className="size-4 text-danger" />
        </Button>
      </div>
      {shortfall && alternatives.data && alternatives.data.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm">
          <span className="text-warning">In-stock alternative:</span>
          {alternatives.data.slice(0, 3).map((a) => (
            <Button
              key={a.id}
              size="sm"
              variant="secondary"
              onClick={() => onChange({ medicineId: a.id, medicineName: `${a.name}${a.strength ? ` ${a.strength}` : ''}`, stock: a.stock })}
            >
              Use {a.name} ({a.stock})
            </Button>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_7rem]">
        <Input value={line.dose} onChange={(e) => onChange({ dose: e.target.value })} placeholder="Dose, e.g. 1 tablet twice a day for 5 days" aria-label="Dose" />
        <Input type="number" min={1} value={line.quantity} onChange={(e) => onChange({ quantity: Math.max(1, Number(e.target.value)) })} aria-label="Quantity" />
      </div>
    </li>
  );
}
