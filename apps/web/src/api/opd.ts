import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CloseSessionRequest, IssueTokenRequest, SessionDetail, SessionQuery, SessionView, TokenView, TvBoard } from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

export type TokenAction = 'check-in' | 'call' | 'start' | 'complete' | 'no-show' | 'cancel';

export const useSessions = (q: SessionQuery) =>
  useQuery({
    queryKey: keys.sessions.list(q),
    queryFn: () => api<SessionView[]>('/sessions', { query: { ...q } }),
    refetchInterval: 60_000, // keeps "x min late" fresh even without events
  });

export const useMySessions = (date?: string) =>
  useQuery({ queryKey: keys.sessions.mine(date), queryFn: () => api<SessionView[]>('/sessions/mine', { query: { date } }), refetchInterval: 60_000 });

export const useSession = (id: number) =>
  useQuery({ queryKey: keys.sessions.detail(id), queryFn: () => api<SessionDetail>(`/sessions/${id}`), refetchInterval: 60_000 });

function useInvalidateSessions() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.sessions.all });
}

export function useArrive() {
  const invalidate = useInvalidateSessions();
  return useMutation({ mutationFn: (sessionId: number) => api<SessionView>(`/sessions/${sessionId}/arrive`, { method: 'POST' }), onSuccess: invalidate });
}

export function useCloseSession() {
  const invalidate = useInvalidateSessions();
  return useMutation({
    mutationFn: ({ sessionId, ...body }: CloseSessionRequest & { sessionId: number }) =>
      api<SessionView>(`/sessions/${sessionId}/close`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useCallNext() {
  const invalidate = useInvalidateSessions();
  return useMutation({ mutationFn: (sessionId: number) => api<TokenView>(`/sessions/${sessionId}/call-next`, { method: 'POST' }), onSuccess: invalidate });
}

export function useTokenAction() {
  const invalidate = useInvalidateSessions();
  return useMutation({
    mutationFn: ({ tokenId, action }: { tokenId: number; action: TokenAction }) => api<TokenView>(`/tokens/${tokenId}/${action}`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useIssueToken() {
  const invalidate = useInvalidateSessions();
  return useMutation({ mutationFn: (body: IssueTokenRequest) => api<TokenView>('/tokens', { method: 'POST', body }), onSuccess: invalidate });
}

export const useTvBoard = (departmentId: number, key: string) =>
  useQuery({
    queryKey: keys.tv(departmentId),
    queryFn: () => api<TvBoard>(`/public/tv/${departmentId}`, { query: { key }, anonymous: true }),
    refetchInterval: 30_000,
    retry: (count, err) => count < 10 && (err as { status?: number }).status !== 403,
  });
