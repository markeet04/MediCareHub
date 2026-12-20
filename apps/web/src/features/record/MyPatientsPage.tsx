import { useDeferredValue, useState } from 'react';
import type { MyPatientRow } from '@hp/shared';
import { useMyPatients } from '@/api/record';
import { Avatar, Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner, Table, Td, Th, Tr } from '@/components/ui';
import { formatLongDate, formatTime } from '@/lib/format';
import { GenderBadge } from './GenderBadge';
import { PatientRecordDialog } from './PatientRecordDialog';

/** Port of Blazor's Doctor → Patients ("My Patients"). */
export function MyPatientsPage() {
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());
  const patients = useMyPatients(term || undefined);
  const [selected, setSelected] = useState<MyPatientRow | null>(null);
  const list = patients.data ?? [];

  return (
    <>
      <PageHeader
        title={
          <>
            <i className="bi bi-people me-2" />
            My Patients
          </>
        }
        description="Overview of patients under your care"
        actions={
          <Button variant="secondary" icon={<i className="bi bi-arrow-clockwise" />} loading={patients.isFetching} onClick={() => void patients.refetch()}>
            Refresh
          </Button>
        }
      />
      <div className="relative mb-4 w-full sm:w-80">
        <i className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone or CNIC" className="ps-9" aria-label="Search patients" />
      </div>

      {patients.isPending ? (
        <PageSpinner label="Loading patients..." />
      ) : patients.isError ? (
        <ErrorState error={patients.error} onRetry={() => void patients.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<i className="bi bi-people text-7xl" />}
            title={term ? 'No patients match' : 'No Patients Assigned'}
            description={term ? undefined : 'Patients appear here once you see them in clinic, order a test or write a note.'}
          />
        </Card>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>Patient Name</Th>
                <Th>CNIC</Th>
                <Th>Date of Birth</Th>
                <Th>Gender</Th>
                <Th>Age</Th>
                <Th>Last seen</Th>
                <Th className="text-end">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((p, i) => (
                <Tr key={p.id}>
                  <Td className="font-bold text-ink-muted">{i + 1}</Td>
                  <Td>
                    <div className="flex items-center">
                      <Avatar name={p.fullName} className="me-3" />
                      <div>
                        <div className="font-bold">{p.fullName}</div>
                        <small className="text-ink-muted">
                          Patient ID: {p.id}
                          {p.historyEntries ? ` · ${p.historyEntries} history entr${p.historyEntries === 1 ? 'y' : 'ies'}` : ''}
                        </small>
                      </div>
                    </div>
                  </Td>
                  <Td className="text-ink-muted">{p.cnic ?? '—'}</Td>
                  <Td>
                    <small className="text-ink-muted">{formatLongDate(p.dateOfBirth)}</small>
                  </Td>
                  <Td>
                    <GenderBadge gender={p.gender} />
                  </Td>
                  <Td className="text-ink-muted">{p.age != null ? `${p.age} years` : '—'}</Td>
                  <Td>
                    <small className="text-ink-muted">{p.lastSeenAt ? `${formatLongDate(p.lastSeenAt)}, ${formatTime(p.lastSeenAt)}` : '—'}</small>
                  </Td>
                  <Td className="text-end">
                    <Button size="sm" icon={<i className="bi bi-eye" />} onClick={() => setSelected(p)}>
                      View Details
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <div className="card-footer flex justify-between border-0 bg-white py-3">
            <small className="text-ink-muted">
              Showing {list.length} of {list.length} patients
            </small>
            <small className="text-ink-muted">Last updated: {formatLongDate(new Date(patients.dataUpdatedAt).toISOString())}, {formatTime(new Date(patients.dataUpdatedAt).toISOString())}</small>
          </div>
        </Card>
      )}
      <PatientRecordDialog patient={selected} onClose={() => setSelected(null)} />
    </>
  );
}
