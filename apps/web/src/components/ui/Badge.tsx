import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

/** `badge rounded-pill bg-*` as in the Blazor pages. */
const tones: Record<Tone, string> = {
  neutral: 'text-bg-light border border-[#dee2e6]',
  primary: 'bg-primary text-white',
  success: 'text-bg-success',
  warning: 'text-bg-warning',
  danger: 'text-bg-danger',
  info: 'text-bg-info',
};

interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  /** Pulsing dot for live states. */
  live?: boolean;
}

export function Badge({ tone = 'neutral', children, icon, className, live }: BadgeProps) {
  return (
    <span className={cn('badge inline-flex items-center gap-1.5 rounded-full font-medium', tones[tone], className)}>
      {live && (
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-current" />
        </span>
      )}
      {icon}
      {children}
    </span>
  );
}
