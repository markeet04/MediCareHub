import { useQuery } from '@tanstack/react-query';
import type { ComplaintsReport, DashboardOverview, DateRangeQuery, PunctualityRow, WaitTimesReport } from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

export const useOverview = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.dashboard.overview(q), queryFn: () => api<DashboardOverview>('/dashboard/overview', { query: { ...q } }), refetchInterval: 60_000 });

export const usePunctuality = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.dashboard.punctuality(q), queryFn: () => api<PunctualityRow[]>('/dashboard/punctuality', { query: { ...q } }) });

export const useWaitTimes = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.dashboard.waitTimes(q), queryFn: () => api<WaitTimesReport>('/dashboard/wait-times', { query: { ...q } }) });

export const useComplaintsReport = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.dashboard.complaints(q), queryFn: () => api<ComplaintsReport>('/dashboard/complaints', { query: { ...q } }) });
