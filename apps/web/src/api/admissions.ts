import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdmissionDetail,
  AdmissionQuery,
  AdmissionView,
  AttendantUpdateView,
  CreateAdmissionRequest,
  SendAttendantUpdateRequest,
  UpdateAdmissionRequest,
} from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

export const useAdmissions = (q: AdmissionQuery) =>
  useQuery({ queryKey: keys.admissions.list(q), queryFn: () => api<AdmissionView[]>('/admissions', { query: { ...q } }) });

export const useAdmission = (id: number) =>
  useQuery({ queryKey: keys.admissions.detail(id), queryFn: () => api<AdmissionDetail>(`/admissions/${id}`) });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.admissions.all });
}

export function useCreateAdmission() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: CreateAdmissionRequest) => api<AdmissionView>('/admissions', { method: 'POST', body }), onSuccess: invalidate });
}

export function useUpdateAdmission() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateAdmissionRequest & { id: number }) => api<AdmissionView>(`/admissions/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useSendAttendantUpdate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: SendAttendantUpdateRequest & { id: number }) =>
      api<AttendantUpdateView>(`/admissions/${id}/updates`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useDischarge() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: number) => api<AdmissionView>(`/admissions/${id}/discharge`, { method: 'POST' }), onSuccess: invalidate });
}
