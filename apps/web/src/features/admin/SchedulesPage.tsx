import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { WEEKDAY_LABELS, type ScheduleView } from '@hp/shared';
import { useDeleteSchedule, useDepartments, useDoctors, useSaveSchedule, useSchedules } from '@/api/admin';
import { Badge, Button, Card, CardHeader, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Toggle } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

/** Weekly clinic timetable per doctor. Daily clinic sessions (and their "late" timers) are generated from it. */
export function SchedulesPage() {
  const [departmentId, setDepartmentId] = useState<number | undefined>();
  const schedules = useSchedules({ departmentId });
  const { data: departments } = useDepartments();
  const [editing, setEditing] = useState<ScheduleView | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ScheduleView | null>(null);
  const remove = useDeleteSchedule();

  const byDoctor = useMemo(() => {
    const map = new Map<number, { name: string; rows: ScheduleView[] }>();
    for (const s of schedules.data ?? []) {
      const entry = map.get(s.doctor.id) ?? { name: s.doctor.fullName, rows: [] };
      entry.rows.push(s);
      map.set(s.doctor.id, entry);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [schedules.data]);

  return (
    <>
      <PageHeader
        title="Clinic schedules"
        description="Patients can only be booked into these clinics, and the late-doctor alert runs against these start times."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Add clinic slot
          </Button>
        }
      />
      <Select aria-label="Department" className="mb-5 w-auto min-w-48" value={departmentId ?? ''} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">All departments</option>
        {departments?.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </Select>

      {schedules.isPending ? (
        <PageSpinner />
      ) : schedules.isError ? (
        <ErrorState error={schedules.error} onRetry={() => void schedules.refetch()} />
      ) : byDoctor.length === 0 ? (
        <EmptyState title="No clinic slots yet" />
      ) : (
        <div className="space-y-4">
          {byDoctor.map((doc) => (
            <Card key={doc.name}>
              <CardHeader title={doc.name} />
              <ul className="divide-y divide-border">
                {doc.rows.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-sm">
                    <span className="w-24 font-medium">{WEEKDAY_LABELS[s.weekday]}</span>
                    <span className="w-32 tabular-nums">
                      {s.startTime} – {s.endTime}
                    </span>
                    <span className="flex-1 text-ink-muted">
                      {s.department.name}
                      {s.room ? ` · ${s.room}` : ''}
                    </span>
                    {!s.isActive && <Badge>Paused</Badge>}
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(s)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => setDeleting(s)}>
                        <Trash2 className="size-3.5 text-danger" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <ScheduleDialog schedule={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this clinic slot?"
        confirmLabel="Delete"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Clinic slot deleted');
              setDeleting(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      >
        Past clinics and their history are kept. Already-generated clinics for upcoming days are not removed.
      </ConfirmDialog>
    </>
  );
}

function ScheduleDialog({ schedule, onClose }: { schedule: ScheduleView | 'new' | null; onClose: () => void }) {
  const save = useSaveSchedule();
  const { data: departments } = useDepartments();
  const { data: doctors } = useDoctors();
  const existing = schedule !== 'new' ? schedule : null;
  const [f, setF] = useState({ doctorId: '', departmentId: '', weekday: '1', startTime: '09:00', endTime: '13:00', room: '', isActive: true });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setF({
      doctorId: existing ? String(existing.doctor.id) : '',
      departmentId: existing ? String(existing.department.id) : '',
      weekday: existing ? String(existing.weekday) : '1',
      startTime: existing?.startTime ?? '09:00',
      endTime: existing?.endTime ?? '13:00',
      room: existing?.room ?? '',
      isActive: existing?.isActive ?? true,
    });
  }, [schedule]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const ready = f.doctorId && f.departmentId && f.startTime < f.endTime;

  const submit = () => {
    const common = { departmentId: Number(f.departmentId), weekday: Number(f.weekday), startTime: f.startTime, endTime: f.endTime, room: f.room.trim() || undefined };
    save.mutate(existing ? { id: existing.id, ...common, isActive: f.isActive } : { doctorId: Number(f.doctorId), ...common }, {
      onSuccess: () => {
        toast.success('Clinic slot saved');
        onClose();
      },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  return (
    <Dialog
      open={schedule !== null}
      onClose={onClose}
      title={existing ? 'Edit clinic slot' : 'Add clinic slot'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Doctor" required>
          {(p) => (
            <Select
              {...p}
              value={f.doctorId}
              disabled={!!existing}
              onChange={(e) => {
                const doc = doctors?.find((d) => d.id === Number(e.target.value));
                setF({ ...f, doctorId: e.target.value, departmentId: f.departmentId || (doc?.department ? String(doc.department.id) : '') });
              }}
            >
              <option value="">Select…</option>
              {doctors?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.specialty}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Department" required>
            {(p) => (
              <Select {...p} value={f.departmentId} onChange={set('departmentId')}>
                <option value="">Select…</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Day" required>
            {(p) => (
              <Select {...p} value={f.weekday} onChange={set('weekday')}>
                {WEEKDAY_LABELS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Starts" required>{(p) => <Input {...p} type="time" value={f.startTime} onChange={set('startTime')} />}</Field>
          <Field label="Ends" required error={f.startTime >= f.endTime ? 'Must be after the start' : undefined}>
            {(p) => <Input {...p} type="time" value={f.endTime} onChange={set('endTime')} />}
          </Field>
        </div>
        <Field label="Room" hint="Overrides the department’s room in patient messages">
          {(p) => <Input {...p} value={f.room} onChange={set('room')} placeholder="OPD Room 4" />}
        </Field>
        {existing && <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Active" description="Pause without deleting (e.g. doctor on leave)." />}
      </div>
    </Dialog>
  );
}
