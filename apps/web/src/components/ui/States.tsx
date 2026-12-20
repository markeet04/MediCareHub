import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { Button } from './Button';

interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Centred muted message with a large Bootstrap icon, as in the Blazor lists. */
export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center text-ink-muted', className)}>
      <div className="mb-3 text-ink-subtle [&>svg]:size-10">{icon ?? <i className="bi bi-inbox text-5xl" />}</div>
      <h6 className="mb-1 font-semibold text-ink">{title}</h6>
      {description && <p className="max-w-sm text-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** `alert alert-danger` with the error, and a retry. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="alert alert-danger m-4 flex flex-wrap items-center justify-between gap-3" role="alert">
      <span>
        <i className="bi bi-exclamation-triangle me-2" />
        {errorMessage(error)}
      </span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="alert alert-danger mb-0 flex items-start py-2">
      <i className="bi bi-exclamation-triangle me-2" />
      <div>{children}</div>
    </div>
  );
}
