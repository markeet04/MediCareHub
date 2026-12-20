import { BedDouble, ChevronRight, Plus, Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { ATTENDANT_UPDATE_LABELS, type AdmissionStatus } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { useAdmissions } from '@/api/admissions';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner, Segmented, Select } from '@/components/ui';
import { formatPhone, timeAgo } from '@/lib/format';
import { AdmitPatientDialog } from './AdmitPatientDialog';
import { DeliveryStatus } from '@/components/DeliveryStatus';

export function AdmissionsPage() {
  const user = useUser();
  const [status, setStatus] = useState<AdmissionStatus>('ADMITTED');
  const [departmentId, setDepartmentId] = useState<number | undefined>(user.departmentId ?? undefined);
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const [admitting, setAdmitting] = useState(false);
  const { data: departments } = useDepartments();
  const admissions = useAdmissions({ status, departmentId, search: term || undefined });

  return (
    <>
      <PageHeader
        title="Admissions"
        description="Keep attendants informed without them climbing stairs to find signal."
        actions={
          can(user.role, 'admit') && (
            <Button icon={<Plus className="size-4" />} onClick={() => setAdmitting(true)}>
              Admit patient
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: 'ADMITTED', label: 'Admitted' },
            { value: 'DISCHARGED', label: 'Discharged' },
          ]}
        />
        <Select aria-label="Department" className="w-auto min-w-44" value={departmentId ?? ''} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">All departments</option>
          {departments?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Patient, ward or attendant" className="pl-9" aria-label="Search admissions" />
        </div>
      </div>

      {admissions.isPending ? (
        <PageSpinner />
      ) : admissions.isError ? (
        <ErrorState error={admissions.error} onRetry={() => void admissions.refetch()} />
      ) : admissions.data.length === 0 ? (
        <EmptyState icon={<BedDouble className="size-6" />} title={status === 'ADMITTED' ? 'No patients admitted' : 'No discharged patients'} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {admissions.data.map((a) => (
            <Link key={a.id} to={`/admissions/${a.id}`} className="group">
              <Card className="h-full p-4 transition-shadow group-hover:shadow-pop">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{a.patient.fullName}</p>
                    <p className="text-sm text-ink-muted">
                      {a.ward}
                      {a.bed ? ` · Bed ${a.bed}` : ''} · {a.department.name}
                    </p>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-ink-subtle group-hover:text-ink" />
                </div>
                <div className="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-sm">
                  <p className="text-ink">
                    {a.attendant.name}
                    {a.attendant.relation ? ` (${a.attendant.relation})` : ''}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {formatPhone(a.attendant.phone)} {!a.attendant.whatsappOptIn && '· no WhatsApp consent'}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  {a.lastUpdate ? (
                    <>
                      <Badge tone="primary">{ATTENDANT_UPDATE_LABELS[a.lastUpdate.type]}</Badge>
                      <span className="flex items-center gap-2">
                        {timeAgo(a.lastUpdate.createdAt)}
                        <DeliveryStatus status={a.lastUpdate.messageStatus} />
                      </span>
                    </>
                  ) : (
                    <span>Admitted {timeAgo(a.admittedAt)} · no updates sent</span>
                  )}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <AdmitPatientDialog open={admitting} onClose={() => setAdmitting(false)} />
    </>
  );
}
