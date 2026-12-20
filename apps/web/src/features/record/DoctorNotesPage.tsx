import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { DoctorNoteView } from '@hp/shared';
import { useAddNote, useDoctorNotes, useMyPatients, useVisits } from '@/api/record';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, InlineError, PageHeader, PageSpinner, Pagination, Select, Table, Td, Textarea, Th, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatLongDate, formatTime } from '@/lib/format';

const preview = (text: string) => (text.length > 100 ? `${text.slice(0, 100)}...` : text);

/** Port of Blazor's Doctor → Treatment Plans ("Doctor Notes"). */
export function DoctorNotesPage() {
  const [page, setPage] = useState(1);
  const notes = useDoctorNotes({ page, pageSize: 20 });
  const [composing, setComposing] = useState<{ patientId: number; patientName: string } | 'new' | null>(null);

  return (
    <>
      <PageHeader
        title={
          <>
            <i className="bi bi-journal-medical me-2" />
            Doctor Notes
          </>
        }
        description="Manage patient notes and clinical observations"
        actions={
          <>
            <Button variant="secondary" icon={<i className="bi bi-arrow-clockwise" />} loading={notes.isFetching} onClick={() => void notes.refetch()}>
              Refresh
            </Button>
            <Button icon={<i className="bi bi-plus-lg" />} onClick={() => setComposing('new')}>
              New Note
            </Button>
          </>
        }
      />
      <Card>
        {notes.isPending ? (
          <PageSpinner label="Loading your notes..." />
        ) : notes.isError ? (
          <ErrorState error={notes.error} onRetry={() => void notes.refetch()} />
        ) : notes.data.items.length === 0 ? (
          <EmptyState
            icon={<i className="bi bi-journal-medical text-5xl" />}
            title="No Notes Found"
            description="Start by creating your first patient note"
            action={
              <Button icon={<i className="bi bi-plus-lg" />} onClick={() => setComposing('new')}>
                Create First Note
              </Button>
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Patient</Th>
                  <Th>Note Preview</Th>
                  <Th>Created</Th>
                  <Th>Visit</Th>
                </tr>
              </thead>
              <tbody>
                {notes.data.items.map((n) => (
                  <Tr key={n.id} className="cursor-pointer" onClick={() => setComposing({ patientId: n.patient.id, patientName: n.patient.fullName })}>
                    <Td>
                      <div className="flex items-center">
                        <Avatar name={n.patient.fullName} className="me-3" />
                        <div>
                          <div className="font-bold">{n.patient.fullName}</div>
                          <small className="text-ink-muted">Patient ID: {n.patient.id}</small>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-md">{preview(n.text)}</Td>
                    <Td>
                      <small className="block text-ink-muted">{formatLongDate(n.createdAt)}</small>
                      <small className="text-ink-muted">{formatTime(n.createdAt)}</small>
                    </Td>
                    <Td>{n.visit ? <Badge tone="info">Visit #{n.visit.tokenNo}, {formatLongDate(n.visit.date)}</Badge> : <span className="text-ink-muted">General Note</span>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={20} total={notes.data.total} onChange={setPage} summary={`Showing ${notes.data.items.length} notes`} />
          </>
        )}
      </Card>
      <NoteDialog target={composing} onClose={() => setComposing(null)} />
    </>
  );
}

/** Blazor's notes modal: pick a patient (new) or read their previous notes, then add one. */
function NoteDialog({ target, onClose }: { target: { patientId: number; patientName: string } | 'new' | null; onClose: () => void }) {
  const fixed = target && target !== 'new' ? target : null;
  const patients = useMyPatients();
  const [patientId, setPatientId] = useState('');
  const [tokenId, setTokenId] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pid = fixed?.patientId ?? (patientId ? Number(patientId) : null);
  const previous = useDoctorNotes({ patientId: pid ?? undefined, pageSize: 50 }, !!fixed);
  const visits = useVisits(target ? pid : null);
  const add = useAddNote();

  useEffect(() => {
    if (target) {
      setPatientId('');
      setTokenId('');
      setText('');
      setError(null);
    }
  }, [target]);

  const save = () =>
    pid &&
    add.mutate(
      { patientId: pid, tokenId: tokenId ? Number(tokenId) : null, text: text.trim() },
      {
        onSuccess: () => {
          toast.success('Note saved');
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      size="lg"
      title={
        <span className="text-primary">
          <i className="bi bi-journal-medical me-2" />
          {fixed ? `Notes for ${fixed.patientName}` : 'Create New Note'}
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={add.isPending} disabled={!pid || text.trim().length < 2} icon={<i className="bi bi-check-lg" />}>
            Save Note
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!fixed && (
          <Field label="Select Patient" hint={patients.data && !patients.data.length ? 'No patients found. Patients appear once you have seen them.' : undefined}>
            {(p) => (
              <Select {...p} value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Choose a patient...</option>
                {patients.data?.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.fullName}
                    {pt.cnic ? ` (${pt.cnic})` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        {fixed && (previous.data?.items.length ?? 0) > 0 && (
          <div>
            <h6 className="mb-3 text-ink-muted">
              <i className="bi bi-clock-history me-2" />
              Previous Notes ({previous.data!.items.length})
            </h6>
            <div className="max-h-[300px] space-y-2 overflow-y-auto">
              {previous.data!.items.map((n: DoctorNoteView) => (
                <div key={n.id} className="card border-0 border-s-4 bg-[#f8f9fa]" style={{ borderLeftColor: 'var(--portal)', borderLeftStyle: 'solid' }}>
                  <div className="card-body p-3">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <small className="text-ink-muted">
                        <i className="bi bi-calendar3 me-1" />
                        {formatLongDate(n.createdAt)} at {formatTime(n.createdAt)} · {n.doctor.fullName}
                      </small>
                      {n.visit && <Badge tone="info">Visit #{n.visit.tokenNo}</Badge>}
                    </div>
                    <div className="whitespace-pre-wrap">{n.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <h6 className="mb-0 text-ink-muted">
          <i className="bi bi-plus-circle me-2" />
          Add New Note
        </h6>
        {error && <InlineError>{error}</InlineError>}
        <Field label="Link to Visit (Optional)">
          {(p) => (
            <Select {...p} value={tokenId} onChange={(e) => setTokenId(e.target.value)} disabled={!pid}>
              <option value="">No visit</option>
              {visits.data?.map((v) => (
                <option key={v.tokenId} value={v.tokenId}>
                  {formatLongDate(v.date)} — token #{v.tokenNo}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note Content" hint="Be detailed and specific. This note will be part of the patient's medical record.">
          {(p) => <Textarea {...p} rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter your clinical notes here..." />}
        </Field>
      </div>
    </Dialog>
  );
}
