import { useState } from 'react';
import { toast } from 'sonner';
import { REPORT_TYPE_LABELS, ReportType, type ReportView } from '@hp/shared';
import { openReport, useDeleteReport, useGenerateReport, useReports } from '@/api/record';
import { useUser } from '@/auth/AuthProvider';
import { Button, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, Field, InlineError, Input, PageHeader, PageSpinner, Select, Table, Td, Th, Tr } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { addDaysLocal, formatLongDate, formatTime, todayLocal } from '@/lib/format';

const TYPE_ICON: Record<ReportType, string> = {
  USER_STATISTICS: 'bi-people text-primary',
  PATIENT_STATISTICS: 'bi-calendar-check text-[#0dcaf0]',
  APPOINTMENTS: 'bi-activity text-success',
  LAB_ORDERS: 'bi-file-earmark-medical text-danger',
};

const defaults = () => ({ start: addDaysLocal(todayLocal(), -30), end: todayLocal(), type: '' as ReportType | '' });

/** Port of Blazor's Admin → Reports: configure, generate a PDF, download; plus the report history. */
export function ReportsPage() {
  const user = useUser();
  const reports = useReports();
  const generate = useGenerateReport();
  const remove = useDeleteReport();
  const [form, setForm] = useState(defaults);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<ReportView | null>(null);
  const [deleting, setDeleting] = useState<ReportView | null>(null);

  const valid = !!form.type && (!form.start || !form.end || form.start <= form.end);
  const submit = () => {
    if (!form.type) return;
    setError(null);
    generate.mutate(
      { type: form.type, startDate: form.start || undefined, endDate: form.end || undefined },
      {
        onSuccess: (r) => {
          setLatest(r);
          toast.success('Report generated successfully');
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };
  const open = (r: ReportView) => openReport(r.id).catch((e) => toast.error(errorMessage(e)));

  return (
    <>
      <PageHeader
        title="Generate Reports"
        description="Create and download system reports"
        actions={
          <Button
            variant="secondary"
            icon={<i className="bi bi-arrow-clockwise" />}
            onClick={() => {
              setForm(defaults());
              setLatest(null);
              setError(null);
            }}
          >
            Reset Form
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Report Configuration" />
            <CardBody className="space-y-4">
              {error && <InlineError>{error}</InlineError>}
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Start Date">{(p) => <Input {...p} type="date" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />}</Field>
                <Field label="End Date">{(p) => <Input {...p} type="date" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />}</Field>
              </div>
              <Field label="Report Type" required>
                {(p) => (
                  <Select {...p} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ReportType })}>
                    <option value="">-- Select Report Type --</option>
                    {Object.values(ReportType).map((t) => (
                      <option key={t} value={t}>
                        {REPORT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Button onClick={submit} disabled={!valid} loading={generate.isPending} icon={<i className="bi bi-file-earmark-pdf" />}>
                Generate PDF Report
              </Button>
            </CardBody>
          </Card>

          {latest && (
            <Card>
              <div className="card-header flex items-center border-0 bg-[#d1e7dd] py-3">
                <i className="bi bi-check-circle-fill me-2 text-success" />
                <h5 className="mb-0 text-success">Report Generated Successfully</h5>
              </div>
              <CardBody className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {latest.label} · {latest.startDate ? `${formatLongDate(latest.startDate)} – ${formatLongDate(latest.endDate)}` : 'All time'}
                </span>
                <Button variant="success" icon={<i className="bi bi-download" />} onClick={() => open(latest)}>
                  Download Report
                </Button>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Report History" description="Every report generated, including those from the previous system." />
            {reports.isPending ? (
              <PageSpinner />
            ) : !reports.data?.length ? (
              <EmptyState title="No reports yet" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Report</Th>
                    <Th>Period</Th>
                    <Th>Generated</Th>
                    <Th className="text-end">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {reports.data.map((r) => (
                    <Tr key={r.id}>
                      <Td>
                        <i className={`bi ${TYPE_ICON[r.type]} me-2`} />
                        <span className="font-semibold">{r.label}</span>
                      </Td>
                      <Td className="text-ink-muted">{r.startDate || r.endDate ? `${formatLongDate(r.startDate)} – ${formatLongDate(r.endDate)}` : '—'}</Td>
                      <Td>
                        <small className="block">{`${formatLongDate(r.createdAt)}, ${formatTime(r.createdAt)}`}</small>
                        <small className="text-ink-muted">{r.createdBy?.fullName ?? '—'}</small>
                      </Td>
                      <Td className="whitespace-nowrap text-end">
                        {r.hasFile ? (
                          <button className="btn btn-sm btn-outline-primary me-1" aria-label="Download" onClick={() => open(r)}>
                            <i className="bi bi-download" />
                          </button>
                        ) : (
                          <small className="me-2 text-ink-muted">File not available</small>
                        )}
                        {user.role === 'ADMIN' && (
                          <button className="btn btn-sm btn-outline-danger" aria-label="Delete" onClick={() => setDeleting(r)}>
                            <i className="bi bi-trash" />
                          </button>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader title="Report Information" />
          <CardBody>
            <h6 className="mb-2 text-ink-muted">Available Report Types:</h6>
            <ul className="mb-4 space-y-2">
              {Object.values(ReportType).map((t) => (
                <li key={t} className="text-sm">
                  <i className={`bi ${TYPE_ICON[t]} me-2`} />
                  {REPORT_TYPE_LABELS[t]}
                </li>
              ))}
            </ul>
            <div className="alert alert-info mb-0 text-sm">
              <i className="bi bi-lightbulb me-2" />
              <strong>Tip:</strong> Leave the dates empty for an all-time report. “Appointments” covers every OPD visit in the period.
            </div>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this report?"
        tone="danger"
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Report deleted');
              setDeleting(null);
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      >
        {deleting?.label} from {deleting ? formatLongDate(deleting.createdAt) : ''}. The PDF is removed permanently.
      </ConfirmDialog>
    </>
  );
}
