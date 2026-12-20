import { CalendarPlus, FlaskConical, Pill, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui';
import { FollowUpDialog } from './FollowUpDialog';
import { OrderTestDialog } from './OrderTestDialog';
import { PrescribeDialog } from './PrescribeDialog';
import { ReferDialog } from './ReferDialog';

interface Props {
  patient: { id: number; fullName: string };
  doctorId: number;
  tokenId?: number;
  admissionId?: number;
  sessionId?: number;
  size?: 'sm' | 'md' | 'lg';
}

type Open = 'test' | 'rx' | 'refer' | 'followup' | null;

/** The doctor's four clinical actions for the patient in front of them. */
export function ClinicalActions({ patient, doctorId, tokenId, admissionId, sessionId, size = 'md' }: Props) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button size={size} variant="secondary" icon={<FlaskConical className="size-4" />} onClick={() => setOpen('test')}>
          Order test
        </Button>
        <Button size={size} variant="secondary" icon={<Pill className="size-4" />} onClick={() => setOpen('rx')}>
          Prescribe
        </Button>
        <Button size={size} variant="secondary" icon={<Send className="size-4" />} onClick={() => setOpen('refer')}>
          Refer
        </Button>
        <Button size={size} variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => setOpen('followup')}>
          Follow-up
        </Button>
      </div>
      <OrderTestDialog open={open === 'test'} onClose={close} patient={patient} tokenId={tokenId} admissionId={admissionId} />
      <PrescribeDialog open={open === 'rx'} onClose={close} patient={patient} tokenId={tokenId} admissionId={admissionId} />
      <ReferDialog open={open === 'refer'} onClose={close} patient={patient} tokenId={tokenId} />
      <FollowUpDialog open={open === 'followup'} onClose={close} doctorId={doctorId} patient={patient} excludeSessionId={sessionId} />
    </>
  );
}
