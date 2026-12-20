import { Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SERVICE_CATEGORY_LABELS, ServiceCategory, type InfoTopicView, type ServiceItemView, type UpsertInfoTopicRequest, type UpsertServiceRequest } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { useInfoTopics, useSaveService, useSaveTopic, useServices } from '@/api/service';
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Table, Td, Textarea, Th, Toggle, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

/**
 * Pain points 3 & 4: what the WhatsApp assistant answers with — the service
 * directory (timings, location, fees) and information topics (Sehat card, visiting rules).
 */
export function DirectoryAdminPage() {
  const services = useServices(undefined, true);
  const topics = useInfoTopics(true);
  const [service, setService] = useState<ServiceItemView | 'new' | null>(null);
  const [topic, setTopic] = useState<InfoTopicView | 'new' | null>(null);

  return (
    <>
      <PageHeader title="Services & information" description="This is what patients get when they message the hospital on WhatsApp, and what staff see in the directory." />
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Services"
            actions={
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setService('new')}>
                Add service
              </Button>
            }
          />
          {services.isPending ? (
            <PageSpinner />
          ) : !services.data?.length ? (
            <EmptyState title="No services yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Service</Th>
                  <Th>Where / when</Th>
                  <Th className="text-right">Fee</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {services.data.map((s) => (
                  <Tr key={s.id} className={s.isActive ? undefined : 'opacity-60'}>
                    <Td>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-ink-muted">
                        {SERVICE_CATEGORY_LABELS[s.category]}
                        {s.department ? ` · ${s.department.name}` : ''}
                        {!s.isActive && ' · hidden'}
                      </p>
                    </Td>
                    <Td className="text-ink-muted">
                      {s.location ?? '—'}
                      {s.timings && <span className="block text-xs">{s.timings}</span>}
                    </Td>
                    <Td className="text-right tabular-nums">{s.fee != null ? `Rs ${s.fee.toLocaleString('en-PK')}` : '—'}</Td>
                    <Td className="text-right">
                      <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setService(s)}>
                        <Pencil className="size-4" />
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Information topics"
            description="Longer answers, e.g. Sehat card coverage and visiting rules."
            actions={
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setTopic('new')}>
                Add topic
              </Button>
            }
          />
          {topics.isPending ? (
            <PageSpinner />
          ) : !topics.data?.length ? (
            <EmptyState title="No topics yet" />
          ) : (
            <ul className="divide-y divide-border">
              {topics.data.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {t.title} <span className="font-mono text-xs text-ink-muted">{t.key}</span>
                      {!t.isActive && <Badge className="ml-2">Hidden</Badge>}
                    </p>
                    <p className="line-clamp-2 whitespace-pre-line text-sm text-ink-muted">{t.body}</p>
                  </div>
                  <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setTopic(t)}>
                    <Pencil className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <ServiceDialog service={service} onClose={() => setService(null)} />
      <TopicDialog topic={topic} onClose={() => setTopic(null)} />
    </>
  );
}

const EMPTY_SERVICE: UpsertServiceRequest = { name: '', category: 'CLINIC', departmentId: null, description: '', location: '', timings: '', fee: null, phone: '', keywords: '', isActive: true };

function ServiceDialog({ service, onClose }: { service: ServiceItemView | 'new' | null; onClose: () => void }) {
  const save = useSaveService();
  const { data: departments } = useDepartments();
  const [form, setForm] = useState<UpsertServiceRequest>(EMPTY_SERVICE);
  const [error, setError] = useState<string | null>(null);
  const existing = service && service !== 'new' ? service : null;

  useEffect(() => {
    if (!service) return;
    setError(null);
    setForm(
      existing
        ? {
            name: existing.name,
            category: existing.category,
            departmentId: existing.department?.id ?? null,
            description: existing.description ?? '',
            location: existing.location ?? '',
            timings: existing.timings ?? '',
            fee: existing.fee,
            phone: existing.phone ?? '',
            keywords: existing.keywords ?? '',
            isActive: existing.isActive,
          }
        : EMPTY_SERVICE,
    );
  }, [service, existing]);

  const set = <K extends keyof UpsertServiceRequest>(k: K, v: UpsertServiceRequest[K]) => setForm((f) => ({ ...f, [k]: v }));
  const text = (k: 'description' | 'location' | 'timings' | 'phone' | 'keywords') => form[k]?.trim() || undefined;

  const submit = () =>
    save.mutate(
      { ...form, name: form.name.trim(), description: text('description'), location: text('location'), timings: text('timings'), phone: text('phone'), keywords: text('keywords'), id: existing?.id },
      {
        onSuccess: () => {
          toast.success('Saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!service}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.name}` : 'Add service'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={form.name.trim().length < 2}>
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
          {(p) => <Input {...p} value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <Field label="Category" required>
          {(p) => (
            <Select {...p} value={form.category} onChange={(e) => set('category', e.target.value as ServiceCategory)}>
              {Object.values(ServiceCategory).map((c) => (
                <option key={c} value={c}>
                  {SERVICE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Department">
          {(p) => (
            <Select {...p} value={form.departmentId ?? ''} onChange={(e) => set('departmentId', e.target.value ? Number(e.target.value) : null)}>
              <option value="">—</option>
              {departments?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Fee (Rs)">
          {(p) => <Input {...p} type="number" min={0} value={form.fee ?? ''} onChange={(e) => set('fee', e.target.value === '' ? null : Number(e.target.value))} />}
        </Field>
        <Field label="Location">{(p) => <Input {...p} value={form.location ?? ''} onChange={(e) => set('location', e.target.value)} placeholder="Ground floor, Block B" />}</Field>
        <Field label="Timings">{(p) => <Input {...p} value={form.timings ?? ''} onChange={(e) => set('timings', e.target.value)} placeholder="Mon–Sat 8 am – 2 pm" />}</Field>
        <Field label="Phone">{(p) => <Input {...p} value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />}</Field>
        <Field label="Search words" hint="Other words patients use, e.g. “x-ray, xray, scan”">
          {(p) => <Input {...p} value={form.keywords ?? ''} onChange={(e) => set('keywords', e.target.value)} />}
        </Field>
        <Field label="Description" className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} />}
        </Field>
        <div className="sm:col-span-2">
          <Toggle checked={form.isActive ?? true} onChange={(v) => set('isActive', v)} label="Shown to patients" />
        </div>
      </div>
    </Dialog>
  );
}

const EMPTY_TOPIC: UpsertInfoTopicRequest = { key: '', title: '', body: '', isActive: true };

function TopicDialog({ topic, onClose }: { topic: InfoTopicView | 'new' | null; onClose: () => void }) {
  const save = useSaveTopic();
  const [form, setForm] = useState<UpsertInfoTopicRequest>(EMPTY_TOPIC);
  const [error, setError] = useState<string | null>(null);
  const existing = topic && topic !== 'new' ? topic : null;

  useEffect(() => {
    if (!topic) return;
    setError(null);
    setForm(existing ? { key: existing.key, title: existing.title, body: existing.body, isActive: existing.isActive } : EMPTY_TOPIC);
  }, [topic, existing]);

  const submit = () =>
    save.mutate(
      { ...form, key: form.key.trim().toLowerCase(), title: form.title.trim(), body: form.body.trim(), id: existing?.id },
      {
        onSuccess: () => {
          toast.success('Saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!topic}
      onClose={onClose}
      size="lg"
      title={existing ? `Edit ${existing.title}` : 'Add topic'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={!form.key.trim() || form.title.trim().length < 2 || form.body.trim().length < 10}>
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
        <Field label="Key" required hint="Lowercase, e.g. sehat-card">
          {(p) => <Input {...p} value={form.key} onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))} disabled={!!existing} />}
        </Field>
        <Field label="Title" required>
          {(p) => <Input {...p} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />}
        </Field>
        <Field label="Answer" required className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={8} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />}
        </Field>
        <div className="sm:col-span-2">
          <Toggle checked={form.isActive ?? true} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Shown to patients" />
        </div>
      </div>
    </Dialog>
  );
}
