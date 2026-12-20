import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}

/**
 * Page title row from the Blazor dashboards: `h4 fw-bold` + muted line on the
 * left; page actions on the right (the bell and user menu are in the top bar).
 */
export function PageHeader({ title, description, actions, back }: PageHeaderProps) {
  return (
    <header className="mb-6 flex items-center justify-between gap-4 max-md:flex-wrap">
      <div className="min-w-0 flex-1">
        {back && <div className="mb-2">{back}</div>}
        <h4 className="mb-1 font-bold">{title}</h4>
        {description && <p className="text-ink-muted">{description}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
        {actions}
      </div>
    </header>
  );
}

interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'default' | 'warning' | 'danger' | 'success';
  /** The lead KPI, as on the Blazor dashboards: solid circle and solid icon disc. */
  solid?: boolean;
}

const toneColor = {
  default: 'var(--portal, #3f6ad8)',
  warning: '#ffc107',
  danger: '#dc3545',
  success: '#198754',
};

/** Dashboard stat card from the Blazor admin dashboard (decorative circle, icon disc, big number). */
export function StatCard({ label, value, hint, icon, tone = 'default', solid = false }: StatCardProps) {
  const color = toneColor[tone];
  return (
    <div className="card card-hover relative h-full overflow-hidden border-0 shadow-sm">
      <div className={cn('absolute -right-[30px] -top-[20px] size-[120px] rounded-full', !solid && 'opacity-10')} style={{ backgroundColor: color }} />
      <div className="card-body relative p-6">
        <div className="mb-3 flex items-center">
          {icon && (
            <div
              className="me-3 flex size-14 shrink-0 items-center justify-center rounded-full [&>svg]:size-6"
              style={solid ? { backgroundColor: color, color: '#fff' } : { backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
            >
              {icon}
            </div>
          )}
          <h6 className="mb-0 pe-16 font-semibold text-ink-muted">{label}</h6>
        </div>
        <h2 className="mb-0 text-4xl font-bold tabular-nums">{value}</h2>
        {hint && (
          <div className="mt-3 flex items-center text-sm" style={{ color: tone === 'warning' ? '#b58105' : color }}>
            {hint}
          </div>
        )}
      </div>
    </div>
  );
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode; count?: number }>;
  className?: string;
}

/** Filter tabs as Bootstrap `nav-pills`. */
export function Segmented<T extends string>({ value, onChange, options, className }: SegmentedProps<T>) {
  return (
    <ul role="tablist" className={cn('nav nav-pills flex flex-wrap gap-1', className)}>
      {options.map((o) => (
        <li key={o.value} className="nav-item">
          <button
            role="tab"
            type="button"
            aria-selected={o.value === value}
            onClick={() => onChange(o.value)}
            className={cn(
              'nav-link inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm',
              o.value === value ? 'active bg-primary text-white' : 'bg-white text-ink-muted shadow-sm hover:text-ink',
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn('badge rounded-full', o.value === value ? 'bg-white/25 text-white' : 'text-bg-light')}>{o.count}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function KeyValue({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mb-0 mt-0.5 break-words font-medium">{children}</dd>
    </div>
  );
}
