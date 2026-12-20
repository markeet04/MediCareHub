import { ExternalLink, Plus, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { AdmissionDetail } from '@hp/shared';
import { useIssuePass, usePasses, useRevokePass } from '@/api/inpatient';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Badge, Button, Card, CardHeader, Dialog, EmptyState, Field, InlineError, Input, PageSpinner } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { formatDateTime, formatPhone } from '@/lib/format';

/** Pain point 5: named visitor passes, sent to the visitor on WhatsApp as a QR. */
export function VisitorPassesCard({ admission: a }: { admission: AdmissionDetail }) {
  const user = useUser();
  const passes = usePasses(a.id);
  const revoke = useRevokePass();
  const [issuing, setIssuing] = useState(false);
  const canIssue = a.status === 'ADMITTED' && can(user.role, 'issuePasses');
  const active = passes.data?.filter((p) => p.status === 'ACTIVE') ?? [];

  return (
    <Card>
      <CardHeader
        title="Visitor passes"
        description={`${a.visitorsInside} inside now · ${active.length} active pass(es)`}
        actions={
          canIssue && (
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setIssuing(true)}>
              Issue pass
            </Button>
          )
        }
      />
      {passes.isPending ? (
        <PageSpinner />
      ) : !passes.data?.length ? (
        <EmptyState title="No passes issued" description="Visitors without a pass are stopped at the gate." />
      ) : (
        <ul className="divide-y divide-border">
          {passes.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium">
                  {p.visitorName}
                  {p.relation && <span className="text-ink-muted"> ({p.relation})</span>}
                </p>
                <p className="text-xs text-ink-muted">
                  <span className="font-mono">{p.code}</span> · {formatPhone(p.visitorPhone)} · valid until {formatDateTime(p.validUntil)}
                </p>
              </div>
              {p.insideNow && (
                <Badge tone="info" icon={<UserCheck className="size-3" />}>
                  Inside
                </Badge>
              )}
              {p.status === 'REVOKED' ? <Badge tone="neutral">Revoked</Badge> : <Badge tone="success">Active</Badge>}
              <a href={p.link} target="_blank" rel="noreferrer" className="text-ink-muted hover:text-ink" aria-label="Open pass">
                <ExternalLink className="size-4" />
              </a>
              {p.status === 'ACTIVE' && can(user.role, 'issuePasses') && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger"
                  onClick={() => revoke.mutate(p.id, { onSuccess: () => toast.success('Pass revoked'), onError: (e) => toast.error(errorMessage(e)) })}
                >
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <IssuePassDialog admissionId={a.id} open={issuing} onClose={() => setIssuing(false)} />
    </Card>
  );
}

function IssuePassDialog({ admissionId, open, onClose }: { admissionId: number; open: boolean; onClose: () => void }) {
  const issue = useIssuePass(admissionId);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [cnic, setCnic] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setPhone('');
      setRelation('');
      setCnic('');
      setError(null);
    }
  }, [open]);

  const submit = () =>
    issue.mutate(
      { visitorName: name.trim(), visitorPhone: phone.trim(), relation: relation.trim() || undefined, visitorCnic: cnic.trim() || undefined },
      {
        onSuccess: (p) => {
          toast.success(`Pass ${p.code} issued`, { description: `Sent to ${p.visitorName} on WhatsApp.` });
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Issue a visitor pass"
      description="The visitor receives a QR pass on WhatsApp, valid until discharge."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={issue.isPending} disabled={name.trim().length < 2 || phone.trim().length < 10}>
            Issue & send
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {error && (
          <div className="sm:col-span-2">
            <InlineError>{error}</InlineError>
          </div>
        )}
        <Field label="Visitor name" required>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Mobile (WhatsApp)" required>
          {(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="03xx xxxxxxx" />}
        </Field>
        <Field label="Relation">{(p) => <Input {...p} value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Husband, mother…" />}</Field>
        <Field label="CNIC">{(p) => <Input {...p} value={cnic} onChange={(e) => setCnic(e.target.value)} placeholder="35202-1234567-1" />}</Field>
      </div>
    </Dialog>
  );
}
