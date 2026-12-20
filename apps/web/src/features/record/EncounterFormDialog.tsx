import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DIABETES_OPTIONS, ETHNICITY_OPTIONS, SMOKING_OPTIONS, type EncounterInput, type EncounterView } from '@hp/shared';
import { useSaveEncounter, useVisits } from '@/api/record';
import { Button, Dialog, Field, InlineError, Input, Select, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatLongDate } from '@/lib/format';

const NUMBERS = ['weightKg', 'heightCm', 'temperatureC', 'pulseBpm', 'respiratoryRate', 'oxygenSatPct', 'totalCholesterol', 'hdlCholesterol', 'waistCm', 'bloodUreaMmolPerL'] as const;
const FLAGS = [
  ['familyCvdHistory', 'Family history of cardiovascular disease'],
  ['onBpMedication', 'On blood pressure medication'],
  ['onStatin', 'On statin medication'],
  ['physicalActivity', 'Regular physical activity (30+ min/day)'],
  ['eatsVegetablesDaily', 'Eats vegetables daily'],
  ['highBloodGlucoseHx', 'History of high blood glucose'],
  ['familyDiabetesHistory', 'Family history of diabetes'],
  ['confusion', 'Confusion present'],
] as const;

type NumberKey = (typeof NUMBERS)[number];
type FlagKey = (typeof FLAGS)[number][0];
interface FormState {
  encounterAt: string;
  tokenId: string;
  symptoms: string;
  notes: string;
  bloodPressure: string;
  ethnicity: string;
  smokingStatus: string;
  diabetesType: string;
  numbers: Record<NumberKey, string>;
  flags: Record<FlagKey, boolean>;
}

/** "YYYY-MM-DDTHH:mm" in the browser's time, for <input type="datetime-local">. */
const toLocalInput = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function initial(e?: EncounterView | null): FormState {
  return {
    encounterAt: toLocalInput(e?.encounterAt),
    tokenId: e?.tokenId ? String(e.tokenId) : '',
    symptoms: e?.symptoms ?? '',
    notes: e?.notes ?? '',
    bloodPressure: e?.bloodPressure ?? '',
    ethnicity: e?.ethnicity ?? '',
    smokingStatus: e?.smokingStatus ?? '',
    diabetesType: e?.diabetesType ?? '',
    numbers: Object.fromEntries(NUMBERS.map((k) => [k, e?.[k] == null ? '' : String(e[k])])) as Record<NumberKey, string>,
    flags: Object.fromEntries(FLAGS.map(([k]) => [k, e?.[k] ?? false])) as Record<FlagKey, boolean>,
  };
}

const bmiOf = (w: string, h: string) => {
  const kg = Number(w);
  const m = Number(h) / 100;
  return kg > 0 && m > 0 ? (kg / (m * m)).toFixed(1) : '';
};

interface Props {
  open: boolean;
  onClose: () => void;
  patient: { id: number; fullName: string };
  /** Existing entry to edit; a new entry otherwise. */
  encounter?: EncounterView | null;
}

/** Blazor's "Add / Edit Medical History" modal: symptoms, notes, vitals and risk factors. */
export function EncounterFormDialog({ open, onClose, patient, encounter }: Props) {
  const save = useSaveEncounter();
  const visits = useVisits(open ? patient.id : null);
  const [f, setF] = useState<FormState>(() => initial(encounter));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setF(initial(encounter));
      setError(null);
    }
  }, [open, encounter]);

  const setNum = (k: NumberKey) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, numbers: { ...s.numbers, [k]: e.target.value } }));
  const text = (v: string) => v.trim() || null;

  const submit = () => {
    const body: EncounterInput = {
      encounterAt: new Date(f.encounterAt).toISOString(),
      tokenId: f.tokenId ? Number(f.tokenId) : null,
      symptoms: text(f.symptoms),
      notes: text(f.notes),
      bloodPressure: text(f.bloodPressure),
      ethnicity: f.ethnicity || null,
      smokingStatus: f.smokingStatus || null,
      diabetesType: f.diabetesType || null,
      ...Object.fromEntries(NUMBERS.map((k) => [k, f.numbers[k] === '' ? null : Number(f.numbers[k])])),
      ...f.flags,
    };
    save.mutate(
      { ...body, patientId: patient.id, id: encounter?.id },
      {
        onSuccess: () => {
          toast.success(encounter ? 'Medical history updated' : 'Medical history saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  const num = (k: NumberKey, label: string, step = '0.1') => (
    <Field label={label}>{(p) => <Input {...p} type="number" step={step} value={f.numbers[k]} onChange={setNum(k)} />}</Field>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      tone="primary"
      title={
        <>
          <i className="bi bi-plus-circle me-2" />
          {encounter ? 'Edit Medical History' : 'Add Medical History'}
        </>
      }
      description={patient.fullName}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending} icon={<i className="bi bi-check-circle" />}>
            {encounter ? 'Update' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Encounter Date">
            {(p) => <Input {...p} type="datetime-local" value={f.encounterAt} onChange={(e) => setF({ ...f, encounterAt: e.target.value })} />}
          </Field>
          <Field label="Visit (optional)">
            {(p) => (
              <Select {...p} value={f.tokenId} onChange={(e) => setF({ ...f, tokenId: e.target.value })}>
                <option value="">Not linked to a visit</option>
                {visits.data?.map((v) => (
                  <option key={v.tokenId} value={v.tokenId}>
                    {formatLongDate(v.date)} — token #{v.tokenNo}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Symptoms">
          {(p) => <Textarea {...p} rows={3} value={f.symptoms} onChange={(e) => setF({ ...f, symptoms: e.target.value })} placeholder="Describe patient symptoms..." />}
        </Field>
        <Field label="Clinical Notes">
          {(p) => <Textarea {...p} rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Clinical observations, diagnosis, treatment plan..." />}
        </Field>

        <h6 className="mb-0 font-semibold text-primary">Vital Signs</h6>
        <div className="grid gap-4 md:grid-cols-4">
          {num('weightKg', 'Weight (kg)')}
          {num('heightCm', 'Height (cm)')}
          <Field label="BMI">{(p) => <Input {...p} value={bmiOf(f.numbers.weightKg, f.numbers.heightCm)} readOnly tabIndex={-1} />}</Field>
          {num('temperatureC', 'Temperature (°C)')}
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {num('pulseBpm', 'Pulse (BPM)', '1')}
          <Field label="Blood Pressure">
            {(p) => <Input {...p} value={f.bloodPressure} onChange={(e) => setF({ ...f, bloodPressure: e.target.value })} placeholder="120/80" />}
          </Field>
          {num('respiratoryRate', 'Respiratory Rate', '1')}
          {num('oxygenSatPct', 'Oxygen Saturation (%)')}
        </div>

        <h6 className="mb-0 mt-2 font-semibold text-primary">Risk Assessment Factors</h6>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Ethnicity">
            {(p) => (
              <Select {...p} value={f.ethnicity} onChange={(e) => setF({ ...f, ethnicity: e.target.value })}>
                <option value="">Select...</option>
                {ETHNICITY_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Smoking Status">
            {(p) => (
              <Select {...p} value={f.smokingStatus} onChange={(e) => setF({ ...f, smokingStatus: e.target.value })}>
                <option value="">Select...</option>
                {SMOKING_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Diabetes Type">
            {(p) => (
              <Select {...p} value={f.diabetesType} onChange={(e) => setF({ ...f, diabetesType: e.target.value })}>
                {DIABETES_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {num('totalCholesterol', 'Total Cholesterol')}
          {num('hdlCholesterol', 'HDL Cholesterol')}
          {num('waistCm', 'Waist (cm)')}
          {num('bloodUreaMmolPerL', 'Blood Urea (mmol/L)')}
        </div>

        <h6 className="mb-0 mt-2 font-semibold text-primary">Medical History &amp; Risk Factors</h6>
        <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
          {FLAGS.map(([k, label]) => (
            <div key={k} className="form-check">
              <input
                id={`flag-${k}`}
                className="form-check-input"
                type="checkbox"
                checked={f.flags[k]}
                onChange={(e) => setF((s) => ({ ...s, flags: { ...s.flags, [k]: e.target.checked } }))}
              />
              <label htmlFor={`flag-${k}`} className="form-check-label">
                {label}
              </label>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
