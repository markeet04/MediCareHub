import { Clock, MapPin, Phone, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { SERVICE_CATEGORY_LABELS, WEEKDAY_LABELS, type ScheduleView } from '@hp/shared';
import { useDepartments, useDoctors, useSchedules, useSettings } from '@/api/admin';
import { useServices } from '@/api/service';
import { Badge, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, PageSpinner } from '@/components/ui';

/** One source of truth for "where is it, who is there, when" — what reception tells callers. */
export function DirectoryPage() {
  const departments = useDepartments();
  const doctors = useDoctors();
  const schedules = useSchedules({});
  const { data: settings } = useSettings();
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim().toLowerCase());
  const services = useServices(term || undefined);

  const byDoctor = useMemo(() => {
    const map = new Map<number, ScheduleView[]>();
    for (const s of schedules.data ?? []) if (s.isActive) map.set(s.doctor.id, [...(map.get(s.doctor.id) ?? []), s]);
    return map;
  }, [schedules.data]);

  if (departments.isPending || doctors.isPending) return <PageSpinner />;

  const matches = (text: string) => !term || text.toLowerCase().includes(term);
  const visible = (departments.data ?? []).filter(
    (d) => matches(`${d.name} ${d.locationText}`) || (doctors.data ?? []).some((doc) => doc.department?.id === d.id && matches(`${doc.fullName} ${doc.specialty}`)),
  );

  return (
    <>
      <PageHeader
        title="Service directory"
        description="Locations, doctors and clinic timings from the live schedule — so every caller hears the same, correct answer."
        actions={
          settings && (
            <span className="inline-flex items-center gap-2 rounded-lg bg-primary-soft px-3 py-2 text-sm font-medium text-primary-ink">
              <Phone className="size-4" /> Helpline {settings.helpline}
            </span>
          )
        }
      />
      <div className="relative mb-5 w-full sm:w-96">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Service, department, doctor or specialty" className="pl-9" aria-label="Search directory" />
      </div>
      {!!services.data?.length && (
        <Card className="mb-6">
          <CardHeader title="Services" description="Same answers patients get from the WhatsApp assistant." />
          <ul className="grid divide-y divide-border sm:grid-cols-2 sm:divide-y-0">
            {services.data.map((s) => (
              <li key={s.id} className="space-y-1 border-border px-5 py-3 sm:border-b">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {s.name} <Badge>{SERVICE_CATEGORY_LABELS[s.category]}</Badge>
                  {s.fee != null && <span className="text-sm font-normal text-ink-muted">Rs {s.fee.toLocaleString('en-PK')}</span>}
                </p>
                {s.location && (
                  <p className="flex items-start gap-1 text-sm text-ink-muted">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" /> {s.location}
                  </p>
                )}
                {s.timings && (
                  <p className="flex items-start gap-1 text-sm text-ink-muted">
                    <Clock className="mt-0.5 size-3.5 shrink-0" /> {s.timings}
                  </p>
                )}
                {s.phone && (
                  <p className="flex items-start gap-1 text-sm text-ink-muted">
                    <Phone className="mt-0.5 size-3.5 shrink-0" /> {s.phone}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {visible.length === 0 ? (
        services.data?.length ? null : <EmptyState title="Nothing matches" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map((d) => (
            <Card key={d.id}>
              <CardHeader
                title={d.name}
                description={
                  <span className="flex items-start gap-1">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" /> {d.locationText || 'Location not set'}
                  </span>
                }
              />
              <CardBody className="space-y-4">
                {(doctors.data ?? [])
                  .filter((doc) => doc.department?.id === d.id)
                  .map((doc) => (
                    <div key={doc.id}>
                      <p className="font-medium">{doc.fullName}</p>
                      <p className="text-sm text-ink-muted">
                        {doc.specialty}
                        {doc.consultationFee ? ` · Fee Rs ${doc.consultationFee.toLocaleString()}` : ''}
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {(byDoctor.get(doc.id) ?? [])
                          .filter((s) => s.department.id === d.id)
                          .map((s) => (
                            <li key={s.id} className="rounded-md bg-surface-muted px-2 py-0.5 text-xs text-ink-muted">
                              {WEEKDAY_LABELS[s.weekday]!.slice(0, 3)} {s.startTime}–{s.endTime}
                              {s.room ? ` · ${s.room}` : ''}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                {d.head && <p className="border-t border-border pt-3 text-xs text-ink-subtle">Head of department: {d.head.fullName}</p>}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
