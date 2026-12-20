import { ExternalLink, Package, Pencil, Plus, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { CarePackageView, UpsertPackageRequest } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { usePackages, useSavePackage, useSendPackage } from '@/api/inpatient';
import { Badge, Button, Card, Dialog, EmptyState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Textarea, Toggle } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Pain point 8: fixed-price packages, shared with families before admission. */
export function PackagesAdminPage() {
  const packages = usePackages(true);
  const [editing, setEditing] = useState<CarePackageView | 'new' | null>(null);
  const [sending, setSending] = useState<CarePackageView | null>(null);

  return (
    <>
      <PageHeader
        title="Packages & prices"
        description="Families can be sent a package’s price, inclusions and exclusions on WhatsApp before admission."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Add package
          </Button>
        }
      />
      {packages.isPending ? (
        <PageSpinner />
      ) : !packages.data?.length ? (
        <Card>
          <EmptyState icon={<Package className="size-6" />} title="No packages yet" />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {packages.data.map((p) => (
            <Card key={p.id} className={p.isActive ? 'flex flex-col' : 'flex flex-col opacity-60'}>
              <div className="flex items-start justify-between gap-2 border-b border-border p-4">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-ink-muted">{p.department?.name ?? 'All departments'}</p>
                </div>
                <p className="text-xl font-semibold tabular-nums">Rs {p.price.toLocaleString('en-PK')}</p>
              </div>
              <div className="flex-1 space-y-3 p-4 text-sm">
                <div>
                  <p className="mb-1 font-medium text-success">Included</p>
                  <ul className="list-inside list-disc text-ink-muted">
                    {p.inclusions.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
                {p.exclusions.length > 0 && (
                  <div>
                    <p className="mb-1 font-medium text-warning">Not included</p>
                    <ul className="list-inside list-disc text-ink-muted">
                      {p.exclusions.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border p-3">
                {!p.isActive && <Badge>Hidden</Badge>}
                <Button size="sm" variant="secondary" icon={<Send className="size-4" />} disabled={!p.isActive} onClick={() => setSending(p)}>
                  Send to family
                </Button>
                <a href={`/pk/${p.id}`} target="_blank" rel="noreferrer" className="text-ink-muted hover:text-ink" aria-label="Public page">
                  <ExternalLink className="size-4" />
                </a>
                <Button size="sm" variant="ghost" className="ml-auto" aria-label="Edit" onClick={() => setEditing(p)}>
                  <Pencil className="size-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <PackageDialog pkg={editing} onClose={() => setEditing(null)} />
      <SendPackageDialog pkg={sending} onClose={() => setSending(null)} />
    </>
  );
}

interface FormState {
  name: string;
  departmentId: number | null;
  price: number;
  inclusions: string;
  exclusions: string;
  isActive: boolean;
}
const EMPTY: FormState = { name: '', departmentId: null, price: 0, inclusions: '', exclusions: '', isActive: true };

function PackageDialog({ pkg, onClose }: { pkg: CarePackageView | 'new' | null; onClose: () => void }) {
  const save = useSavePackage();
  const { data: departments } = useDepartments();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const existing = pkg && pkg !== 'new' ? pkg : null;

  useEffect(() => {
    if (!pkg) return;
    setError(null);
    setForm(
      existing
        ? {
            name: existing.name,
            departmentId: existing.department?.id ?? null,
            price: existing.price,
            inclusions: existing.inclusions.join('\n'),
            exclusions: existing.exclusions.join('\n'),
            isActive: existing.isActive,
          }
        : EMPTY,
    );
  }, [pkg, existing]);

  const body: UpsertPackageRequest = {
    name: form.name.trim(),
    departmentId: form.departmentId,
    price: form.price,
    inclusions: lines(form.inclusions),
    exclusions: lines(form.exclusions),
    isActive: form.isActive,
  };

  const submit = () =>
    save.mutate(
      { ...body, id: existing?.id },
      {
        onSuccess: () => {
          toast.success('Package saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!pkg}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : 'Add package'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={body.name.length < 2 || body.price <= 0 || body.inclusions.length === 0}>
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
        <Field label="Name" required>
          {(p) => <Input {...p} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Normal delivery package" />}
        </Field>
        <Field label="Price (Rs)" required>
          {(p) => <Input {...p} type="number" min={0} value={form.price || ''} onChange={(e) => setForm((f) => ({ ...f, price: Math.max(0, Number(e.target.value)) }))} />}
        </Field>
        <Field label="Department">
          {(p) => (
            <Select {...p} value={form.departmentId ?? ''} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value ? Number(e.target.value) : null }))}>
              <option value="">All departments</option>
              {departments?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex items-end">
          <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Offered" />
        </div>
        <Field label="Included" required hint="One per line">
          {(p) => <Textarea {...p} rows={6} value={form.inclusions} onChange={(e) => setForm((f) => ({ ...f, inclusions: e.target.value }))} />}
        </Field>
        <Field label="Not included" hint="One per line">
          {(p) => <Textarea {...p} rows={6} value={form.exclusions} onChange={(e) => setForm((f) => ({ ...f, exclusions: e.target.value }))} />}
        </Field>
      </div>
    </Dialog>
  );
}

function SendPackageDialog({ pkg, onClose }: { pkg: CarePackageView | null; onClose: () => void }) {
  const send = useSendPackage();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pkg) {
      setName('');
      setPhone('');
      setError(null);
    }
  }, [pkg]);

  return (
    <Dialog
      open={!!pkg}
      onClose={onClose}
      size="sm"
      title={pkg ? `Send “${pkg.name}”` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={send.isPending}
            disabled={name.trim().length < 2 || phone.trim().length < 10}
            onClick={() =>
              pkg &&
              send.mutate(
                { id: pkg.id, name: name.trim(), phone: phone.trim() },
                {
                  onSuccess: () => {
                    toast.success('Package details sent on WhatsApp');
                    onClose();
                  },
                  onError: (e) => setError(errorMessage(e)),
                },
              )
            }
          >
            Send
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Name" required>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Mobile (WhatsApp)" required>
          {(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="03xx xxxxxxx" />}
        </Field>
      </div>
    </Dialog>
  );
}
