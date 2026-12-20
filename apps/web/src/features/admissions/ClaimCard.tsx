import { FileHeart } from 'lucide-react';
import { toast } from 'sonner';
import type { AdmissionDetail } from '@hp/shared';
import { useAdmissionClaim, useOpenClaim } from '@/api/inpatient';
import { useUser } from '@/auth/AuthProvider';
import { can } from '@/auth/roles';
import { Button, Card, CardBody, CardHeader, EmptyState, PageSpinner } from '@/components/ui';
import { ClaimPanel, ClaimStatusBadge } from '@/features/claims/ClaimPanel';
import { errorMessage } from '@/lib/api-client';

/** Pain point 7 on the admission: open the Sehat card claim and track its paperwork. */
export function ClaimCard({ admission: a }: { admission: AdmissionDetail }) {
  const user = useUser();
  const allowed = can(user.role, 'claims');
  const claim = useAdmissionClaim(a.id, allowed);
  const open = useOpenClaim(a.id);
  if (!allowed) return null;

  return (
    <Card>
      <CardHeader title="Sehat card claim" actions={claim.data && <ClaimStatusBadge status={claim.data.status} />} />
      {claim.isPending ? (
        <PageSpinner />
      ) : claim.data ? (
        <CardBody>
          <ClaimPanel claim={claim.data} />
        </CardBody>
      ) : (
        <EmptyState
          icon={<FileHeart className="size-6" />}
          title="No claim opened"
          description="For patients with a Sehat card. Opens the document checklist and deadline reminders."
          action={
            <Button
              loading={open.isPending}
              onClick={() => open.mutate({}, { onSuccess: () => toast.success('Claim opened'), onError: (e) => toast.error(errorMessage(e)) })}
            >
              Open claim
            </Button>
          }
        />
      )}
    </Card>
  );
}
