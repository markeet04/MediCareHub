import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDepartments } from '@/api/admin';
import { useRefer } from '@/api/clinical';
import { Button, Dialog, Field, InlineError, Input, Select, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

interface Props {
  open: boolean;
  onClose: () => void;
  patient: { id: number; fullName: string };
  tokenId?: number;
}

/** Every referral is logged against the patient (internal audit / transparency). */
export function ReferDialog({ open, onClose, patient, tokenId }: Props) {
  const refer = useRefer();
  const { data: departments } = useDepartments();
  const [departmentId, setDepartmentId] = useState('');
  const [external, setExternal] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDepartmentId('');
      setExternal('');
      setReason('');
      setError(null);
    }
  }, [open]);

  const ready = (departmentId || external.trim().length >= 2) && reason.trim().length >= 3;
  const submit = () =>
    refer.mutate(
      { patientId: patient.id, tokenId, toDepartmentId: departmentId ? Number(departmentId) : undefined, externalFacility: external.trim() || undefined, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success('Referral recorded');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Refer — ${patient.fullName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={refer.isPending}>
            Record referral
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="To department">
            {(p) => (
              <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">—</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="…or another facility">{(p) => <Input {...p} value={external} onChange={(e) => setExternal(e.target.value)} placeholder="e.g. Children’s Hospital" />}</Field>
        </div>
        <Field label="Reason" required>
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />}
        </Field>
      </div>
    </Dialog>
  );
}
