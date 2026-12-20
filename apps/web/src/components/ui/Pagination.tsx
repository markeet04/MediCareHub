import type { ReactNode } from 'react';
import { Button } from './Button';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  /** Optional text before "page x of y", e.g. "120 patients". */
  summary?: ReactNode;
}

/** Card footer with previous/next controls. Renders nothing for a single page. */
export function Pagination({ page, pageSize, total, onChange, summary }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1 && !summary) return null;
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
      <span className="text-ink-muted">
        {summary ? <>{summary} · </> : null}page {page} of {totalPages}
      </span>
      {totalPages > 1 && (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
