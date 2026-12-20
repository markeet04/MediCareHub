import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { normalizePhone } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { useCreateComplaint } from '@/api/complaints';
import { Button, Dialog, Field, InlineError, Input, Select, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

/** For complaints received by phone or at the counter. */
export function LogComplaintDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: departments } = useDepartments();
  const create = useCreateComplaint();
  const [form, setForm] = useState({ description: '', phone: '', staffNamed: '', departmentId: '' });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm({ description: '', phone: '', staffNamed: '', departmentId: '' });
      setError(null);
    }
  }, [open]);

  const phoneInvalid = !!form.phone && normalizePhone(form.phone) === null;
  const ready = form.description.trim().length >= 10 && !phoneInvalid;

  const submit = () =>
    create.mutate(
      {
        description: form.description.trim(),
        phone: form.phone || undefined,
        staffNamed: form.staffNamed.trim() || undefined,
        departmentId: form.departmentId ? Number(form.departmentId) : undefined,
      },
      {
        onSuccess: (c) => {
          toast.success(`Complaint ${c.ticketNo} logged`, { description: c.assignee ? `Assigned to ${c.assignee.fullName}` : 'Waiting for a department' });
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Log a complaint"
      description="The complainant gets a ticket number on WhatsApp if you add their number."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={create.isPending}>
            Log complaint
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <Field label="What happened?" required hint="At least 10 characters">
          {(p) => <Textarea {...p} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} autoFocus />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Department">
            {(p) => (
              <Select {...p} value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">Not sure</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Complainant’s mobile" error={phoneInvalid ? 'Enter a valid mobile number' : undefined}>
            {(p) => <Input {...p} value={form.phone} inputMode="tel" placeholder="Optional" onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
          </Field>
        </div>
        <Field label="Staff member named">
          {(p) => <Input {...p} value={form.staffNamed} placeholder="Optional" onChange={(e) => setForm({ ...form, staffNamed: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  );
}
