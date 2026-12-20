import { useState } from 'react';
import { GENDER_LABELS, type MyPatientRow, type RiskAssessmentView } from '@hp/shared';
import { useMyPatients, useRiskAssessment } from '@/api/record';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, ErrorState, PageHeader, PageSpinner, type Tone } from '@/components/ui';
import { formatLongDate } from '@/lib/format';
import { EncounterFormDialog } from './EncounterFormDialog';

const tone = (category: string): Tone => {
  const c = category.toLowerCase();
  return c.includes('low') ? 'success' : c.includes('moderate') || c.includes('slightly') ? 'warning' : c.includes('high') ? 'danger' : 'neutral';
};

/** Port of Blazor's Doctor → AI Predictions (QRISK3-style, FINDRISC, CURB-65 from the latest history). */
export function AiPredictionsPage() {
  const patients = useMyPatients();
  const [selected, setSelected] = useState<MyPatientRow | null>(null);
  const list = patients.data ?? [];

  return (
    <>
      <PageHeader
        title="AI Risk Predictions"
        description="Calculate cardiovascular, diabetes, and pneumonia risk scores for your patients"
        actions={<i className="bi bi-robot hidden text-5xl text-primary opacity-75 md:block" aria-hidden />}
      />
      {patients.isPending ? (
        <PageSpinner label="Loading patients..." />
      ) : patients.isError ? (
        <ErrorState error={patients.error} onRetry={() => void patients.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<i className="bi bi-people text-7xl opacity-50" />}
            title="No Patients Found"
            description="You don't have any assigned patients yet."
            action={
              <Button icon={<i className="bi bi-arrow-clockwise" />} onClick={() => void patients.refetch()}>
                Refresh
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          <div className="card-header flex items-center justify-between border-0 bg-white py-3">
            <div className="flex items-center">
              <i className="bi bi-people-fill me-2 text-primary" />
              <h5 className="mb-0 font-semibold">Select Patient for Risk Assessment</h5>
            </div>
            <Badge tone="primary">{list.length} patients</Badge>
          </div>
          <div>
            {list.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p)}
                className="flex w-full items-center justify-between border-b border-[#f8f9fa] p-6 text-left transition hover:bg-[color-mix(in_srgb,var(--portal)_5%,transparent)] last:border-b-0"
              >
                <div className="flex items-center">
                  <Avatar name={p.fullName} size={48} className="me-3" />
                  <div>
                    <h6 className="mb-1 font-semibold">{p.fullName}</h6>
                    <p className="text-sm text-ink-muted">CNIC: {p.cnic ?? '—'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-end">
                  <div>
                    <p className="text-sm text-ink-muted">Age: {p.age ?? 'N/A'}</p>
                    <p className="text-sm text-ink-muted">{p.gender ? GENDER_LABELS[p.gender] : ''}</p>
                    <p className="text-xs text-ink-subtle">{p.historyEntries ? `${p.historyEntries} history entr${p.historyEntries === 1 ? 'y' : 'ies'}` : 'No history yet'}</p>
                  </div>
                  <i className="bi bi-chevron-right text-ink-muted" />
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}
      <RiskDialog patient={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function RiskDialog({ patient, onClose }: { patient: MyPatientRow | null; onClose: () => void }) {
  const risk = useRiskAssessment(patient?.id ?? null);
  const [adding, setAdding] = useState(false);
  const r = risk.data;

  return (
    <>
      <Dialog open={!!patient} onClose={onClose} size="xl" title={<span className="font-bold">AI Risk Assessment</span>} description={patient?.fullName}>
        {risk.isPending ? (
          <PageSpinner label="Calculating risk scores..." />
        ) : r ? (
          <Assessment r={r} />
        ) : (
          <EmptyState
            icon={<i className="bi bi-clipboard-x text-7xl opacity-50" />}
            title="No Patient History Available"
            description="Risk calculations require patient history data."
            action={
              <Button icon={<i className="bi bi-plus-circle" />} onClick={() => setAdding(true)}>
                Add History Entry
              </Button>
            }
          />
        )}
      </Dialog>
      {patient && <EncounterFormDialog open={adding} onClose={() => setAdding(false)} patient={patient} />}
    </>
  );
}

function RiskCard({ color, title, icon, value, caption, category, extra }: { color: string; title: string; icon: string; value: string; caption: string; category: string; extra?: string }) {
  return (
    <div className="card h-full border-0" style={{ background: `linear-gradient(135deg, ${color}0d 0%, ${color}1a 100%)`, borderLeft: `4px solid ${color}` }}>
      <div className="card-body p-6">
        <div className="mb-3 flex items-center justify-between">
          <h6 className="mb-0 font-semibold" style={{ color }}>
            {title}
          </h6>
          <span className="flex size-8 items-center justify-center rounded-full" style={{ backgroundColor: `${color}1a`, color }}>
            <i className={`bi ${icon}`} />
          </span>
        </div>
        <h2 className="mb-1 text-4xl font-bold" style={{ color }}>
          {value}
        </h2>
        <p className="mb-2 text-sm text-ink-muted">{caption}</p>
        <Badge tone={tone(category)}>{category}</Badge>
        {extra && <p className="mt-2 text-sm text-ink-muted">{extra}</p>}
      </div>
    </div>
  );
}

function Assessment({ r }: { r: RiskAssessmentView }) {
  const h = r.basedOn;
  const ratio = h.totalCholesterol != null && h.hdlCholesterol ? (h.totalCholesterol / h.hdlCholesterol).toFixed(1) : 'N/A';
  const facts: Array<[string, string]> = [
    ['BMI', h.bmi?.toFixed(1) ?? 'N/A'],
    ['Blood Pressure', h.bloodPressure ?? 'N/A'],
    ['Pulse', h.pulseBpm != null ? `${h.pulseBpm} bpm` : 'N/A'],
    ['Temperature', h.temperatureC != null ? `${h.temperatureC.toFixed(1)}°C` : 'N/A'],
    ['Ethnicity', h.ethnicity ?? 'N/A'],
    ['Smoking', h.smokingStatus ?? 'N/A'],
    ['Cholesterol/HDL', ratio],
    ['Waist (cm)', h.waistCm != null ? String(Math.round(h.waistCm)) : 'N/A'],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <RiskCard color="#dc3545" title="Cardiovascular Risk" icon="bi-heart-fill" value={`${r.cardiovascular.riskPct.toFixed(1)}%`} caption="10-year CVD risk" category={r.cardiovascular.category} />
        <RiskCard
          color="#e0a800"
          title="Diabetes Risk"
          icon="bi-droplet-fill"
          value={`${r.diabetes.riskPct.toFixed(1)}%`}
          caption="10-year Type 2 diabetes risk"
          category={r.diabetes.category}
          extra={`FINDRISC Score: ${r.diabetes.points}/26`}
        />
        <RiskCard
          color="#0aa2c0"
          title="Pneumonia Risk"
          icon="bi-lungs-fill"
          value={`${r.pneumonia.mortalityPct.toFixed(1)}%`}
          caption="30-day mortality risk"
          category={r.pneumonia.category}
          extra={`CURB-65 Score: ${r.pneumonia.score}/5`}
        />
      </div>

      <div className="alert alert-info mb-0 flex items-start border-0">
        <i className="bi bi-info-circle-fill me-2 mt-1" />
        <div>
          <h6 className="mb-1 font-semibold">Clinical Recommendation</h6>
          <p className="mb-0">{r.pneumonia.recommendation}</p>
        </div>
      </div>

      {r.assumptions.length > 0 && (
        <div className="alert alert-warning mb-0 border-0 text-sm">
          <i className="bi bi-exclamation-triangle me-2" />
          Missing from the latest history entry, so defaults were used: {r.assumptions.join('; ')}.
        </div>
      )}

      <div className="card border-0 bg-[#f8f9fa]">
        <div className="card-body p-6">
          <h6 className="mb-3 font-semibold">Latest Patient History</h6>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {facts.map(([label, value]) => (
              <div key={label} className="p-2 text-center">
                <div className="text-sm text-ink-muted">{label}</div>
                <div className="font-semibold">{value}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t border-white pt-3">
            <small className="text-ink-muted">
              Last updated: {formatLongDate(h.encounterAt)} · by {h.doctor.fullName}
            </small>
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-ink-subtle">Screening estimates to support clinical judgement — not a diagnosis.</p>
    </div>
  );
}
