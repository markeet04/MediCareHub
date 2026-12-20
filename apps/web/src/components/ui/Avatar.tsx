import { cn } from '@/lib/cn';

export const initialsOf = (name: string) => {
  const parts = name.replace(/^(Dr|Sister|Mr|Mrs|Ms)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
};

/** Round initials badge in the portal colour, as the Blazor patient tables show. */
export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full font-bold text-primary', className)}
      style={{ width: size, height: size, backgroundColor: 'color-mix(in srgb, var(--portal) 12%, transparent)' }}
    >
      {initialsOf(name)}
    </span>
  );
}
