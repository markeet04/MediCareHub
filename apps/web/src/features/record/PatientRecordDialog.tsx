import { useState } from 'react';
import type { EncounterView, MyPatientRow } from '@hp/shared';
import { useEncounters } from '@/api/record';
import { useUser } from '@/auth/AuthProvider';
import { Badge, Button, Dialog, EmptyState, KeyValue, PageSpinner, Table, Td, Th, Tr } from '@/components/ui';
import { formatLongDate, formatTime } from '@/lib/format';
import { EncounterFormDialog } from './EncounterFormDialog';
import { GenderBadge } from './GenderBadge';

/** Blazor's "Patient Details" modal: patient information, then the medical history entries. */
export function PatientRecordDialog({ patient, onClose }: { patient: MyPatientRow | null; onClose: () => void }) {
  const user = useUser();
  const history = useEncounters(patient?.id ?? null);
  const [editing, setEditing] = useState<EncounterView | 'new' | null>(null);
  const [viewing, setViewing] = useState<EncounterView | null>(null);
  const entries = history.data ?? [];

  return (
    <>
      <Dialog
        open={!!patient}
        onClose={onClose}
        size="xl"
        tone="primary"
        title={
          <>
            <i className="bi bi-person-circle me-2" />
            Patient Details - {patient?.fullName}
          </>
        }
        footer={
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        }
      >
        {patient && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="card border-0 bg-[#f8f9fa]">
                <div className="card-body">
                  <h6 className="mb-3 font-semibold text-primary">
                    <i className="bi bi-person-badge me-2" />
                    Patient Information
                  </h6>
                  <dl className="grid grid-cols-2 gap-3">
                    <KeyValue label="Patient ID">{patient.id}</KeyValue>
                    <KeyValue label="CNIC">{patient.cnic ?? '—'}</KeyValue>
                    <KeyValue label="Date of Birth">{formatLongDate(patient.dateOfBirth)}</KeyValue>
                    <KeyValue label="Age">{patient.age != null ? `${patient.age} years` : '—'}</KeyValue>
                    <KeyValue label="Gender">
                      <GenderBadge gender={patient.gender} />
                    </KeyValue>
                    <KeyValue label="Phone">{patient.phone}</KeyValue>
                  </dl>
                </div>
              </div>
              <div className="card border-0 bg-[#f8f9fa]">
                <div className="card-body">
                  <div className="mb-3 flex items-center justify-between">
                    <h6 className="mb-0 font-semibold text-primary">
                      <i className="bi bi-clock-history me-2" />
                      Medical History
                    </h6>
                    {user.role === 'DOCTOR' && (
                      <Button size="sm" icon={<i className="bi bi-plus-circle" />} onClick={() => setEditing('new')}>
                        Add Entry
                      </Button>
                    )}
                  </div>
                  <small className="text-ink-muted">{entries.length ? `${entries.length} entries found` : 'No medical history recorded'}</small>
                </div>
              </div>
            </div>

            {history.isPending ? (
              <PageSpinner label="Loading medical history..." />
            ) : entries.length ? (
              <div className="card border-0">
                <div className="card-header border-b bg-white">
                  <h6 className="mb-0 text-primary">Medical History Entries</h6>
                </div>
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Symptoms</Th>
                      <Th>Vitals</Th>
                      <Th>Notes</Th>
                      <Th className="text-end">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((h) => (
                      <Tr key={h.id}>
                        <Td>
                          <small className="block font-bold">{formatLongDate(h.encounterAt)}</small>
                          <small className="text-ink-muted">{formatTime(h.encounterAt)}</small>
                        </Td>
                        <Td>
                          <small>{h.symptoms || 'Not recorded'}</small>
                        </Td>
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            {h.temperatureC != null && <Badge>Temp: {h.temperatureC}°C</Badge>}
                            {h.pulseBpm != null && <Badge>Pulse: {h.pulseBpm} BPM</Badge>}
                            {h.bloodPressure && <Badge>BP: {h.bloodPressure}</Badge>}
                            {h.temperatureC == null && h.pulseBpm == null && !h.bloodPressure && <small className="text-ink-muted">Not recorded</small>}
                          </div>
                        </Td>
                        <Td>
                          <small>{h.notes ? (h.notes.length > 50 ? `${h.notes.slice(0, 50)}...` : h.notes) : 'No notes'}</small>
                        </Td>
                        <Td className="whitespace-nowrap text-end">
                          {(h.doctor.id === user.id || user.role === 'ADMIN') && (
                            <button className="btn btn-sm btn-outline-primary me-1" aria-label="Edit entry" onClick={() => setEditing(h)}>
                              <i className="bi bi-pencil" />
                            </button>
                          )}
                          <button className="btn btn-sm btn-outline-info" aria-label="View entry" onClick={() => setViewing(h)}>
                            <i className="bi bi-eye" />
                          </button>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <EmptyState
                icon={<i className="bi bi-journal-medical text-5xl" />}
                title="No Medical History"
                description="No medical history entries found for this patient."
                action={
                  user.role === 'DOCTOR' && (
                    <Button icon={<i className="bi bi-plus-circle" />} onClick={() => setEditing('new')}>
                      Add First Entry
                    </Button>
                  )
                }
              />
            )}
          </div>
        )}
      </Dialog>

      {patient && (
        <EncounterFormDialog open={editing !== null} onClose={() => setEditing(null)} patient={patient} encounter={editing === 'new' ? null : editing} />
      )}
      <EncounterViewDialog entry={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

const yes = (v: boolean | null) => (v == null ? '—' : v ? 'Yes' : 'No');

function EncounterViewDialog({ entry: h, onClose }: { entry: EncounterView | null; onClose: () => void }) {
  return (
    <Dialog open={!!h} onClose={onClose} size="lg" title={h ? `Medical History — ${formatLongDate(h.encounterAt)}, ${formatTime(h.encounterAt)}` : ''} description={h ? `Recorded by ${h.doctor.fullName}` : undefined}>
      {h && (
        <div className="space-y-5">
          <section>
            <h6 className="font-semibold text-primary">Symptoms</h6>
            <p className="whitespace-pre-wrap">{h.symptoms || 'Not recorded'}</p>
          </section>
          <section>
            <h6 className="font-semibold text-primary">Clinical Notes</h6>
            <p className="whitespace-pre-wrap">{h.notes || 'No notes'}</p>
          </section>
          <section>
            <h6 className="mb-2 font-semibold text-primary">Vital Signs</h6>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <KeyValue label="Weight">{h.weightKg != null ? `${h.weightKg} kg` : '—'}</KeyValue>
              <KeyValue label="Height">{h.heightCm != null ? `${h.heightCm} cm` : '—'}</KeyValue>
              <KeyValue label="BMI">{h.bmi ?? '—'}</KeyValue>
              <KeyValue label="Temperature">{h.temperatureC != null ? `${h.temperatureC} °C` : '—'}</KeyValue>
              <KeyValue label="Pulse">{h.pulseBpm != null ? `${h.pulseBpm} BPM` : '—'}</KeyValue>
              <KeyValue label="Blood Pressure">{h.bloodPressure ?? '—'}</KeyValue>
              <KeyValue label="Respiratory Rate">{h.respiratoryRate ?? '—'}</KeyValue>
              <KeyValue label="Oxygen Saturation">{h.oxygenSatPct != null ? `${h.oxygenSatPct}%` : '—'}</KeyValue>
            </dl>
          </section>
          <section>
            <h6 className="mb-2 font-semibold text-primary">Risk Factors</h6>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <KeyValue label="Ethnicity">{h.ethnicity ?? '—'}</KeyValue>
              <KeyValue label="Smoking">{h.smokingStatus ?? '—'}</KeyValue>
              <KeyValue label="Diabetes">{h.diabetesType ?? 'None'}</KeyValue>
              <KeyValue label="Cholesterol / HDL">{h.totalCholesterol != null ? `${h.totalCholesterol} / ${h.hdlCholesterol ?? '—'}` : '—'}</KeyValue>
              <KeyValue label="Waist">{h.waistCm != null ? `${h.waistCm} cm` : '—'}</KeyValue>
              <KeyValue label="Blood Urea">{h.bloodUreaMmolPerL != null ? `${h.bloodUreaMmolPerL} mmol/L` : '—'}</KeyValue>
              <KeyValue label="Family CVD history">{yes(h.familyCvdHistory)}</KeyValue>
              <KeyValue label="On BP medication">{yes(h.onBpMedication)}</KeyValue>
              <KeyValue label="On statin">{yes(h.onStatin)}</KeyValue>
              <KeyValue label="Physically active">{yes(h.physicalActivity)}</KeyValue>
              <KeyValue label="Vegetables daily">{yes(h.eatsVegetablesDaily)}</KeyValue>
              <KeyValue label="High glucose history">{yes(h.highBloodGlucoseHx)}</KeyValue>
              <KeyValue label="Family diabetes history">{yes(h.familyDiabetesHistory)}</KeyValue>
              <KeyValue label="Confusion">{yes(h.confusion)}</KeyValue>
            </dl>
          </section>
        </div>
      )}
    </Dialog>
  );
}

