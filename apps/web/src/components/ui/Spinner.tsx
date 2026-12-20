import { cn } from '@/lib/cn';

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('spinner-border spinner-border-sm', className)} />;
}

/** As in the Blazor pages: a centred `spinner-border text-primary`. */
export function PageSpinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex h-[200px] items-center justify-center">
      <div className="spinner-border text-primary" />
      <span className="visually-hidden">{label}</span>
    </div>
  );
}
