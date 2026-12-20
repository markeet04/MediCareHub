import { MessageCircle, MessageCircleOff, Pencil, Search, UserPlus } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import type { PatientView } from '@hp/shared';
import { usePatients } from '@/api/patients';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Input, PageHeader, PageSpinner, Table, Td, Th, Tr, Pagination } from '@/components/ui';
import { formatDate, formatPhone } from '@/lib/format';
import { HealthCardStatus } from './HealthCardStatus';
import { PatientForm } from './PatientForm';

export function PatientsPage() {
  const user = useUser();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());
  const patients = usePatients({ search: term || undefined, page, pageSize: 25 });
  const [editing, setEditing] = useState<PatientView | 'new' | null>(null);
  const canEdit = can(user.role, 'managePatients');

  return (
    <>
      <PageHeader
        title="Patients"
        description="Patients are contacts keyed on mobile number and CNIC — they never need an app or a login."
        actions={
          canEdit && (
            <Button icon={<UserPlus className="size-4" />} onClick={() => setEditing('new')}>
              Register patient
            </Button>
          )
        }
      />
      <div className="relative mb-5 w-full sm:w-80">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Phone, CNIC or name"
          className="pl-9"
          aria-label="Search patients"
        />
      </div>

      {patients.isPending ? (
        <PageSpinner />
      ) : patients.isError ? (
        <ErrorState error={patients.error} onRetry={() => void patients.refetch()} />
      ) : patients.data.items.length === 0 ? (
        <EmptyState title="No patients found" />
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Mobile</Th>
                <Th>CNIC</Th>
                <Th>WhatsApp</Th>
                <Th>Health card</Th>
                <Th>Registered</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {patients.data.items.map((p) => (
                <Tr key={p.id}>
                  <Td className="font-medium">{p.fullName}</Td>
                  <Td className="whitespace-nowrap tabular-nums">{formatPhone(p.phone)}</Td>
                  <Td className="whitespace-nowrap tabular-nums text-ink-muted">{p.cnic ?? '—'}</Td>
                  <Td>
                    {p.whatsappOptIn ? (
                      <Badge tone="success" icon={<MessageCircle className="size-3" />}>
                        Opted in
                      </Badge>
                    ) : (
                      <Badge icon={<MessageCircleOff className="size-3" />}>No consent</Badge>
                    )}
                  </Td>
                  <Td>
                    <HealthCardStatus patient={p} canCheck={canEdit} />
                  </Td>
                  <Td className="whitespace-nowrap text-ink-muted">{formatDate(p.createdAt)}</Td>
                  <Td className="text-right">
                    {canEdit && (
                      <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(p)}>
                        Edit
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={patients.data.pageSize} total={patients.data.total} onChange={setPage} summary=<>{patients.data.total} patients</> />
        </Card>
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Register patient' : 'Edit patient'} size="lg">
        {editing !== null && (
          <PatientForm patient={editing === 'new' ? undefined : editing} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
        )}
      </Dialog>
    </>
  );
}
