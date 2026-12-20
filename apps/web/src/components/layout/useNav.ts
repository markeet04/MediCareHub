import { useMemo } from 'react';
import { useDepartments } from '@/api/admin';
import { useUser } from '@/auth/AuthProvider';
import { navFor } from './nav';

/** The signed-in user's menu (department heads also get Complaints). */
export function useNav() {
  const user = useUser();
  const { data: departments } = useDepartments();
  const isDepartmentHead = !!departments?.some((d) => d.head?.id === user.id);
  return useMemo(() => navFor({ role: user.role, isDepartmentHead }), [user.role, isDepartmentHead]);
}
