import { CalendarX2, CheckCircle2, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { SessionView, TokenView } from '@hp/shared';
import { ClinicalActions } from '@/features/clinical/ClinicalActions';
import { useLabOrders } from '@/api/clinical';
import { useMySessions, useSession } from '@/api/opd';
import { useUser } from '@/auth/AuthProvider';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageSpinner, Segmented, StatCard } from '@/components/ui';
import { formatMinutes, formatPhone, formatTime } from '@/lib/format';
import { QueueControls } from './components/QueueControls';
import { SessionStatusBadge } from './components/StatusBadges';
import { TokenList } from './components/TokenList';
import { useTokenTabs } from './useTokenTabs';
import { useQueueActions } from './useQueueActions';

/** Doctor's phone screen: check in, see who is with you, call the next patient. */
export function MyClinicPage() {
  const user = useUser();
  const sessions = useMySessions();
  const [selected, setSelected] = useState<number | null>(null);

  if (sessions.isPending) return <PageSpinner />;
  if (sessions.isError) return <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />;

  const list = sessions.data;
  const current = list.find((s) => s.id === selected) ?? list.find((s) => s.status === 'ACTIVE') ?? list.find((s) => s.status === 'SCHEDULED') ?? list[0];

  return (
    <>
      <PageHeader title={`Good ${greeting()}, ${user.fullName.replace(/^Dr\.?\s*/i, 'Dr. ')}`} description="Here's your patient overview for today" />
      <DoctorKpis sessions={list} />
      {list.length === 0 || !current ? (
        <EmptyState icon={<CalendarX2 className="size-6" />} title="No clinic scheduled for you today" />
      ) : (
        <>
          {list.length > 1 && (
            <Segmented
              className="mb-4"
              value={String(current.id)}
              onChange={(v) => setSelected(Number(v))}
              options={list.map((s) => ({ value: String(s.id), label: `${formatTime(s.scheduledStart)} · ${s.department.name}` }))}
            />
          )}
          <ClinicPanel summary={current} />
        </>
      )}
    </>
  );
}

function ClinicPanel({ summary }: { summary: SessionView }) {
  const detail = useSession(summary.id);
  const [tab, setTab] = useState<'queue' | 'done'>('queue');
  const tabs = useTokenTabs(detail.data?.tokens ?? []);
  if (detail.isPending) return <PageSpinner />;
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const session = detail.data;
  const current = session.tokens.find((t) => t.status === 'IN_CONSULT') ?? session.tokens.find((t) => t.status === 'CALLED');

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">
              {session.department.name}
              {session.room ? ` · ${session.room}` : ''}
            </p>
            <p className="flex items-center gap-1 text-sm text-ink-muted">
              <Clock3 className="size-3.5" /> {formatTime(session.scheduledStart)}–{formatTime(session.scheduledEnd)}
            </p>
          </div>
          <SessionStatusBadge session={session} />
        </div>
        {session.status === 'SCHEDULED' && session.lateNotifiedAt && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
            {session.counts.booked + session.counts.waiting} booked patients were told you are running late. Tapping “I have arrived” lets them know you’re here.
          </p>
        )}
        <QueueControls session={session} size="xl" />
      </Card>

      {current && <CurrentPatient token={current} session={session} />}

      <Card>
        <div className="border-b border-border px-4 py-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'queue', label: 'Queue', count: tabs.queue.length },
              { value: 'done', label: 'Seen', count: tabs.done.length },
            ]}
          />
        </div>
        <TokenList session={session} tokens={tabs[tab]} emptyText={tab === 'queue' ? 'Nobody is waiting.' : 'No patients seen yet.'} />
      </Card>
    </div>
  );
}

function CurrentPatient({ token, session }: { token: TokenView; session: SessionView }) {
  const { act, pendingTokenId } = useQueueActions();
  const busy = pendingTokenId === token.id;
  return (
    <Card className="border-success/40 bg-success-soft/40 p-4">
      <div className="flex items-center gap-4">
        <div className="rounded-2xl bg-success px-4 py-2 text-center text-white">
          <p className="text-[10px] font-semibold uppercase">Token</p>
          <p className="text-3xl font-bold tabular-nums">#{token.tokenNo}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{token.patient.fullName}</p>
          <p className="text-sm text-ink-muted">
            {formatPhone(token.patient.phone)}
            {token.reason ? ` · ${token.reason}` : ''}
          </p>
          <Badge tone={token.status === 'IN_CONSULT' ? 'success' : 'warning'} className="mt-1">
            {token.status === 'IN_CONSULT' ? `With you since ${formatTime(token.consultStartedAt)}` : `Called ${formatTime(token.calledAt)} — on the way`}
          </Badge>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {token.status === 'CALLED' ? (
          <>
            <Button size="xl" loading={busy} onClick={() => act(token, 'start')}>
              Patient is here
            </Button>
            <Button size="xl" variant="secondary" loading={busy} onClick={() => act(token, 'no-show')}>
              No-show
            </Button>
          </>
        ) : (
          <Button size="xl" variant="success" className="col-span-2" icon={<CheckCircle2 className="size-5" />} loading={busy} onClick={() => act(token, 'complete')}>
            Finish consultation
          </Button>
        )}
      </div>
      {token.status === 'IN_CONSULT' && token.consultStartedAt && (
        <p className="mt-2 text-center text-xs text-ink-muted">Consultation time so far: {formatMinutes((Date.now() - new Date(token.consultStartedAt).getTime()) / 60_000)}</p>
      )}
      {token.status === 'IN_CONSULT' && (
        <div className="mt-4 border-t border-success/30 pt-4">
          <ClinicalActions patient={token.patient} doctorId={session.doctor.id} tokenId={token.id} sessionId={session.id} />
          {token.pendingResults > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              {token.pendingResults} test result(s) pending from this visit — see <Link to="/results" className="text-primary-ink underline">Lab Orders</Link>.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

/** KPI row from the Blazor doctor dashboard (Today's Appointments, Assigned Patients…). */
function DoctorKpis({ sessions }: { sessions: SessionView[] }) {
  const results = useLabOrders({ mine: true, open: true, pageSize: 1 });
  const sum = (k: keyof SessionView['counts']) => sessions.reduce((n, s) => n + s.counts[k], 0);
  return (
    <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard solid label="Appointments today" value={sum('total') - sum('cancelled')} hint={`${sessions.length} clinic(s) today`} icon={<i className="bi bi-calendar-check text-2xl" />} />
      <StatCard label="Waiting for you" value={sum('waiting')} hint="Checked in at reception" icon={<i className="bi bi-people text-2xl" />} />
      <StatCard label="Seen today" value={sum('done')} tone="success" hint="Consultations finished" icon={<i className="bi bi-check2-circle text-2xl" />} />
      <StatCard label="Waiting for results" value={results.data?.total ?? '—'} tone="warning" hint="Tests you ordered" icon={<i className="bi bi-hourglass-split text-2xl" />} />
    </div>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}
