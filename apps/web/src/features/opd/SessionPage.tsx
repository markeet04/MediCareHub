import { ArrowLeft, Clock3, MapPin, Plus, Timer } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { SessionDetail } from '@hp/shared';
import { useSession } from '@/api/opd';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, Card, ErrorState, PageHeader, PageSpinner, Segmented } from '@/components/ui';
import { formatLocalDate, formatMinutes, formatTime } from '@/lib/format';
import { IssueTokenDialog } from './components/IssueTokenDialog';
import { QueueControls } from './components/QueueControls';
import { SessionStatusBadge } from './components/StatusBadges';
import { TokenList } from './components/TokenList';
import { useTokenTabs } from './useTokenTabs';

type Tab = 'queue' | 'done' | 'all';

export function SessionPage() {
  const id = Number(useParams().id);
  const session = useSession(id);
  if (session.isPending) return <PageSpinner />;
  if (session.isError) return <ErrorState error={session.error} onRetry={() => void session.refetch()} />;
  return <SessionView session={session.data} />;
}

function SessionView({ session }: { session: SessionDetail }) {
  const user = useUser();
  const [tab, setTab] = useState<Tab>('queue');
  const [issuing, setIssuing] = useState(false);
  const tabs = useTokenTabs(session.tokens);

  return (
    <>
      <PageHeader
        back={
          <Link to="/opd" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft className="size-4" /> OPD board
          </Link>
        }
        title={session.doctor.fullName}
        description={`${session.doctor.specialty} · ${session.department.name} · ${formatLocalDate(session.date)}`}
        actions={
          can(user.role, 'issueTokens') &&
          (session.status === 'SCHEDULED' || session.status === 'ACTIVE') && (
            <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setIssuing(true)}>
              Add patient
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_auto]">
        <Card className="flex flex-wrap items-center gap-x-8 gap-y-3 p-4">
          <SessionStatusBadge session={session} />
          <Info icon={<Clock3 className="size-4" />} label="Clinic" value={`${formatTime(session.scheduledStart)}–${formatTime(session.scheduledEnd)}`} />
          <Info icon={<MapPin className="size-4" />} label="Location" value={session.locationText} />
          <Info icon={<Timer className="size-4" />} label="Avg consult" value={formatMinutes(session.avgConsultMinutes)} />
          {session.nowServing !== null && (
            <div className="ml-auto rounded-xl bg-primary-soft px-4 py-2 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-primary-ink">Now serving</p>
              <p className="text-3xl font-bold tabular-nums text-primary-ink">#{session.nowServing}</p>
            </div>
          )}
        </Card>
        <div className="flex items-center">
          <QueueControls session={session} />
        </div>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'queue', label: 'Queue', count: tabs.queue.length },
              { value: 'done', label: 'Finished', count: tabs.done.length },
              { value: 'all', label: 'All', count: tabs.all.length },
            ]}
          />
          <p className="text-xs text-ink-muted">Wait estimates use this doctor’s real average consultation time.</p>
        </div>
        <TokenList session={session} tokens={tabs[tab]} emptyText={tab === 'queue' ? 'Nobody is waiting.' : 'Nothing here yet.'} />
      </Card>

      <IssueTokenDialog open={issuing} onClose={() => setIssuing(false)} sessions={[session]} defaultSessionId={session.id} />
    </>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-ink-subtle">{icon}</span>
      <div>
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="text-sm font-medium text-ink">{value || '—'}</p>
      </div>
    </div>
  );
}
