import { Check, CheckCheck, Clock, MessageCircleOff, XCircle } from 'lucide-react';
import { MESSAGE_STATUS_LABELS, type MessageStatus } from '@hp/shared';
import { cn } from '@/lib/cn';

/** WhatsApp-style ticks for a message's delivery status. */
export function DeliveryStatus({ status, className }: { status: MessageStatus | null; className?: string }) {
  if (!status) return null;
  const icon =
    status === 'READ' ? (
      <CheckCheck className="size-3.5 text-sky-500" />
    ) : status === 'DELIVERED' ? (
      <CheckCheck className="size-3.5" />
    ) : status === 'SENT' ? (
      <Check className="size-3.5" />
    ) : status === 'QUEUED' ? (
      <Clock className="size-3.5" />
    ) : status === 'SKIPPED' ? (
      <MessageCircleOff className="size-3.5" />
    ) : (
      <XCircle className="size-3.5 text-danger" />
    );
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs text-ink-muted', className)} title={MESSAGE_STATUS_LABELS[status]}>
      {icon}
      {MESSAGE_STATUS_LABELS[status]}
    </span>
  );
}
