import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warning';
type Size = 'sm' | 'md' | 'lg' | 'xl';

/**
 * Bootstrap buttons as the Blazor pages use them: pill-shaped, the portal
 * colour for primary actions (btn-primary / btn-teal per layout),
 * btn-outline-secondary for the rest.
 */
const variants: Record<Variant, string> = {
  primary: 'btn-portal',
  secondary: 'btn-outline-secondary',
  ghost: 'btn-light border-0 bg-transparent',
  danger: 'btn-danger',
  success: 'btn-success',
  warning: 'btn-warning',
};

const sizes: Record<Size, string> = {
  sm: 'btn-sm px-3',
  md: 'px-4',
  lg: 'btn-lg px-4',
  /** Touch-first actions on tablets/phones ("Arrived", "Call next"). */
  xl: 'btn-lg min-h-16 px-5 text-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'btn inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-full',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner className="size-4" /> : icon}
      {children}
    </button>
  );
});
