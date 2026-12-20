import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { SettingsView, UpdateSettingsRequest } from '@hp/shared';
import { useSaveSettings, useSettings } from '@/api/admin';
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Field, Input, PageHeader, PageSpinner, Toggle } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

type Form = Omit<SettingsView, 'messagingProvider'>;

/** Operating policies controlled by management (not promises in the pitch — switches). */
export function SettingsPage() {
  const settings = useSettings();
  const save = useSaveSettings();
  const [f, setF] = useState<Form | null>(null);

  useEffect(() => {
    if (settings.data) {
      const { messagingProvider: _ignored, ...rest } = settings.data;
      setF(rest);
    }
  }, [settings.data]);

  if (settings.isPending || !f) return <PageSpinner />;
  if (settings.isError) return <ErrorState error={settings.error} />;

  const num = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) });
  const dirty = (Object.keys(f) as (keyof Form)[]).filter((k) => f[k] !== settings.data[k]);
  const submit = () =>
    save.mutate(Object.fromEntries(dirty.map((k) => [k, f[k]])) as UpdateSettingsRequest, {
      onSuccess: () => toast.success('Policies saved'),
      onError: (e) => toast.error(errorMessage(e)),
    });

  return (
    <>
      <PageHeader
        title="Policies"
        description="How the platform behaves. Changes apply immediately and are recorded in the audit log."
        actions={
          <Button onClick={submit} disabled={dirty.length === 0} loading={save.isPending}>
            Save changes
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Doctor delays" />
          <CardBody className="space-y-4">
            <Field label="Tell booked patients the doctor is late after (minutes)" hint="Counted from the scheduled clinic start.">
              {(p) => <Input {...p} type="number" min={5} max={240} value={f.lateThresholdMinutes} onChange={num('lateThresholdMinutes')} />}
            </Field>
            <Toggle
              checked={f.offerFreeReschedule}
              onChange={(v) => setF({ ...f, offerFreeReschedule: v })}
              label="Offer a free reschedule on long delays"
              description="Patients get a message offering to rebook at no charge."
            />
            {f.offerFreeReschedule && (
              <Field label="…when the delay passes (minutes)">
                {(p) => <Input {...p} type="number" min={30} max={480} value={f.longDelayMinutes} onChange={num('longDelayMinutes')} />}
              </Field>
            )}
            <Toggle
              checked={f.collectFeeAfterArrival}
              onChange={(v) => setF({ ...f, collectFeeAfterArrival: v })}
              label="Collect the consultation fee only after the doctor arrives"
              description="Shown to reception as the current policy."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Queue & wait estimates" />
          <CardBody className="space-y-4">
            <Field label="Send “your turn is near” when this many patients are ahead" hint="Lets families wait in the car or canteen.">
              {(p) => <Input {...p} type="number" min={1} max={10} value={f.nearTurnThreshold} onChange={num('nearTurnThreshold')} />}
            </Field>
            <Field label="Default consultation time (minutes)" hint="Used until a doctor has enough real consultations recorded; then the system uses their own average.">
              {(p) => <Input {...p} type="number" min={1} max={60} value={f.defaultConsultMinutes} onChange={num('defaultConsultMinutes')} />}
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Complaints & faults" />
          <CardBody className="space-y-4">
            <Field label="Deadline to close a complaint (hours)" hint="Unresolved complaints are escalated to management at the deadline.">
              {(p) => <Input {...p} type="number" min={1} max={720} value={f.complaintSlaHours} onChange={num('complaintSlaHours')} />}
            </Field>
            <Field label="Deadline to fix a reported fault (hours)" hint="Water, electrical, fans, cleanliness… escalated to management if not fixed in time.">
              {(p) => <Input {...p} type="number" min={1} max={168} value={f.faultSlaHours} onChange={num('faultSlaHours')} />}
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Patient ratings" />
          <CardBody className="space-y-4">
            <Toggle
              checked={f.feedbackEnabled}
              onChange={(v) => setF({ ...f, feedbackEnabled: v })}
              label="Ask patients to rate their visit on WhatsApp"
              description="4–5 stars are invited to leave a Google review; 1–2 stars are flagged to management."
            />
            {f.feedbackEnabled && (
              <>
                <Field label="Ask this many minutes after the consultation">
                  {(p) => <Input {...p} type="number" min={0} max={1440} value={f.feedbackDelayMinutes} onChange={num('feedbackDelayMinutes')} />}
                </Field>
                <Field label="Google review link" hint="From your Google Business Profile → “Ask for reviews”.">
                  {(p) => <Input {...p} type="url" value={f.googleReviewUrl} onChange={(e) => setF({ ...f, googleReviewUrl: e.target.value })} placeholder="https://g.page/r/…/review" />}
                </Field>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Hospital" />
          <CardBody className="space-y-4">
            <Field label="Hospital name">{(p) => <Input {...p} value={f.hospitalName} onChange={(e) => setF({ ...f, hospitalName: e.target.value })} />}</Field>
            <Field label="Helpline">{(p) => <Input {...p} value={f.helpline} onChange={(e) => setF({ ...f, helpline: e.target.value })} />}</Field>
            <div className="flex items-center justify-between rounded-xl bg-surface-muted p-3 text-sm">
              <span>WhatsApp channel</span>
              <Badge tone={settings.data.messagingProvider === 'WHATSAPP' ? 'success' : 'info'}>
                {settings.data.messagingProvider === 'WHATSAPP' ? 'Live — Meta Cloud API' : 'Simulator (demo)'}
              </Badge>
            </div>
            <p className="text-xs text-ink-muted">The channel is set on the server (MESSAGING_PROVIDER) so it cannot be switched to live from the browser by accident.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
