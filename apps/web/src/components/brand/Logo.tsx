import { cn } from '@/lib/cn';

/** The MediCare-Hub mark: medical bag with a cross (from the original Blazor landing page). */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={cn('text-brand', className)}>
      <rect x="3" y="8" width="18" height="12" rx="1" fill="currentColor" opacity="0.12" />
      <path d="M20 7H4C2.9 7 2 7.9 2 9V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V9C22 7.9 21.1 7 20 7Z" stroke="currentColor" strokeWidth="2" />
      <path d="M8 7V5C8 3.9 8.9 3 10 3H14C15.1 3 16 3.9 16 5V7" stroke="currentColor" strokeWidth="2" />
      <path d="M12 10V18M8 14H16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Logo + "MediCare-Hub" wordmark, optionally with a subtitle (hospital or portal name). */
export function Brand({ subtitle, compact, className }: { subtitle?: string; compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={compact ? 28 : 32} />
      <div className="leading-tight">
        <p className={cn('font-bold tracking-tight text-ink', compact ? 'text-base' : 'text-lg')}>
          MediCare<span className="text-brand">-Hub</span>
        </p>
        {subtitle && <p className="max-w-48 truncate text-xs text-ink-muted">{subtitle}</p>}
      </div>
    </div>
  );
}
