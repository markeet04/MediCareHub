import { CheckCircle2, Clock, LogIn, LogOut, XCircle } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { GateDirection, GateEventView } from '@hp/shared';
import { useGateEvents, useGateException, useGateScan } from '@/api/inpatient';
import { Button, Card, CardHeader, EmptyState, Input, PageHeader, PageSpinner, Segmented, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { GateEventRow, normalizePassCode } from './components';
import { QrScanner } from './QrScanner';

/**
 * Pain point 5: the guard scans the visitor's pass and the system decides from
 * the rules (pass valid, visiting hours, visitors per patient). A guard can't
 * overrule a "no" — only request an exception that a named staff member approves.
 */
export function GatePage() {
  const [direction, setDirection] = useState<GateDirection>('IN');
  const [code, setCode] = useState('');
  const [result, setResult] = useState<GateEventView | null>(null);
  const scan = useGateScan();
  const recent = useGateEvents({ page: 1, pageSize: 10 });

  const check = (raw: string) => {
    const c = normalizePassCode(raw);
    if (c.length < 6) return toast.error('That is not a valid pass code');
    scan.mutate(
      { code: c, direction },
      {
        onSuccess: (e) => {
          setResult(e);
          setCode('');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <>
      <PageHeader title="Gate" description="Scan or type the visitor’s pass code." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <Segmented
              value={direction}
              onChange={setDirection}
              options={[
                { value: 'IN', label: 'Entering' },
                { value: 'OUT', label: 'Leaving' },
              ]}
            />
            <QrScanner onScan={check} paused={scan.isPending || !!result} />
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                check(code);
              }}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. GYN4KM2Q"
                className="h-12 font-mono text-lg tracking-widest"
                aria-label="Pass code"
                autoCapitalize="characters"
                autoComplete="off"
              />
              <Button type="submit" size="lg" loading={scan.isPending} disabled={code.trim().length < 6}>
                Check
              </Button>
            </form>
          </Card>
          {result && <ScanResult event={result} onDone={() => setResult(null)} />}
        </div>

        <Card>
          <CardHeader title="Recent at this gate" />
          {recent.isPending ? (
            <PageSpinner />
          ) : !recent.data?.items.length ? (
            <EmptyState title="No scans yet today" />
          ) : (
            <ul className="divide-y divide-border">
              {recent.data.items.map((e) => (
                <GateEventRow key={e.id} event={e} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function ScanResult({ event, onDone }: { event: GateEventView; onDone: () => void }) {
  const exception = useGateException();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [current, setCurrent] = useState(event);
  if (current.id !== event.id) {
    setCurrent(event);
    setAsking(false);
    setReason('');
  }

  const allowed = current.result === 'ALLOWED' || current.result === 'EXCEPTION_APPROVED';
  const pending = current.result === 'PENDING_APPROVAL';
  const Icon = allowed ? CheckCircle2 : pending ? Clock : XCircle;
  const DirIcon = current.direction === 'IN' ? LogIn : LogOut;

  const request = () =>
    exception.mutate(
      { id: current.id, reason: reason.trim() },
      {
        onSuccess: (e) => {
          setCurrent(e);
          setAsking(false);
          toast.success('Exception requested', { description: 'The nurse in charge has been notified. Keep the visitor at the gate.' });
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <Card className={cn('overflow-hidden', allowed ? 'border-success' : pending ? 'border-warning' : 'border-danger')}>
      <div className={cn('flex items-center gap-4 p-5 text-white', allowed ? 'bg-success' : pending ? 'bg-warning' : 'bg-danger')}>
        <Icon className="size-12 shrink-0" />
        <div>
          <p className="text-2xl font-bold">{allowed ? (current.direction === 'IN' ? 'Let in' : 'Leaving — recorded') : pending ? 'Waiting for approval' : 'Do not let in'}</p>
          <p className="flex items-center gap-1 text-sm opacity-90">
            <DirIcon className="size-4" /> {current.ruleText}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        {current.pass && (
          <p>
            <span className="font-semibold">{current.pass.visitorName}</span>
            {current.pass.relation && ` (${current.pass.relation})`} — pass {current.pass.code}
          </p>
        )}
        {current.admission && (
          <p className="text-sm text-ink-muted">
            Visiting {current.admission.patientName}, {current.admission.department} · {current.admission.ward}
          </p>
        )}
        {current.result === 'DENIED' && current.pass && current.direction === 'IN' && (
          asking ? (
            <div className="space-y-2">
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why should they be let in? e.g. patient is critical, family called by doctor" aria-label="Reason" />
              <Button variant="warning" loading={exception.isPending} disabled={reason.trim().length < 5} onClick={request}>
                Send for approval
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              Request an exception
            </Button>
          )
        )}
        <Button block variant={allowed ? 'success' : 'secondary'} onClick={onDone}>
          Next visitor
        </Button>
      </div>
    </Card>
  );
}
