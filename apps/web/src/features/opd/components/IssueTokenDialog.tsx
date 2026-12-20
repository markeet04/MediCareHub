import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BOOKING_CHANNEL_LABELS, type BookingChannel, type PatientView, type SessionView } from '@hp/shared';
import { useIssueToken } from '@/api/opd';
import { Button, Dialog, Field, InlineError, Input, Segmented, Select } from '@/components/ui';
import { PatientPicker } from '@/features/patients/PatientPicker';
import { errorMessage } from '@/lib/api-client';
import { formatMinutes, formatTime, todayLocal } from '@/lib/format';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Clinics to choose from; if one is given it is preselected. */
  sessions: SessionView[];
  defaultSessionId?: number;
}

/** Book a patient into a clinic (reception / phone) or add a walk-in to today's queue. */
export function IssueTokenDialog({ open, onClose, sessions, defaultSessionId }: Props) {
  const issue = useIssueToken();
  const [sessionId, setSessionId] = useState<number | undefined>(defaultSessionId);
  const [patient, setPatient] = useState<PatientView | null>(null);
  const [channel, setChannel] = useState<BookingChannel>('WALK_IN');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const bookable = sessions.filter((s) => s.status === 'SCHEDULED' || s.status === 'ACTIVE');
  const session = bookable.find((s) => s.id === sessionId);
  const isToday = session?.date === todayLocal();

  useEffect(() => {
    if (!open) return;
    setSessionId(defaultSessionId ?? bookable[0]?.id);
    setPatient(null);
    setReason('');
    setError(null);
  }, [open, defaultSessionId]);

  useEffect(() => {
    if (!isToday && channel === 'WALK_IN') setChannel('RECEPTION');
  }, [isToday, channel]);

  const submit = () => {
    if (!sessionId || !patient) return;
    setError(null);
    issue.mutate(
      { sessionId, patientId: patient.id, channel, reason: reason.trim() || undefined },
      {
        onSuccess: (t) => {
          toast.success(`Token #${t.tokenNo} issued to ${t.patient.fullName}`, {
            description: t.patient.whatsappOptIn
              ? `WhatsApp confirmation with location and ~${formatMinutes(t.etaMinutes)} wait sent.`
              : 'No WhatsApp consent — please tell the patient their token number.',
          });
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  const channels: BookingChannel[] = isToday ? ['WALK_IN', 'RECEPTION', 'PHONE'] : ['RECEPTION', 'PHONE'];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Issue token"
      description="The patient gets their token, the doctor’s location and a wait estimate on WhatsApp."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={issue.isPending} disabled={!sessionId || !patient}>
            Issue token
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <InlineError>{error}</InlineError>}
        <Field label="Clinic" required>
          {(p) => (
            <Select {...p} value={sessionId ?? ''} onChange={(e) => setSessionId(Number(e.target.value) || undefined)}>
              {bookable.length === 0 && <option value="">No open clinics</option>}
              {bookable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.doctor.fullName} — {s.department.name}, {formatTime(s.scheduledStart)} ({s.counts.total} booked)
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="space-y-1.5">
          <p className="text-sm font-medium">Patient *</p>
          <PatientPicker value={patient} onChange={setPatient} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">How did they book?</p>
            <Segmented value={channel} onChange={setChannel} options={channels.map((c) => ({ value: c, label: BOOKING_CHANNEL_LABELS[c] }))} />
            {channel === 'WALK_IN' && <p className="text-xs text-ink-muted">Walk-ins are checked in immediately.</p>}
          </div>
          <Field label="Reason for visit">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" />}</Field>
        </div>
      </div>
    </Dialog>
  );
}
