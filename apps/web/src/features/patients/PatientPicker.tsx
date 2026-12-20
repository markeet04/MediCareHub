import { Check, Search, UserPlus } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import type { PatientView } from '@hp/shared';
import { usePatients } from '@/api/patients';
import { Button, Input, Spinner } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatPhone } from '@/lib/format';
import { PatientForm } from './PatientForm';

interface Props {
  value: PatientView | null;
  onChange: (patient: PatientView | null) => void;
}

/** Find a patient by phone, CNIC or name — or register them on the spot. */
export function PatientPicker({ value, onChange }: Props) {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const term = useDeferredValue(search.trim());
  const { data, isFetching } = usePatients({ search: term, pageSize: 8 }, term.length >= 2);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft px-4 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium text-primary-ink">
            <Check className="size-4" /> {value.fullName}
          </p>
          <p className="text-sm text-ink-muted">
            {formatPhone(value.phone)}
            {value.cnic ? ` · ${value.cnic}` : ''}
            {!value.whatsappOptIn && ' · no WhatsApp consent'}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="rounded-xl border border-border p-4">
        <p className="mb-3 font-medium">Register new patient</p>
        <PatientForm
          initialSearch={search}
          submitLabel="Register & select"
          onCancel={() => setCreating(false)}
          onSaved={(p) => {
            setCreating(false);
            onChange(p);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Phone, CNIC or name" className="pl-9" autoFocus aria-label="Search patients" />
        {isFetching && <Spinner className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />}
      </div>
      {term.length >= 2 && (
        <ul className="max-h-64 overflow-y-auto rounded-xl border border-border">
          {data?.items.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onChange(p)} className={cn('block w-full border-b border-border px-4 py-2.5 text-left last:border-0 hover:bg-surface-muted')}>
                <p className="font-medium">{p.fullName}</p>
                <p className="text-xs text-ink-muted">
                  {formatPhone(p.phone)}
                  {p.cnic ? ` · ${p.cnic}` : ''}
                </p>
              </button>
            </li>
          ))}
          {data && data.items.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">No patient found for “{term}”.</li>}
        </ul>
      )}
      <Button variant="secondary" size="sm" icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>
        Register new patient
      </Button>
    </div>
  );
}
