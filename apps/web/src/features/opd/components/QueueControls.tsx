import { DoorClosed, DoorOpen, Megaphone } from 'lucide-react';
import { useState } from 'react';
import type { SessionDetail } from '@hp/shared';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button } from '@/components/ui';
import { todayLocal } from '@/lib/format';
import { useQueueActions } from '../useQueueActions';
import { CloseSessionDialog } from './CloseSessionDialog';

/** The big buttons: Arrived → Call next → Leaving. Sized for a doctor's phone or the nurse-desk tablet. */
export function QueueControls({ session, size = 'lg' }: { session: SessionDetail; size?: 'lg' | 'xl' }) {
  const user = useUser();
  const { arrive, arriving, callNext, callingNext } = useQueueActions();
  const [closing, setClosing] = useState(false);

  const ownClinic = user.role !== 'DOCTOR' || session.doctor.id === user.id;
  const isToday = session.date === todayLocal();
  if (!ownClinic || !isToday) return null;
  const waiting = session.tokens.filter((t) => t.status === 'WAITING').length;

  return (
    <div className="flex flex-wrap gap-3">
      {session.status === 'SCHEDULED' && can(user.role, 'markArrived') && (
        <Button size={size} variant="success" icon={<DoorOpen className="size-5" />} loading={arriving} onClick={() => arrive(session.id)} className="flex-1 sm:flex-none">
          {user.role === 'DOCTOR' ? 'I have arrived' : 'Doctor arrived'}
        </Button>
      )}
      {session.status === 'ACTIVE' && can(user.role, 'runQueue') && (
        <>
          <Button size={size} icon={<Megaphone className="size-5" />} loading={callingNext} disabled={waiting === 0} onClick={() => callNext(session.id)} className="flex-1 sm:flex-none">
            Call next {waiting > 0 && <span className="rounded-full bg-white/20 px-2 text-sm">{waiting} waiting</span>}
          </Button>
          <Button size={size} variant="secondary" icon={<DoorClosed className="size-5" />} onClick={() => setClosing(true)}>
            Leaving
          </Button>
        </>
      )}
      <CloseSessionDialog session={session} open={closing} onClose={() => setClosing(false)} />
    </div>
  );
}
