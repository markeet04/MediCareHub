import { ChevronDown, FileHeart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { HealthClaimView } from '@hp/shared';
import { useClaims } from '@/api/inpatient';
import { Badge, Card, EmptyState, ErrorState, PageHeader, PageSpinner, Pagination, Segmented } from '@/components/ui';
import { cn } from '@/lib/cn';
import { dueIn } from '@/lib/format';
import { ClaimPanel, ClaimStatusBadge } from './ClaimPanel';

type Filter = 'attention' | 'open' | 'all';

export function ClaimsPage() {
  const [filter, setFilter] = useState<Filter>('attention');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const claims = useClaims({ page, pageSize: 20, attention: filter === 'attention' || undefined, status: filter === 'open' ? 'OPEN' : undefined });

  return (
    <>
      <PageHeader title="Sehat card claims" description="Paperwork and deadlines for health-card admissions. Reminders go out before a deadline is missed." />
      <Segmented
        className="mb-4"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setPage(1);
        }}
        options={[
          { value: 'attention', label: 'Needs attention' },
          { value: 'open', label: 'Open' },
          { value: 'all', label: 'All' },
        ]}
      />
      <Card>
        {claims.isPending ? (
          <PageSpinner />
        ) : claims.isError ? (
          <ErrorState error={claims.error} onRetry={() => void claims.refetch()} />
        ) : claims.data.items.length === 0 ? (
          <EmptyState icon={<FileHeart className="size-6" />} title={filter === 'attention' ? 'No deadlines coming up' : 'No claims'} />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {claims.data.items.map((c) => (
                <ClaimRow key={c.id} claim={c} open={expanded === c.id} onToggle={() => setExpanded(expanded === c.id ? null : c.id)} />
              ))}
            </ul>
            <Pagination page={page} pageSize={20} total={claims.data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function ClaimRow({ claim: c, open, onToggle }: { claim: HealthClaimView; open: boolean; onToggle: () => void }) {
  const next = c.deadlines.filter((d) => !d.completedAt).sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const rel = next && dueIn(next.dueAt);
  const docs = c.checklist.filter((i) => i.done).length;
  return (
    <li>
      <button type="button" onClick={onToggle} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted/50" aria-expanded={open}>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-medium">{c.patient.fullName}</p>
          <p className="text-xs text-ink-muted">
            {c.ward} · docs {docs}/{c.checklist.length}
            {c.claimNumber ? ` · ${c.claimNumber}` : ''}
          </p>
        </div>
        {next && rel && (
          <Badge tone={rel.overdue ? 'danger' : 'warning'}>
            {next.title}: {rel.text}
          </Badge>
        )}
        <ClaimStatusBadge status={c.status} />
        <ChevronDown className={cn('size-4 text-ink-subtle transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-border bg-surface-muted/30 px-4 py-4">
          <ClaimPanel claim={c} />
          <Link to={`/admissions/${c.admissionId}`} className="mt-4 inline-block text-sm text-primary-ink underline">
            Open admission
          </Link>
        </div>
      )}
    </li>
  );
}
