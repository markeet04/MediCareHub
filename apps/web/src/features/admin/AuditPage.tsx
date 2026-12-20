import { useState } from 'react';
import { useAudit } from '@/api/admin';
import { Card, EmptyState, ErrorState, PageHeader, PageSpinner, Select, Table, Td, Th, Tr, Pagination } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

const ENTITY_TYPES = ['ClinicSession', 'QueueToken', 'Admission', 'Complaint', 'Patient', 'User', 'Department', 'DoctorSchedule', 'Setting', 'QrLocation'];

/** Who did what, when — the basis for "named staff approval" and internal audit. */
export function AuditPage() {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const audit = useAudit({ entityType: entityType || undefined, page, pageSize: 50 });

  return (
    <>
      <PageHeader title="Audit log" description="Every sign-in, check-in, token, update, complaint action and policy change." />
      <Select
        aria-label="Record type"
        className="mb-5 w-auto min-w-48"
        value={entityType}
        onChange={(e) => {
          setEntityType(e.target.value);
          setPage(1);
        }}
      >
        <option value="">Everything</option>
        {ENTITY_TYPES.map((t) => (
          <option key={t} value={t}>
            {t.replace(/([a-z])([A-Z])/g, '$1 $2')}
          </option>
        ))}
      </Select>
      {audit.isPending ? (
        <PageSpinner />
      ) : audit.isError ? (
        <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
      ) : audit.data.items.length === 0 ? (
        <EmptyState title="Nothing recorded yet" />
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>Action</Th>
                <Th>Record</Th>
                <Th>Details</Th>
              </tr>
            </thead>
            <tbody>
              {audit.data.items.map((a) => (
                <Tr key={a.id}>
                  <Td className="whitespace-nowrap text-xs text-ink-muted">{formatDateTime(a.createdAt)}</Td>
                  <Td className="whitespace-nowrap">{a.actor?.fullName ?? <span className="text-ink-subtle">System / public</span>}</Td>
                  <Td className="whitespace-nowrap font-mono text-xs">{a.action}</Td>
                  <Td className="whitespace-nowrap text-ink-muted">{a.entityType ? `${a.entityType} #${a.entityId ?? ''}` : '—'}</Td>
                  <Td className="max-w-sm truncate font-mono text-xs text-ink-subtle">{a.meta ? JSON.stringify(a.meta) : ''}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={audit.data.pageSize} total={audit.data.total} onChange={setPage} />
        </Card>
      )}
    </>
  );
}
