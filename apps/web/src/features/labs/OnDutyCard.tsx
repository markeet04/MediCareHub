import { toast } from 'sonner';
import type { DepartmentView } from '@hp/shared';
import { useDepartments, useDoctors, useSetOnDuty } from '@/api/admin';
import { Card, CardHeader, Select } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

/** Who takes over patients waiting for results when their consultant leaves. */
export function OnDutyCard() {
  const { data: departments } = useDepartments();
  return (
    <Card className="mb-4">
      <CardHeader title="On-duty doctors" description="If a consultant leaves with results pending, their patients are handed to this doctor and told on WhatsApp." />
      <ul className="divide-y divide-border">
        {departments?.map((d) => (
          <OnDutyRow key={d.id} department={d} />
        ))}
      </ul>
    </Card>
  );
}

function OnDutyRow({ department: d }: { department: DepartmentView }) {
  const doctors = useDoctors(d.id);
  const set = useSetOnDuty();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <span className="font-medium">{d.name}</span>
      <Select
        aria-label={`On-duty doctor for ${d.name}`}
        className="w-auto min-w-56"
        value={d.onDutyDoctor?.id ?? ''}
        disabled={set.isPending}
        onChange={(e) =>
          set.mutate(
            { departmentId: d.id, doctorId: e.target.value ? Number(e.target.value) : null },
            { onSuccess: (r) => toast.success(`${r.name}: ${r.onDutyDoctor?.fullName ?? 'nobody'} on duty`), onError: (err) => toast.error(errorMessage(err)) },
          )
        }
      >
        <option value="">Not set</option>
        {doctors.data?.map((doc) => (
          <option key={doc.id} value={doc.id}>
            {doc.fullName}
          </option>
        ))}
      </Select>
    </li>
  );
}
