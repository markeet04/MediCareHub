import type { ReactNode } from 'react';
import { Brand } from '@/components/brand/Logo';
import { PageSpinner } from '@/components/ui';

interface Props {
  children: ReactNode;
  hospital?: string;
  /** Small label on the right of the header, e.g. "Lab report". */
  badge?: ReactNode;
}

/** Frame for the no-login pages patients and visitors open from WhatsApp links or QR codes. */
export function PublicShell({ children, hospital, badge }: Props) {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Brand compact subtitle={hospital} />
          {badge && <span className="flex items-center gap-1.5 text-sm font-medium text-primary-ink">{badge}</span>}
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">{children}</div>
      </div>
    </div>
  );
}

/** Loading / not-found states shared by the public pages. */
export function PublicState({ loading, missing }: { loading: boolean; missing: string }) {
  return loading ? <PageSpinner /> : <p className="py-8 text-center text-ink-muted">{missing}</p>;
}
