import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreatePatientRequest, Paginated, PatientQuery, PatientView, UpdatePatientRequest } from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

export const usePatients = (q: PatientQuery, enabled = true) =>
  useQuery({
    queryKey: keys.patients.search(q),
    queryFn: () => api<Paginated<PatientView>>('/patients', { query: { ...q } }),
    placeholderData: keepPreviousData,
    enabled,
  });

export function useCreatePatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePatientRequest) => api<PatientView>('/patients', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.patients.all }),
  });
}

export function useUpdatePatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdatePatientRequest & { id: number }) => api<PatientView>(`/patients/${id}`, { method: 'PATCH', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.patients.all }),
  });
}
