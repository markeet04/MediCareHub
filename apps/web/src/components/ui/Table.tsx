import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** `table table-hover align-middle mb-0` inside `table-responsive`, as in the Blazor lists. */
export function Table({ className, children, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="table-responsive">
      <table className={cn('table table-hover mb-0 align-middle', className)} {...rest}>
        {children}
      </table>
    </div>
  );
}

/** Header cells sit in a `table-light` head row. */
export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" className={cn('whitespace-nowrap bg-[#f8f9fa] px-4 py-3 text-sm font-semibold first:ps-6 last:pe-6', className)} {...rest} />;
}

export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-4 py-3 first:ps-6 last:pe-6', className)} {...rest} />;
}

export function Tr({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={className} {...rest} />;
}
