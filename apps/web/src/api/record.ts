import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateDoctorNoteRequest,
  DoctorNoteQuery,
  DoctorNoteView,
  EncounterInput,
  EncounterView,
  GenerateReportRequest,
  MyPatientRow,
  Paginated,
  PatientVisitOption,
  ReportView,
  RiskAssessmentView,
} from '@hp/shared';
import { api, apiBlob } from '@/lib/api-client';
import { keys } from './keys';

// ── clinical record (carried over from the Blazor HMS) ──

export const useMyPatients = (search?: string) =>
  useQuery({
    queryKey: keys.record.myPatients({ search }),
    queryFn: () => api<MyPatientRow[]>('/my-patients', { query: { search } }),
    placeholderData: keepPreviousData,
  });

export const useEncounters = (patientId: number | null) =>
  useQuery({ queryKey: keys.record.encounters(patientId ?? 0), queryFn: () => api<EncounterView[]>(`/patients/${patientId}/encounters`), enabled: !!patientId });

export function useSaveEncounter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ patientId, id, ...body }: EncounterInput & { patientId: number; id?: number }) =>
      id ? api<EncounterView>(`/encounters/${id}`, { method: 'PATCH', body }) : api<EncounterView>(`/patients/${patientId}/encounters`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.record.all }),
  });
}

export const useVisits = (patientId: number | null) =>
  useQuery({ queryKey: keys.record.visits(patientId ?? 0), queryFn: () => api<PatientVisitOption[]>(`/patients/${patientId}/visits`), enabled: !!patientId });

export const useDoctorNotes = (q: DoctorNoteQuery, enabled = true) =>
  useQuery({
    queryKey: keys.record.notes(q),
    queryFn: () => api<Paginated<DoctorNoteView>>('/doctor-notes', { query: { ...q } }),
    placeholderData: keepPreviousData,
    enabled,
  });

export function useAddNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDoctorNoteRequest) => api<DoctorNoteView>('/doctor-notes', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.record.all }),
  });
}

export const useRiskAssessment = (patientId: number | null) =>
  useQuery({ queryKey: keys.record.risk(patientId ?? 0), queryFn: () => api<RiskAssessmentView | null>(`/patients/${patientId}/risk-assessment`), enabled: !!patientId });

// ── reports ──

export const useReports = () => useQuery({ queryKey: keys.reports, queryFn: () => api<ReportView[]>('/reports') });

export function useGenerateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GenerateReportRequest) => api<ReportView>('/reports', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.reports }),
  });
}

export function useDeleteReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/reports/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.reports }),
  });
}

/** Opens a report PDF in a new tab (fetched with the access token). */
export async function openReport(id: number): Promise<void> {
  const url = URL.createObjectURL(await apiBlob(`/reports/${id}/file`));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
