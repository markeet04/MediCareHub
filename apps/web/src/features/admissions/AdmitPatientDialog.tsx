import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { normalizePhone, type PatientView } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { useCreateAdmission } from '@/api/admissions';
import { useUser } from '@/auth/AuthProvider';
import { Button, Dialog, Field, InlineError, Input, Select, Toggle } from '@/components/ui';
import { PatientPicker } from '@/features/patients/PatientPicker';
import { errorMessage } from '@/lib/api-client';

/** Admission + the one attendant number that will receive status messages. */
export function AdmitPatientDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useUser();
  const navigate = useNavigate();
  const { data: departments } = useDepartments();
  const create = useCreateAdmission();

  const [patient, setPatient] = useState<PatientView | null>(null);
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [ward, setWard] = useState('');
  const [bed, setBed] = useState('');
  const [attendant, setAttendant] = useState({ name: '', phone: '', relation: 'Husband', whatsappOptIn: true });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPatient(null);
    setWard('');
    setBed('');
    setAttendant({ name: '', phone: '', relation: 'Husband', whatsappOptIn: true });
    setError(null);
    setDepartmentId(user.departmentId ?? '');
  }, [open, user.departmentId]);

  const phoneValid = normalizePhone(attendant.phone) !== null;
  const ready = patient && departmentId && ward.trim() && attendant.name.trim().length >= 2 && phoneValid;

  const submit = () => {
    if (!ready) return;
    setError(null);
    create.mutate(
      { patientId: patient.id, departmentId: Number(departmentId), ward: ward.trim(), bed: bed.trim() || undefined, attendant },
      {
        onSuccess: (a) => {
          toast.success(`${a.patient.fullName} admitted to ${a.ward}`);
          onClose();
          navigate(`/admissions/${a.id}`);
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Admit patient"
      description="Register one attendant number. They will receive status updates on WhatsApp."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={create.isPending}>
            Admit
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <InlineError>{error}</InlineError>}
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Patient *</p>
          <PatientPicker value={patient} onChange={setPatient} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Department" required>
            {(p) => (
              <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Select…</option>
                {departments?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Ward" required>
            {(p) => <Input {...p} value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Labour Ward" />}
          </Field>
          <Field label="Bed">{(p) => <Input {...p} value={bed} onChange={(e) => setBed(e.target.value)} placeholder="L-3" />}</Field>
        </div>
        <fieldset className="space-y-4 rounded-xl border border-border p-4">
          <legend className="px-1 text-sm font-semibold">Attendant</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name" required>
              {(p) => <Input {...p} value={attendant.name} onChange={(e) => setAttendant({ ...attendant, name: e.target.value })} />}
            </Field>
            <Field label="Mobile (WhatsApp)" required error={attendant.phone && !phoneValid ? 'Enter a valid mobile number' : undefined}>
              {(p) => <Input {...p} value={attendant.phone} inputMode="tel" placeholder="0300-1234567" onChange={(e) => setAttendant({ ...attendant, phone: e.target.value })} />}
            </Field>
            <Field label="Relation">
              {(p) => <Input {...p} value={attendant.relation} onChange={(e) => setAttendant({ ...attendant, relation: e.target.value })} />}
            </Field>
          </div>
          <Toggle
            checked={attendant.whatsappOptIn}
            onChange={(v) => setAttendant({ ...attendant, whatsappOptIn: v })}
            label="Attendant agrees to WhatsApp updates"
            description="Ask before switching on. Without consent, updates are logged but not sent."
          />
        </fieldset>
      </div>
    </Dialog>
  );
}
