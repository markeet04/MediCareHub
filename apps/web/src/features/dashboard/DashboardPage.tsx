import { AlarmClock, Clock3, DoorOpen, FileHeart, FlaskConical, MessageCircle, MessageSquareWarning, Pill, Star, Stethoscope, Users, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { DateRangeQuery } from '@hp/shared';
import { useSettings } from '@/api/admin';
import { useUser } from '@/auth/AuthProvider';
import { useClinicalActivity } from '@/api/clinical';
import { useComplaintsReport, useOverview, usePunctuality, useWaitTimes } from '@/api/dashboard';
import { Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageSpinner, Segmented, StatCard, Table, Td, Th, Tr } from '@/components/ui';
import { addDaysLocal, formatLocalDate, formatMinutes, todayLocal } from '@/lib/format';
import { Columns, HorizontalBars, TrendLine } from './charts';

type RangeKey = '7' | '30' | '90';

export function DashboardPage() {
  const [rangeKey, setRangeKey] = useState<RangeKey>('30');
  const to = todayLocal();
  const range: DateRangeQuery = { from: addDaysLocal(to, -(Number(rangeKey) - 1)), to };
  const user = useUser();

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.fullName}`}
        description="Here's what's happening with your hospital today"
        actions={
          <Segmented
            value={rangeKey}
            onChange={setRangeKey}
            options={[
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
            ]}
          />
        }
      />
      <div className="space-y-6">
        <Overview range={range} />
        <Punctuality range={range} />
        <ClinicalActivity range={range} />
        <div className="grid gap-6 xl:grid-cols-2">
          <WaitTimes range={range} />
          <Complaints range={range} />
        </div>
      </div>
    </>
  );
}

function Overview({ range }: { range: DateRangeQuery }) {
  const overview = useOverview(range);
  if (overview.isPending) return <PageSpinner />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const o = overview.data;
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4 [&>a>div]:h-full">
      <StatCard solid label="Clinics today" value={o.today.sessions} hint={`${o.today.activeSessions} running now`} icon={<Stethoscope className="size-4" />} />
      <StatCard
        label="Doctors late today"
        value={o.today.lateSessions}
        tone={o.today.lateSessions ? 'warning' : 'success'}
        hint="Past the late threshold"
        icon={<AlarmClock className="size-4" />}
      />
      <StatCard label="Waiting now" value={o.today.waiting} hint={`${o.today.seen} seen today`} icon={<Users className="size-4" />} />
      <StatCard label="Avg wait today" value={formatMinutes(o.today.avgWaitMinutes)} hint="Check-in → seen by doctor" icon={<Clock3 className="size-4" />} />
      <StatCard
        label="Open complaints"
        value={o.complaints.open}
        tone={o.complaints.overdue ? 'danger' : 'default'}
        hint={o.complaints.overdue ? `${o.complaints.overdue} overdue` : 'None overdue'}
        icon={<MessageSquareWarning className="size-4" />}
      />
      <StatCard
        label="WhatsApp messages"
        value={o.messages.sentInRange.toLocaleString()}
        hint={o.messages.failedInRange ? `${o.messages.failedInRange} failed` : `${o.admissions.updatesInRange} attendant updates`}
        tone={o.messages.failedInRange ? 'warning' : 'default'}
        icon={<MessageCircle className="size-4" />}
      />
      <TileLink to="/feedback">
        <StatCard
          label="Patient rating"
          value={o.feedback.avgRating != null ? `${o.feedback.avgRating.toFixed(1)} ★` : '—'}
          hint={o.feedback.flaggedOpen ? `${o.feedback.flaggedOpen} unhappy patient(s) to call` : `${o.feedback.responses} responses`}
          tone={o.feedback.flaggedOpen ? 'warning' : 'success'}
          icon={<Star className="size-4" />}
        />
      </TileLink>
      <TileLink to="/results">
        <StatCard
          label="Waiting for results"
          value={o.labs.pendingResults}
          hint={o.labs.reportsReadyUnreviewed ? `${o.labs.reportsReadyUnreviewed} reports not yet reviewed` : 'All ready reports reviewed'}
          tone={o.labs.reportsReadyUnreviewed ? 'warning' : 'default'}
          icon={<FlaskConical className="size-4" />}
        />
      </TileLink>
      <TileLink to="/pharmacy/stock">
        <StatCard
          label="Pharmacy stock"
          value={o.pharmacy.outOfStock}
          hint={`out of stock · ${o.pharmacy.lowStock} running low`}
          tone={o.pharmacy.outOfStock ? 'danger' : o.pharmacy.lowStock ? 'warning' : 'success'}
          icon={<Pill className="size-4" />}
        />
      </TileLink>
      <TileLink to="/maintenance">
        <StatCard
          label="Open faults"
          value={o.faults.open}
          hint={o.faults.overdue ? `${o.faults.overdue} past deadline` : o.faults.avgHoursToFix != null ? `Avg fix ${o.faults.avgHoursToFix} h` : `${o.faults.fixedInRange} fixed`}
          tone={o.faults.overdue ? 'danger' : 'default'}
          icon={<Wrench className="size-4" />}
        />
      </TileLink>
      <TileLink to="/gate/approvals">
        <StatCard
          label="Gate exceptions"
          value={o.gate.pendingExceptions}
          hint={`waiting · ${o.gate.exceptionsInRange} in period`}
          tone={o.gate.pendingExceptions ? 'warning' : 'default'}
          icon={<DoorOpen className="size-4" />}
        />
      </TileLink>
      <TileLink to="/claims">
        <StatCard
          label="Sehat card claims"
          value={o.claims.open}
          hint={o.claims.deadlinesNext48h ? `${o.claims.deadlinesNext48h} deadline(s) in 48 h` : 'No deadlines due soon'}
          tone={o.claims.deadlinesNext48h ? 'warning' : 'default'}
          icon={<FileHeart className="size-4" />}
        />
      </TileLink>
    </div>
  );
}

function TileLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="block rounded-card transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-primary">
      {children}
    </Link>
  );
}

/** Pain point 2: tests and referrals per consultation, by doctor. */
function ClinicalActivity({ range }: { range: DateRangeQuery }) {
  const rows = useClinicalActivity(range);
  return (
    <Card>
      <CardHeader title="Tests, referrals & prescriptions" description="Per doctor. A high tests-per-consult figure is a prompt for a conversation, not proof of a problem." />
      {rows.isPending ? (
        <PageSpinner />
      ) : rows.isError ? (
        <ErrorState error={rows.error} />
      ) : rows.data.length === 0 ? (
        <EmptyState title="No consultations in this period" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Doctor</Th>
              <Th className="text-right">Consults</Th>
              <Th className="text-right">Tests</Th>
              <Th className="text-right">Tests / consult</Th>
              <Th className="text-right">Referrals</Th>
              <Th className="text-right">Prescriptions</Th>
            </tr>
          </thead>
          <tbody>
            {rows.data.map((r) => (
              <Tr key={r.doctor.id}>
                <Td className="font-medium">{r.doctor.fullName}</Td>
                <Td className="text-right tabular-nums">{r.consults}</Td>
                <Td className="text-right tabular-nums">{r.tests}</Td>
                <Td className="text-right">
                  {r.testsPerConsult == null ? (
                    '—'
                  ) : (
                    <Badge tone={r.testsPerConsult >= 1 ? 'warning' : 'neutral'}>{r.testsPerConsult.toFixed(2)}</Badge>
                  )}
                </Td>
                <Td className="text-right tabular-nums">{r.referrals}</Td>
                <Td className="text-right tabular-nums">{r.prescriptions}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

function Punctuality({ range }: { range: DateRangeQuery }) {
  const rows = usePunctuality(range);
  const { data: settings } = useSettings();
  const threshold = settings?.lateThresholdMinutes ?? 30;
  return (
    <Card>
      <CardHeader
        title="Consultant punctuality"
        description="Average arrival delay against the scheduled clinic start, and how many booked patients were affected by late starts."
      />
      <CardBody>
        {rows.isPending ? (
          <PageSpinner />
        ) : rows.isError ? (
          <ErrorState error={rows.error} />
        ) : rows.data.length === 0 ? (
          <EmptyState title="No clinics in this period" />
        ) : (
          <div className="space-y-6">
            <div aria-label="Average arrival delay by doctor, bar chart">
              <HorizontalBars
                unit="min"
                data={rows.data.map((r) => ({ label: r.doctor.fullName, value: r.avgDelayMinutes }))}
                threshold={{ value: threshold, label: `Late = ${threshold} min` }}
              />
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>Doctor</Th>
                  <Th className="text-right">Clinics</Th>
                  <Th className="text-right">Late starts</Th>
                  <Th className="text-right">Avg delay</Th>
                  <Th className="text-right">Worst</Th>
                  <Th className="text-right">Patients affected</Th>
                </tr>
              </thead>
              <tbody>
                {rows.data.map((r) => {
                  const lateShare = r.sessions ? r.lateSessions / r.sessions : 0;
                  return (
                    <Tr key={r.doctor.id}>
                      <Td>
                        <p className="font-medium">{r.doctor.fullName}</p>
                        <p className="text-xs text-ink-muted">{r.doctor.specialty}</p>
                      </Td>
                      <Td className="text-right tabular-nums">{r.sessions}</Td>
                      <Td className="text-right">
                        <Badge tone={lateShare >= 0.5 ? 'danger' : lateShare >= 0.2 ? 'warning' : 'success'}>
                          {r.lateSessions} ({Math.round(lateShare * 100)}%)
                        </Badge>
                      </Td>
                      <Td className="text-right tabular-nums">{formatMinutes(r.avgDelayMinutes)}</Td>
                      <Td className="text-right tabular-nums">{formatMinutes(r.maxDelayMinutes)}</Td>
                      <Td className="text-right tabular-nums">{r.patientsAffected}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function WaitTimes({ range }: { range: DateRangeQuery }) {
  const report = useWaitTimes(range);
  return (
    <Card>
      <CardHeader title="Waiting time" description="Average minutes from check-in to being seen, per clinic day." />
      <CardBody className="space-y-6">
        {report.isPending ? (
          <PageSpinner />
        ) : report.isError ? (
          <ErrorState error={report.error} />
        ) : (
          <>
            <TrendLine unit="min" data={report.data.byDay.map((d) => ({ label: formatLocalDate(d.date), value: d.avgWaitMinutes }))} />
            <div>
              <p className="mb-2 text-sm font-medium text-ink">Patients seen per day</p>
              <Columns unit="patients" height={160} data={report.data.byDay.map((d) => ({ label: formatLocalDate(d.date), value: d.patients }))} />
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>Doctor</Th>
                  <Th className="text-right">Patients seen</Th>
                  <Th className="text-right">Avg wait</Th>
                  <Th className="text-right">Avg consult</Th>
                </tr>
              </thead>
              <tbody>
                {report.data.byDoctor.map((r) => (
                  <Tr key={r.doctor.id}>
                    <Td className="font-medium">{r.doctor.fullName}</Td>
                    <Td className="text-right tabular-nums">{r.consults}</Td>
                    <Td className="text-right tabular-nums">{formatMinutes(r.avgWaitMinutes)}</Td>
                    <Td className="text-right tabular-nums">{formatMinutes(r.avgConsultMinutes)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function Complaints({ range }: { range: DateRangeQuery }) {
  const report = useComplaintsReport(range);
  return (
    <Card>
      <CardHeader
        title="Complaints"
        description="Where complaints come from, and the staff members named repeatedly."
        actions={
          <Link to="/complaints" className="text-sm font-medium text-primary-ink hover:underline">
            Open inbox
          </Link>
        }
      />
      <CardBody className="space-y-6">
        {report.isPending ? (
          <PageSpinner />
        ) : report.isError ? (
          <ErrorState error={report.error} />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 text-center">
              {(['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((s) => (
                <div key={s} className="rounded-xl bg-surface-muted py-3">
                  <p className="text-2xl font-semibold tabular-nums">{report.data.byStatus.find((x) => x.status === s)?.count ?? 0}</p>
                  <p className="text-xs text-ink-muted">{s === 'OPEN' ? 'Open' : s === 'IN_PROGRESS' ? 'In progress' : 'Resolved'}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-ink-muted">
              Average time to resolve: <span className="font-medium text-ink">{report.data.avgResolutionHours == null ? '—' : `${report.data.avgResolutionHours} h`}</span>
            </p>
            <div>
              <p className="mb-2 text-sm font-medium text-ink">Complaints per week</p>
              <Columns unit="complaints" height={160} data={report.data.byWeek.map((w) => ({ label: formatLocalDate(w.weekStart), value: w.count }))} />
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>Department</Th>
                  <Th className="text-right">Total</Th>
                  <Th className="text-right">Open</Th>
                  <Th className="text-right">Overdue</Th>
                </tr>
              </thead>
              <tbody>
                {report.data.byDepartment.map((d) => (
                  <Tr key={d.department?.id ?? 'none'}>
                    <Td className="font-medium">{d.department?.name ?? 'Not assigned'}</Td>
                    <Td className="text-right tabular-nums">{d.total}</Td>
                    <Td className="text-right tabular-nums">{d.open}</Td>
                    <Td className="text-right">{d.overdue ? <Badge tone="danger">{d.overdue}</Badge> : <span className="tabular-nums text-ink-muted">0</span>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {report.data.byStaffNamed.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink">Staff named in complaints</p>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {report.data.byStaffNamed.map((s) => (
                    <li key={s.name} className="flex items-center justify-between px-4 py-2 text-sm">
                      <span>{s.name}</span>
                      <Badge tone={s.count >= 3 ? 'warning' : 'neutral'}>{s.count}×</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
