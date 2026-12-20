import { MessageSquareWarning, Plus, Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ComplaintStatus } from '@hp/shared';
import { useDepartments } from '@/api/admin';
import { useComplaints } from '@/api/complaints';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner, Segmented, Select, Table, Td, Th, Tr, Pagination } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { ComplaintStatusBadge, SlaBadge } from './ComplaintBadges';
import { LogComplaintDialog } from './LogComplaintDialog';

type Filter = 'open' | 'overdue' | 'mine' | 'resolved' | 'all';

export function ComplaintsPage() {
  const user = useUser();
  const navigate = useNavigate();
  const isManagement = can(user.role, 'management');
  const [filter, setFilter] = useState<Filter>('open');
  const [departmentId, setDepartmentId] = useState<number | undefined>();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [logging, setLogging] = useState(false);
  const term = useDeferredValue(search.trim());
  const { data: departments } = useDepartments();

  const status: ComplaintStatus | undefined = filter === 'resolved' ? 'RESOLVED' : undefined;
  const complaints = useComplaints({
    page,
    pageSize: 20,
    departmentId,
    search: term || undefined,
    status,
    open: filter === 'open' || undefined,
    overdue: filter === 'overdue' || undefined,
    assignedToMe: filter === 'mine' || undefined,
  });
  const rows = complaints.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Complaints"
        description={isManagement ? 'All complaints across the hospital.' : 'Complaints assigned to you or to departments you head.'}
        actions={
          can(user.role, 'logComplaint') && (
            <Button icon={<Plus className="size-4" />} onClick={() => setLogging(true)}>
              Log complaint
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setPage(1);
          }}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'overdue', label: 'Overdue' },
            { value: 'mine', label: 'Assigned to me' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ]}
        />
        {isManagement && (
          <Select aria-label="Department" className="w-auto min-w-44" value={departmentId ?? ''} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">All departments</option>
            {departments?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ticket, text or staff name" className="pl-9" aria-label="Search complaints" />
        </div>
      </div>

      {complaints.isPending ? (
        <PageSpinner />
      ) : complaints.isError ? (
        <ErrorState error={complaints.error} onRetry={() => void complaints.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<MessageSquareWarning className="size-6" />} title="No complaints here" description="Nothing matches these filters." />
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Complaint</Th>
                <Th>Department</Th>
                <Th>Assignee</Th>
                <Th>Status</Th>
                <Th>Deadline</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <Tr key={c.id} className="cursor-pointer hover:bg-surface-muted/60" onClick={() => navigate(`/complaints/${c.id}`)}>
                  <Td className="whitespace-nowrap">
                    <p className="font-mono text-xs font-semibold">{c.ticketNo}</p>
                    <p className="text-xs text-ink-subtle">{timeAgo(c.createdAt)}</p>
                  </Td>
                  <Td className="max-w-md">
                    <p className="line-clamp-2">{c.description}</p>
                    {(c.location || c.staffNamed) && (
                      <p className="mt-0.5 text-xs text-ink-subtle">
                        {c.location?.label}
                        {c.staffNamed ? ` · names: ${c.staffNamed}` : ''}
                      </p>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">{c.department?.name ?? <span className="text-warning">Unassigned</span>}</Td>
                  <Td className="whitespace-nowrap">{c.assignee?.fullName ?? '—'}</Td>
                  <Td>
                    <ComplaintStatusBadge status={c.status} />
                  </Td>
                  <Td>
                    <SlaBadge complaint={c} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={complaints.data.pageSize} total={complaints.data.total} onChange={setPage} />
        </Card>
      )}
      <LogComplaintDialog open={logging} onClose={() => setLogging(false)} />
    </>
  );
}
