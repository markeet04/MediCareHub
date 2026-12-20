import { ExternalLink, Plus, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { toast } from 'sonner';
import { QR_LOCATION_TYPE_LABELS, type QrLocationType, type QrLocationView } from '@hp/shared';
import { useDepartments, useSettings } from '@/api/admin';
import { useQrLocations, useSaveQrLocation } from '@/api/complaints';
import { useUser } from '@/auth/AuthProvider';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Select } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const formUrl = (code: string) => `${window.location.origin}/c/${code}`;

/** Printable QR posters for waiting areas, wards and washrooms. */
export function QrCodesPage() {
  const user = useUser();
  const locations = useQrLocations();
  const save = useSaveQrLocation();
  const { data: settings } = useSettings();
  const [creating, setCreating] = useState(false);

  if (locations.isPending) return <PageSpinner />;
  if (locations.isError) return <ErrorState error={locations.error} onRetry={() => void locations.refetch()} />;

  return (
    <>
      <PageHeader
        title="Complaint QR codes"
        description="Print and place one in every waiting area, ward and washroom. Each complaint is routed to that area’s department."
        actions={
          <div className="no-print flex gap-2">
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>
              Print all
            </Button>
            {user.role === 'ADMIN' && (
              <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                New QR code
              </Button>
            )}
          </div>
        }
      />
      {locations.data.length === 0 ? (
        <EmptyState title="No QR codes yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
          {locations.data.map((q) => (
            <Card key={q.id} className="flex flex-col items-center p-6 text-center break-inside-avoid">
              <p className="text-sm text-ink-muted">{settings?.hospitalName}</p>
              <p className="mt-1 text-lg font-semibold">Something wrong? Tell us.</p>
              <div className="my-4 rounded-xl border border-border bg-white p-3">
                <QRCodeSVG value={formUrl(q.code)} size={168} level="M" marginSize={0} />
              </div>
              <p className="font-medium">{q.label}</p>
              <p className="text-sm text-ink-muted">
                {QR_LOCATION_TYPE_LABELS[q.type]}
                {q.department ? ` · ${q.department.name}` : ''}
              </p>
              <div className="no-print mt-4 flex flex-wrap items-center justify-center gap-2">
                <Badge>{q.complaintCount} complaints</Badge>
                {!q.isActive && <Badge tone="warning">Inactive</Badge>}
                <a href={formUrl(q.code)} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />}>
                    Open form
                  </Button>
                </a>
                {user.role === 'ADMIN' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      save.mutate({ id: q.id, isActive: !q.isActive }, { onError: (e) => toast.error(errorMessage(e)) })
                    }
                  >
                    {q.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <CreateQrDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function CreateQrDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const save = useSaveQrLocation();
  const { data: departments } = useDepartments();
  const [label, setLabel] = useState('');
  const [type, setType] = useState<QrLocationType>('WAITING_AREA');
  const [departmentId, setDepartmentId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () =>
    save.mutate(
      { label: label.trim(), type, departmentId: departmentId ? Number(departmentId) : null },
      {
        onSuccess: (q: QrLocationView) => {
          toast.success(`QR code for ${q.label} created`);
          setLabel('');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New QR code"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={label.trim().length < 2} loading={save.isPending}>
            Create
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Where will it be placed?" required>{(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Gynae OPD waiting area" />}</Field>
        <Field label="Type">
          {(p) => (
            <Select {...p} value={type} onChange={(e) => setType(e.target.value as QrLocationType)}>
              {Object.entries(QR_LOCATION_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Responsible department" hint="Complaints from this QR are assigned to its head">
          {(p) => (
            <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Management triages</option>
              {departments?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}
