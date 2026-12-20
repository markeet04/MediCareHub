import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AssignComplaintRequest,
  ComplaintDetail,
  ComplaintQuery,
  ComplaintView,
  CreateQrLocationRequest,
  Paginated,
  PublicQrLocationView,
  QrLocationView,
  StaffCreateComplaintRequest,
  SubmitComplaintRequest,
  SubmitComplaintResponse,
  UpdateQrLocationRequest,
} from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

export const useComplaints = (q: ComplaintQuery) =>
  useQuery({
    queryKey: keys.complaints.list(q),
    queryFn: () => api<Paginated<ComplaintView>>('/complaints', { query: { ...q } }),
    placeholderData: keepPreviousData,
  });

export const useComplaint = (id: number) =>
  useQuery({ queryKey: keys.complaints.detail(id), queryFn: () => api<ComplaintDetail>(`/complaints/${id}`) });

function useInvalidate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.complaints.all }), qc.invalidateQueries({ queryKey: keys.dashboard.all })]);
}

type Action =
  | { kind: 'assign'; body: AssignComplaintRequest }
  | { kind: 'notes'; body: { note: string } }
  | { kind: 'start' }
  | { kind: 'resolve'; body: { resolution: string } };

export function useComplaintAction(id: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (a: Action) => api<ComplaintView>(`/complaints/${id}/${a.kind}`, { method: 'POST', body: 'body' in a ? a.body : undefined }),
    onSuccess: invalidate,
  });
}

export function useCreateComplaint() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: StaffCreateComplaintRequest) => api<ComplaintView>('/complaints', { method: 'POST', body }), onSuccess: invalidate });
}

// ── public QR form ──

export const usePublicQr = (code: string) =>
  useQuery({ queryKey: ['public-qr', code], queryFn: () => api<PublicQrLocationView>(`/public/qr/${code}`, { anonymous: true }), retry: false });

export const useSubmitComplaint = () =>
  useMutation({ mutationFn: (body: SubmitComplaintRequest) => api<SubmitComplaintResponse>('/public/complaints', { method: 'POST', body, anonymous: true }) });

// ── QR locations ──

export const useQrLocations = () => useQuery({ queryKey: keys.qrLocations, queryFn: () => api<QrLocationView[]>('/qr-locations') });

export function useSaveQrLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: (CreateQrLocationRequest | UpdateQrLocationRequest) & { id?: number }) =>
      id ? api<QrLocationView>(`/qr-locations/${id}`, { method: 'PATCH', body }) : api<QrLocationView>('/qr-locations', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.qrLocations }),
  });
}
