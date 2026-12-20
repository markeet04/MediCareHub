import { FileText } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { LAB_STATUS_LABELS, type LabOrderStatus, type LabOrderView } from '@hp/shared';
import { openLabFile } from '@/api/clinical';
import { Badge, Button, type Tone } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';

const TONE: Record<LabOrderStatus, Tone> = {
  ORDERED: 'neutral',
  SAMPLE_COLLECTED: 'info',
  REPORT_READY: 'warning',
  REVIEWED: 'success',
  CANCELLED: 'neutral',
};

export function LabStatusBadge({ status }: { status: LabOrderStatus }) {
  return (
    <Badge tone={TONE[status]} live={status === 'REPORT_READY'}>
      {LAB_STATUS_LABELS[status]}
    </Badge>
  );
}

/** Opens the uploaded report (fetched with the staff token, never a public URL). */
export function ReportFileButton({ order }: { order: LabOrderView }) {
  const [opening, setOpening] = useState(false);
  if (!order.hasReportFile) return null;
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={<FileText className="size-3.5" />}
      loading={opening}
      onClick={() => {
        setOpening(true);
        openLabFile(order.id)
          .catch((e) => toast.error(errorMessage(e)))
          .finally(() => setOpening(false));
      }}
    >
      {order.reportFileName ?? 'Report'}
    </Button>
  );
}
