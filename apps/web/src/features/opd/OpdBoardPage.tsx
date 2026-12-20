import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDepartments } from '@/api/admin';
import { useSessions } from '@/api/opd';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, EmptyState, ErrorState, PageHeader, PageSpinner, Segmented, Select, StatCard } from '@/components/ui';
import { addDaysLocal, formatLocalDate, todayLocal } from '@/lib/format';
import { IssueTokenDialog } from './components/IssueTokenDialog';
import { SessionCard } from './components/SessionCard';

/** Reception / nurse board: every clinic for a day, live. */
export function OpdBoardPage() {
  const user = useUser();
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const [departmentId, setDepartmentId] = useState<number | 'all'>(user.role === 'NURSE' && user.departmentId ? user.departmentId : 'all');
  const [issuing, setIssuing] = useState(false);

  const { data: departments } = useDepartments();
  const sessions = useSessions({ date, departmentId: departmentId === 'all' ? undefined : departmentId });

  const summary = useMemo(() => {
    const list = sessions.data ?? [];
    return {
      late: list.filter((s) => s.status === 'SCHEDULED' && s.isLate).length,
      active: list.filter((s) => s.status === 'ACTIVE').length,
      waiting: list.reduce((n, s) => n + s.counts.waiting, 0),
      total: list.reduce((n, s) => n + s.counts.total - s.counts.cancelled, 0),
      booked: list.reduce((n, s) => n + s.counts.booked, 0),
      seen: list.reduce((n, s) => n + s.counts.done, 0),
    };
  }, [sessions.data]);

  const days = [0, 1, 2, 3].map((d) => addDaysLocal(today, d));

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.fullName}`}
        description={date === today ? "Here's what's happening at the OPD today" : `Bookings for ${formatLocalDate(date)}`}
        actions={
          can(user.role, 'issueTokens') && (
            <Button icon={<Plus className="size-4" />} onClick={() => setIssuing(true)} disabled={!sessions.data?.length}>
              Issue token
            </Button>
          )
        }
      />

      {date === today && sessions.data && (
        <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard solid label="Appointments today" value={summary.total} hint={`${summary.booked} not arrived yet`} icon={<i className="bi bi-calendar-check text-2xl" />} />
          <StatCard label="Waiting now" value={summary.waiting} hint={`${summary.active} clinic(s) running`} icon={<i className="bi bi-people text-2xl" />} />
          <StatCard label="Seen today" value={summary.seen} tone="success" hint="Consultations finished" icon={<i className="bi bi-check2-circle text-2xl" />} />
          <StatCard
            label="Doctors late"
            value={summary.late}
            tone={summary.late ? 'warning' : 'success'}
            hint={summary.late ? 'Booked patients have been told' : 'Everyone on time'}
            icon={<i className="bi bi-alarm text-2xl" />}
          />
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          value={date}
          onChange={setDate}
          options={days.map((d, i) => ({ value: d, label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatLocalDate(d) }))}
        />
        <Select
          aria-label="Department"
          className="w-auto min-w-48"
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
        >
          <option value="all">All departments</option>
          {departments?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </div>

      {sessions.isPending ? (
        <PageSpinner />
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
      ) : sessions.data.length === 0 ? (
        <EmptyState title="No clinics scheduled" description="Clinic sessions are created from doctors’ weekly schedules." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sessions.data.map((s) => (
            <SessionCard key={s.id} session={s} />
          ))}
        </div>
      )}

      <IssueTokenDialog open={issuing} onClose={() => setIssuing(false)} sessions={sessions.data ?? []} />
    </>
  );
}
