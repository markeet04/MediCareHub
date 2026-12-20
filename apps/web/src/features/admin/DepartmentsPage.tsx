import { Copy, ExternalLink, Pencil, Plus, RefreshCw, Tv } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { DepartmentAdminView } from '@hp/shared';
import { useDepartmentsAdmin, useDoctors, useRotateDisplayKey, useSaveDepartment, useUsers } from '@/api/admin';
import { Badge, Button, Card, ConfirmDialog, Dialog, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Toggle } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const tvUrl = (d: DepartmentAdminView) => `${window.location.origin}/tv/${d.id}?key=${encodeURIComponent(d.displayKey)}`;

export function DepartmentsPage() {
  const departments = useDepartmentsAdmin();
  const rotate = useRotateDisplayKey();
  const [editing, setEditing] = useState<DepartmentAdminView | 'new' | null>(null);
  const [rotating, setRotating] = useState<DepartmentAdminView | null>(null);

  if (departments.isPending) return <PageSpinner />;
  if (departments.isError) return <ErrorState error={departments.error} onRetry={() => void departments.refetch()} />;

  return (
    <>
      <PageHeader
        title="Departments & TV screens"
        description="Location details here appear in every booking confirmation; each department has its own waiting-room TV link."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Add department
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {departments.data.map((d) => (
          <Card key={d.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">
                  {d.name} <span className="font-mono text-sm text-ink-muted">{d.code}</span>
                </p>
                <p className="text-sm text-ink-muted">{d.locationText || 'No location set'}</p>
                <p className="mt-1 text-xs text-ink-subtle">Head: {d.head?.fullName ?? 'not set — complaints go to management'}</p>
                <p className="text-xs text-ink-subtle">On duty: {d.onDutyDoctor?.fullName ?? 'not set'}</p>
                <p className="text-xs text-ink-subtle">
                  Visiting: {d.visitingStart && d.visitingEnd ? `${d.visitingStart}–${d.visitingEnd}` : 'any time'} · max {d.maxVisitorsPerPatient} visitor(s) per patient
                </p>
              </div>
              {!d.isActive && <Badge>Inactive</Badge>}
            </div>
            <div className="mt-4 rounded-xl bg-surface-muted p-3">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                <Tv className="size-4" /> Waiting-room TV link
              </p>
              <p className="truncate font-mono text-xs text-ink-muted">{tvUrl(d)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Copy className="size-3.5" />}
                  onClick={() => void navigator.clipboard.writeText(tvUrl(d)).then(() => toast.success('TV link copied'))}
                >
                  Copy
                </Button>
                <a href={tvUrl(d)} target="_blank" rel="noreferrer">
                  <Button size="sm" variant="secondary" icon={<ExternalLink className="size-3.5" />}>
                    Open
                  </Button>
                </a>
                <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={() => setRotating(d)}>
                  New link
                </Button>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(d)}>
                Edit
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <DepartmentDialog department={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!rotating}
        onClose={() => setRotating(null)}
        title="Generate a new TV link?"
        confirmLabel="Generate"
        tone="warning"
        loading={rotate.isPending}
        onConfirm={() =>
          rotating &&
          rotate.mutate(rotating.id, {
            onSuccess: () => {
              toast.success('New TV link generated');
              setRotating(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      >
        The current link stops working immediately. Update the TV in {rotating?.name} with the new link.
      </ConfirmDialog>
    </>
  );
}

function DepartmentDialog({ department, onClose }: { department: DepartmentAdminView | 'new' | null; onClose: () => void }) {
  const save = useSaveDepartment();
  const users = useUsers({}, department !== null);
  const doctors = useDoctors(department && department !== 'new' ? department.id : undefined);
  const existing = department !== 'new' ? department : null;
  const [f, setF] = useState({ name: '', code: '', block: '', floor: '', room: '', directions: '', headUserId: '', onDutyDoctorId: '', visitingStart: '', visitingEnd: '', maxVisitors: '2', isActive: true });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setF({
      name: existing?.name ?? '',
      code: existing?.code ?? '',
      block: existing?.block ?? '',
      floor: existing?.floor ?? '',
      room: existing?.room ?? '',
      directions: existing?.directions ?? '',
      headUserId: existing?.head ? String(existing.head.id) : '',
      onDutyDoctorId: existing?.onDutyDoctor ? String(existing.onDutyDoctor.id) : '',
      visitingStart: existing?.visitingStart ?? '',
      visitingEnd: existing?.visitingEnd ?? '',
      maxVisitors: String(existing?.maxVisitorsPerPatient ?? 2),
      isActive: existing?.isActive ?? true,
    });
  }, [department]);

  const preview = [[f.block, f.floor, f.room].filter(Boolean).join(', '), f.directions].filter(Boolean).join(' — ');
  const submit = () =>
    save.mutate(
      {
        id: existing?.id,
        name: f.name.trim(),
        code: f.code.trim(),
        block: f.block.trim() || undefined,
        floor: f.floor.trim() || undefined,
        room: f.room.trim() || undefined,
        directions: f.directions.trim() || undefined,
        headUserId: f.headUserId ? Number(f.headUserId) : null,
        onDutyDoctorId: f.onDutyDoctorId ? Number(f.onDutyDoctorId) : null,
        visitingStart: f.visitingStart && f.visitingEnd ? f.visitingStart : null,
        visitingEnd: f.visitingStart && f.visitingEnd ? f.visitingEnd : null,
        maxVisitorsPerPatient: Math.max(1, Number(f.maxVisitors) || 1),
        ...(existing ? { isActive: f.isActive } : {}),
      },
      {
        onSuccess: () => {
          toast.success('Department saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog
      open={department !== null}
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : 'Add department'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={f.name.trim().length < 2 || f.code.trim().length < 2}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="Name" required>{(p) => <Input {...p} value={f.name} onChange={set('name')} />}</Field>
          <Field label="Code" required>{(p) => <Input {...p} value={f.code} onChange={set('code')} placeholder="GYN" />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Block">{(p) => <Input {...p} value={f.block} onChange={set('block')} placeholder="Block B" />}</Field>
          <Field label="Floor">{(p) => <Input {...p} value={f.floor} onChange={set('floor')} placeholder="Basement" />}</Field>
          <Field label="Room">{(p) => <Input {...p} value={f.room} onChange={set('room')} placeholder="OPD Room 4" />}</Field>
        </div>
        <Field label="Short direction" hint={preview ? `Patients will read: “${preview}”` : 'A landmark patients recognise'}>
          {(p) => <Input {...p} value={f.directions} onChange={set('directions')} placeholder="next to the pharmacy" />}
        </Field>
        <Field label="Head of department" hint="Receives this department’s complaints">
          {(p) => (
            <Select {...p} value={f.headUserId} onChange={set('headUserId')}>
              <option value="">Not set</option>
              {users.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {existing && (
          <Field label="On-duty doctor" hint="Takes over patients waiting for results when a consultant leaves">
            {(p) => (
              <Select {...p} value={f.onDutyDoctorId} onChange={set('onDutyDoctorId')}>
                <option value="">Not set</option>
                {doctors.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Visiting from">{(p) => <Input {...p} type="time" value={f.visitingStart} onChange={set('visitingStart')} />}</Field>
          <Field label="Visiting until">{(p) => <Input {...p} type="time" value={f.visitingEnd} onChange={set('visitingEnd')} />}</Field>
          <Field label="Visitors per patient" hint="Inside at the same time">
            {(p) => <Input {...p} type="number" min={1} max={10} value={f.maxVisitors} onChange={set('maxVisitors')} />}
          </Field>
        </div>
        {existing && <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Active" />}
      </div>
    </Dialog>
  );
}
