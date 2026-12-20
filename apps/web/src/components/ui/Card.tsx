import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** `card border-0 shadow-sm`, lifting on hover like the Blazor layouts. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card card-hover border-0 shadow-sm', className)} {...rest} />;
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** `card-header bg-white py-3 border-0` with an `h5 fw-bold` title. */
export function CardHeader({ title, description, actions, className }: CardHeaderProps) {
  return (
    <div className={cn('card-header flex flex-wrap items-center justify-between gap-3 border-0 bg-white py-3', className)}>
      <div className="min-w-0">
        <h5 className="mb-0 font-bold">{title}</h5>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card-body', className)} {...rest} />;
}
