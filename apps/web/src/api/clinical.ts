import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ClinicalActivityRow,
  CreateLabOrderRequest,
  CreatePrescriptionRequest,
  CreateReferralRequest,
  DateRangeQuery,
  DispenseRequest,
  LabOrderQuery,
  LabOrderView,
  MedicineQuery,
  MedicineView,
  Paginated,
  PatientClinicalHistory,
  PrescriptionQuery,
  PrescriptionView,
  ReferralView,
  SessionView,
  StockChangeRequest,
  TokenView,
  UpsertMedicineRequest,
} from '@hp/shared';
import { api, apiBlob } from '@/lib/api-client';
import { keys } from './keys';

// ── labs ──

export const useLabOrders = (q: LabOrderQuery) =>
  useQuery({ queryKey: keys.labs.list(q), queryFn: () => api<Paginated<LabOrderView>>('/lab-orders', { query: { ...q } }), placeholderData: keepPreviousData });

function useInvalidateLabs() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.labs.all }), qc.invalidateQueries({ queryKey: keys.sessions.all })]);
}

export function useOrderTest() {
  const invalidate = useInvalidateLabs();
  return useMutation({ mutationFn: (body: CreateLabOrderRequest) => api<LabOrderView>('/lab-orders', { method: 'POST', body }), onSuccess: invalidate });
}

export function useLabAction() {
  const invalidate = useInvalidateLabs();
  return useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'claim' | 'collect-sample' | 'review' | 'cancel' }) => api<LabOrderView>(`/lab-orders/${id}/${action}`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

/** Multipart upload of the result text and/or report file. */
export function useSubmitResult() {
  const invalidate = useInvalidateLabs();
  return useMutation({
    mutationFn: ({ id, resultText, file }: { id: number; resultText?: string; file?: File | null }) => {
      const form = new FormData();
      if (resultText) form.set('resultText', resultText);
      if (file) form.set('file', file);
      return api<LabOrderView>(`/lab-orders/${id}/result`, { method: 'POST', body: form });
    },
    onSuccess: invalidate,
  });
}

/** Opens a staff-only report file in a new tab (fetched with the access token). */
export async function openLabFile(id: number): Promise<void> {
  const url = URL.createObjectURL(await apiBlob(`/lab-orders/${id}/file`));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function useRefer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReferralRequest) => api<ReferralView>('/referrals', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.labs.all }),
  });
}

export const useClinicalHistory = (patientId: number | null) =>
  useQuery({ queryKey: keys.clinical(patientId ?? 0), queryFn: () => api<PatientClinicalHistory>(`/patients/${patientId}/clinical`), enabled: !!patientId });

export const useClinicalActivity = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.clinicalActivity(q), queryFn: () => api<ClinicalActivityRow[]>('/dashboard/clinical-activity', { query: { ...q } }) });

// ── follow-ups, fees, reschedule ──

export const useUpcomingSessions = (doctorId: number | null) =>
  useQuery({ queryKey: keys.upcoming(doctorId ?? 0), queryFn: () => api<SessionView[]>('/sessions/upcoming', { query: { doctorId: doctorId ?? undefined } }), enabled: !!doctorId });

export function useCollectFee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tokenId, amount }: { tokenId: number; amount?: number }) => api<TokenView>(`/tokens/${tokenId}/collect-fee`, { method: 'POST', body: { amount } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.sessions.all }),
  });
}

export function useReschedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tokenId, sessionId }: { tokenId: number; sessionId: number }) => api<TokenView>(`/tokens/${tokenId}/reschedule`, { method: 'POST', body: { sessionId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.sessions.all }),
  });
}

// ── pharmacy ──

export const useMedicines = (q: MedicineQuery, enabled = true) =>
  useQuery({ queryKey: keys.pharmacy.medicines(q), queryFn: () => api<MedicineView[]>('/medicines', { query: { ...q } }), placeholderData: keepPreviousData, enabled });

export const useAlternatives = (id: number | null) =>
  useQuery({ queryKey: keys.pharmacy.alternatives(id ?? 0), queryFn: () => api<MedicineView[]>(`/medicines/${id}/alternatives`), enabled: !!id });

export const usePrescriptions = (q: PrescriptionQuery) =>
  useQuery({ queryKey: keys.pharmacy.prescriptions(q), queryFn: () => api<Paginated<PrescriptionView>>('/prescriptions', { query: { ...q } }), placeholderData: keepPreviousData });

function useInvalidatePharmacy() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.pharmacy.all });
}

export function usePrescribe() {
  const invalidate = useInvalidatePharmacy();
  return useMutation({ mutationFn: (body: CreatePrescriptionRequest) => api<PrescriptionView>('/prescriptions', { method: 'POST', body }), onSuccess: invalidate });
}

export function useDispense() {
  const invalidate = useInvalidatePharmacy();
  return useMutation({
    mutationFn: ({ id, ...body }: DispenseRequest & { id: number }) => api<PrescriptionView>(`/prescriptions/${id}/dispense`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useStockChange() {
  const invalidate = useInvalidatePharmacy();
  return useMutation({
    mutationFn: ({ id, ...body }: StockChangeRequest & { id: number }) => api<MedicineView>(`/medicines/${id}/stock`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useSaveMedicine() {
  const invalidate = useInvalidatePharmacy();
  return useMutation({
    mutationFn: ({ id, ...body }: UpsertMedicineRequest & { id?: number }) =>
      id ? api<MedicineView>(`/medicines/${id}`, { method: 'PATCH', body }) : api<MedicineView>('/medicines', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}
