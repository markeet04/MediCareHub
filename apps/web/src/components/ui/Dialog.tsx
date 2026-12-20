import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** `modal-header bg-primary text-white`, as the Blazor dialogs that announce something. */
  tone?: 'plain' | 'primary';
}

const widths = { sm: 'max-w-[400px]', md: 'max-w-[500px]', lg: 'max-w-[800px]', xl: 'max-w-[1140px]' };

/**
 * Bootstrap modal look (`modal-content border-0 shadow`, centred) on the native
 * <dialog>, which provides focus trapping, Esc and backdrop handling.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', tone = 'plain' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn('mch-modal m-auto w-[calc(100%-2rem)] overflow-visible bg-transparent p-0 backdrop:bg-black/50', widths[size])}
    >
      {open && (
        <div className="modal-content flex max-h-[90vh] flex-col border-0 shadow">
          <div className={cn('modal-header items-start', tone === 'primary' ? 'border-0 bg-primary text-white' : '')}>
            <div className="min-w-0">
              <h5 className="modal-title flex items-center">{title}</h5>
              {description && <p className={cn('mt-1 text-sm', tone === 'primary' ? 'text-white/80' : 'text-ink-muted')}>{description}</p>}
            </div>
            <button type="button" className={cn('btn-close ms-auto', tone === 'primary' && 'btn-close-white')} aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body overflow-y-auto">{children}</div>
          {footer && <div className="modal-footer flex flex-wrap gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  loading?: boolean;
}

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', tone = 'primary', loading }: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-ink-muted">{children}</div>
    </Dialog>
  );
}
