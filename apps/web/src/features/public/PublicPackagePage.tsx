import { CheckCircle2, Package, Phone, XCircle } from 'lucide-react';
import { useParams } from 'react-router';
import { usePublicPackage } from '@/api/service';
import { PublicShell, PublicState } from '@/components/PublicShell';
import { formatPhone } from '@/lib/format';

/** /pk/:id — what a package includes and excludes, shared before admission (pain point 8). */
export function PublicPackagePage() {
  const id = Number(useParams().id);
  const pkg = usePublicPackage(id);
  const p = pkg.data;
  return (
    <PublicShell
      hospital={p?.hospitalName}
      badge={
        <>
          <Package className="size-4" /> Package
        </>
      }
    >
      {!p ? (
        <PublicState loading={pkg.isPending} missing="This package is no longer offered. Please call the hospital." />
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-semibold">{p.name}</h1>
            {p.department && <p className="text-sm text-ink-muted">{p.department.name}</p>}
            <p className="mt-2 text-3xl font-bold tabular-nums text-primary-ink">Rs {p.price.toLocaleString('en-PK')}</p>
          </div>
          <section>
            <h2 className="mb-2 font-medium">Included</h2>
            <ul className="space-y-1.5 text-sm">
              {p.inclusions.map((i) => (
                <li key={i} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {i}
                </li>
              ))}
            </ul>
          </section>
          {p.exclusions.length > 0 && (
            <section>
              <h2 className="mb-2 font-medium">Not included (charged separately)</h2>
              <ul className="space-y-1.5 text-sm">
                {p.exclusions.map((i) => (
                  <li key={i} className="flex gap-2">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-warning" /> {i}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {p.helpline && (
            <a href={`tel:${p.helpline}`} className="flex items-center justify-center gap-2 rounded-xl border border-border py-3 font-medium text-primary-ink">
              <Phone className="size-4" /> {formatPhone(p.helpline)}
            </a>
          )}
        </div>
      )}
    </PublicShell>
  );
}
