import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useOrderTest } from '@/api/clinical';
import { Button, Dialog, Field, InlineError, Input, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';

const COMMON_TESTS = ['CBC (complete blood count)', 'Obstetric ultrasound', 'Urine R/E', 'Blood sugar (random)', 'Hb', 'LFTs', 'RFTs', 'Blood group & Rh'];

interface Props {
  open: boolean;
  onClose: () => void;
  patient: { id: number; fullName: string };
  tokenId?: number;
  admissionId?: number;
}

/** Ordering a test puts the patient on this doctor's "waiting for results" list. */
export function OrderTestDialog({ open, onClose, patient, tokenId, admissionId }: Props) {
  const order = useOrderTest();
  const [testName, setTestName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTestName('');
      setNotes('');
      setError(null);
    }
  }, [open]);

  const submit = () =>
    order.mutate(
      { patientId: patient.id, tokenId, admissionId, testName: testName.trim(), notes: notes.trim() || undefined },
      {
        onSuccess: (o) => {
          toast.success(`${o.testName} ordered`, { description: 'The patient is now on your “waiting for results” list. The lab has been notified.' });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Order a test — ${patient.fullName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={order.isPending} disabled={testName.trim().length < 2}>
            Order test
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <InlineError>{error}</InlineError>}
        <div className="flex flex-wrap gap-2">
          {COMMON_TESTS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTestName(t)}
              className={cn('rounded-full border px-3 py-1 text-sm', testName === t ? 'border-primary bg-primary-soft text-primary-ink' : 'border-border text-ink-muted hover:bg-surface-muted')}
            >
              {t}
            </button>
          ))}
        </div>
        <Field label="Test" required>
          {(p) => <Input {...p} value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="Or type any test" />}
        </Field>
        <Field label="Notes for the lab">{(p) => <Textarea {...p} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />}</Field>
      </div>
    </Dialog>
  );
}
