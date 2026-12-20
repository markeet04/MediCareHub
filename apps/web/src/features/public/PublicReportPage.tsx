import { Download, FlaskConical } from 'lucide-react';
import { useParams } from 'react-router';
import { usePublicReport } from '@/api/service';
import { PublicShell, PublicState } from '@/components/PublicShell';
import { Button, KeyValue } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

/** /r/:token — the lab report link sent on WhatsApp (pain point 1). */
export function PublicReportPage() {
  const token = useParams().token ?? '';
  const report = usePublicReport(token);
  const r = report.data;
  return (
    <PublicShell
      hospital={r?.hospitalName}
      badge={
        <>
          <FlaskConical className="size-4" /> Lab report
        </>
      }
    >
      {!r ? (
        <PublicState loading={report.isPending} missing="This report link is not valid. Please ask at the lab counter." />
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-semibold">{r.testName}</h1>
            <p className="text-sm text-ink-muted">{r.patientName}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <KeyValue label="Doctor">{r.doctorName}</KeyValue>
            <KeyValue label="Ready">{formatDateTime(r.reportReadyAt)}</KeyValue>
          </dl>
          {r.resultText && <p className="whitespace-pre-wrap rounded-lg bg-surface-muted p-3 text-sm">{r.resultText}</p>}
          {r.fileUrl && (
            <a href={r.fileUrl} target="_blank" rel="noreferrer" className="block">
              <Button block size="lg" icon={<Download className="size-5" />}>
                Open report{r.fileName ? ` (${r.fileName})` : ''}
              </Button>
            </a>
          )}
          <p className="text-center text-xs text-ink-subtle">Please show this report to {r.doctorName} at your follow-up. Do not start or stop any medicine based on it alone.</p>
        </div>
      )}
    </PublicShell>
  );
}
