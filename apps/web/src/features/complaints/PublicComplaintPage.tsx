import { CheckCircle2, MessageSquareWarning, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { FAULT_CATEGORY_LABELS, FaultCategory, normalizePhone } from '@hp/shared';
import { usePublicQr, useSubmitComplaint } from '@/api/complaints';
import { useReportFault } from '@/api/service';
import { PublicShell } from '@/components/PublicShell';
import { Button, Field, InlineError, Input, Textarea } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';

type Mode = 'fault' | 'complaint';

/**
 * Public page behind the QR codes in waiting areas, wards and washrooms.
 * Washroom/ward codes open the one-tap fault form (pain point 10); waiting
 * areas open the complaint form. Either can switch to the other.
 */
export function PublicComplaintPage() {
  const code = useParams().code ?? '';
  const location = usePublicQr(code);
  const [chosen, setChosen] = useState<Mode | null>(null);
  const type = location.data?.type;
  const mode: Mode = chosen ?? (type === 'WASHROOM' || type === 'WARD' ? 'fault' : 'complaint');

  return (
    <PublicShell
      hospital={location.data?.hospitalName}
      badge={
        mode === 'fault' ? (
          <>
            <Wrench className="size-4" /> Report a fault
          </>
        ) : (
          <>
            <MessageSquareWarning className="size-4" /> Feedback
          </>
        )
      }
    >
      {location.isError ? (
        <p className="py-8 text-center text-ink-muted">This QR code is not active. Please tell any staff member about your concern.</p>
      ) : mode === 'fault' ? (
        <FaultForm code={code} where={location.data?.label} onSwitch={() => setChosen('complaint')} />
      ) : (
        <ComplaintForm code={code} location={location.data} onSwitch={() => setChosen('fault')} />
      )}
    </PublicShell>
  );
}

function Done({ title, ticketNo, children }: { title: string; ticketNo: string; children: ReactNode }) {
  return (
    <div className="py-6 text-center">
      <CheckCircle2 className="mx-auto size-14 text-success" />
      <h1 className="mt-4 text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-ink-muted">Your ticket number is</p>
      <p className="mt-1 font-mono text-3xl font-bold tracking-wide text-primary-ink">{ticketNo}</p>
      <p className="mt-4 text-sm text-ink-muted">{children}</p>
    </div>
  );
}

function FaultForm({ code, where, onSwitch }: { code: string; where?: string; onSwitch: () => void }) {
  const report = useReportFault(true);
  const [category, setCategory] = useState<FaultCategory | null>(null);
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const phoneInvalid = !!phone && normalizePhone(phone) === null;

  if (report.data) {
    return (
      <Done title="Reported — maintenance is on it" ticketNo={report.data.ticketNo}>
        Target: fixed within {report.data.slaHours} hours.{phone && ' We will message you on WhatsApp when it is fixed.'}
      </Done>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (category && !phoneInvalid) report.mutate({ qrCode: code, category, description: description.trim() || undefined, phone: phone || undefined });
      }}
    >
      <div>
        <h1 className="text-xl font-semibold">What needs fixing?</h1>
        {where && <p className="mt-1 text-sm text-ink-muted">{where}</p>}
      </div>
      {report.isError && <InlineError>{errorMessage(report.error)}</InlineError>}
      <div className="grid grid-cols-2 gap-2">
        {Object.values(FaultCategory).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={cn(
              'min-h-14 rounded-xl border px-3 py-2 text-sm font-medium transition',
              category === c ? 'border-primary bg-primary-soft text-primary-ink ring-2 ring-primary/30' : 'border-border hover:bg-surface-muted',
            )}
          >
            {FAULT_CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      <Field label="Anything else?" hint="Optional">
        {(p) => <Textarea {...p} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Tap in the second cubicle is broken" />}
      </Field>
      <Field label="Your mobile number" hint="Optional — we’ll tell you on WhatsApp when it’s fixed." error={phoneInvalid ? 'Please check the number' : undefined}>
        {(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0300-1234567" />}
      </Field>
      <Button type="submit" size="lg" block disabled={!category || phoneInvalid} loading={report.isPending}>
        Report
      </Button>
      <button type="button" className="block w-full text-center text-sm text-primary-ink underline-offset-2 hover:underline" onClick={onSwitch}>
        I want to make a complaint instead
      </button>
    </form>
  );
}

function ComplaintForm({ code, location, onSwitch }: { code: string; location?: { label: string; department: string | null }; onSwitch: () => void }) {
  const submit = useSubmitComplaint();
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [staffNamed, setStaffNamed] = useState('');
  const [showStaff, setShowStaff] = useState(false);

  const phoneInvalid = !!phone && normalizePhone(phone) === null;
  const ready = description.trim().length >= 10 && !phoneInvalid;

  if (submit.data) {
    return (
      <Done title="Thank you — we have received it" ticketNo={submit.data.ticketNo}>
        It has been sent to the responsible department and will be reviewed within {submit.data.slaHours} hours.
        {phone && ' We will message you on WhatsApp with the outcome.'}
      </Done>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) submit.mutate({ qrCode: code, description: description.trim(), phone: phone || undefined, staffNamed: staffNamed.trim() || undefined });
      }}
    >
      <div>
        <h1 className="text-xl font-semibold">Tell us what went wrong</h1>
        {location && (
          <p className="mt-1 text-sm text-ink-muted">
            {location.label}
            {location.department ? ` · ${location.department}` : ''}
          </p>
        )}
      </div>
      {submit.isError && <InlineError>{errorMessage(submit.error)}</InlineError>}
      <Field label="What happened?" required>
        {(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} rows={5} placeholder="e.g. Waited three hours and the doctor never came" autoFocus />}
      </Field>
      <Field label="Your mobile number" hint="Optional — to get your complaint number and the outcome on WhatsApp." error={phoneInvalid ? 'Please check the number' : undefined}>
        {(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0300-1234567" />}
      </Field>
      {showStaff ? (
        <Field label="Name or description of the staff member" hint="Optional">
          {(p) => <Input {...p} value={staffNamed} onChange={(e) => setStaffNamed(e.target.value)} placeholder="e.g. Guard at gate 2" />}
        </Field>
      ) : (
        <button type="button" className="text-sm text-primary-ink underline-offset-2 hover:underline" onClick={() => setShowStaff(true)}>
          Is this about a staff member?
        </button>
      )}
      <Button type="submit" size="lg" block disabled={!ready} loading={submit.isPending}>
        Submit
      </Button>
      <button type="button" className="block w-full text-center text-sm text-primary-ink underline-offset-2 hover:underline" onClick={onSwitch}>
        Something broken? Report a fault instead
      </button>
      <p className="text-center text-xs text-ink-subtle">Your complaint goes directly to the department head and to hospital management if it is not resolved in time.</p>
    </form>
  );
}
