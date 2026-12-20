import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@hp/shared';
import { EmptyState, PageSpinner } from '@/components/ui';
import { useAuth } from './AuthProvider';

/** Requires a signed-in user who has set their own password. */
export function RequireAuth() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <PageSpinner label="Signing in…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  return <Outlet />;
}

/** Hides a route from roles that cannot use it (the API enforces the same rule). */
export function RequireRole({ roles, children }: { roles: Role[]; children?: ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-6" />}
        title="You don’t have access to this page"
        description="Ask an administrator if you think you should."
      />
    );
  }
  return children ? <>{children}</> : <Outlet />;
}
