import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddBillItemRequest,
  AddClaimDeadlineRequest,
  AdmissionFinance,
  BillView,
  CarePackageView,
  ClaimQuery,
  CreateProcedureRequest,
  CreateVisitorPassRequest,
  GateDecisionRequest,
  GateEventQuery,
  GateEventView,
  GateScanRequest,
  HealthClaimView,
  OpenClaimRequest,
  Paginated,
  ProcedureView,
  SendPackageRequest,
  UpdateClaimRequest,
  UpsertPackageRequest,
  VisitorPassView,
} from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

// ── billing & packages ──

export const useFinance = (admissionId: number) =>
  useQuery({ queryKey: keys.billing.finance(admissionId), queryFn: () => api<AdmissionFinance>(`/admissions/${admissionId}/finance`) });

function useInvalidateBilling() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.billing.all }), qc.invalidateQueries({ queryKey: keys.admissions.all })]);
}

export function useAddProcedure(admissionId: number) {
  const invalidate = useInvalidateBilling();
  return useMutation({ mutationFn: (body: CreateProcedureRequest) => api<ProcedureView>(`/admissions/${admissionId}/procedures`, { method: 'POST', body }), onSuccess: invalidate });
}

export function useLogAttendance() {
  const invalidate = useInvalidateBilling();
  return useMutation({ mutationFn: (procedureId: number) => api<ProcedureView>(`/procedures/${procedureId}/attendance`, { method: 'POST' }), onSuccess: invalidate });
}

export function useAddBillItem(admissionId: number) {
  const invalidate = useInvalidateBilling();
  return useMutation({ mutationFn: (body: AddBillItemRequest) => api<BillView>(`/admissions/${admissionId}/bill/items`, { method: 'POST', body }), onSuccess: invalidate });
}

export function useRemoveBillItem() {
  const invalidate = useInvalidateBilling();
  return useMutation({ mutationFn: (itemId: number) => api<BillView>(`/bill-items/${itemId}`, { method: 'DELETE' }), onSuccess: invalidate });
}

export function useSendBill(admissionId: number) {
  const invalidate = useInvalidateBilling();
  return useMutation({ mutationFn: () => api<BillView>(`/admissions/${admissionId}/bill/send`, { method: 'POST' }), onSuccess: invalidate });
}

export const usePackages = (all = false) =>
  useQuery({ queryKey: keys.billing.packages(all), queryFn: () => api<CarePackageView[]>(all ? '/packages/all' : '/packages'), staleTime: 60_000 });

export function useSavePackage() {
  const invalidate = useInvalidateBilling();
  return useMutation({
    mutationFn: ({ id, ...body }: UpsertPackageRequest & { id?: number }) =>
      id ? api<CarePackageView>(`/packages/${id}`, { method: 'PATCH', body }) : api<CarePackageView>('/packages', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export const useSendPackage = () =>
  useMutation({ mutationFn: ({ id, ...body }: SendPackageRequest & { id: number }) => api<void>(`/packages/${id}/send`, { method: 'POST', body }) });

// ── visitors & gate ──

export const usePasses = (admissionId: number) =>
  useQuery({ queryKey: keys.gate.passes(admissionId), queryFn: () => api<VisitorPassView[]>(`/admissions/${admissionId}/passes`) });

function useInvalidateGate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.gate.all }), qc.invalidateQueries({ queryKey: keys.admissions.all })]);
}

export function useIssuePass(admissionId: number) {
  const invalidate = useInvalidateGate();
  return useMutation({ mutationFn: (body: CreateVisitorPassRequest) => api<VisitorPassView>(`/admissions/${admissionId}/passes`, { method: 'POST', body }), onSuccess: invalidate });
}

export function useRevokePass() {
  const invalidate = useInvalidateGate();
  return useMutation({ mutationFn: (id: number) => api<VisitorPassView>(`/passes/${id}/revoke`, { method: 'POST' }), onSuccess: invalidate });
}

export const useGateEvents = (q: GateEventQuery) =>
  useQuery({ queryKey: keys.gate.events(q), queryFn: () => api<Paginated<GateEventView>>('/gate/events', { query: { ...q } }), placeholderData: keepPreviousData });

export function useGateScan() {
  const invalidate = useInvalidateGate();
  return useMutation({ mutationFn: (body: GateScanRequest) => api<GateEventView>('/gate/scan', { method: 'POST', body }), onSuccess: invalidate });
}

export function useGateException() {
  const invalidate = useInvalidateGate();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => api<GateEventView>(`/gate/events/${id}/exception`, { method: 'POST', body: { reason } }),
    onSuccess: invalidate,
  });
}

export function useGateDecision() {
  const invalidate = useInvalidateGate();
  return useMutation({
    mutationFn: ({ id, ...body }: GateDecisionRequest & { id: number }) => api<GateEventView>(`/gate/events/${id}/decide`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

// ── health-card claims ──

export const useClaims = (q: ClaimQuery) =>
  useQuery({ queryKey: keys.claims.list(q), queryFn: () => api<Paginated<HealthClaimView>>('/claims', { query: { ...q } }), placeholderData: keepPreviousData });

export const useAdmissionClaim = (admissionId: number, enabled = true) =>
  useQuery({ queryKey: keys.claims.forAdmission(admissionId), queryFn: () => api<HealthClaimView | null>(`/admissions/${admissionId}/claim`), enabled });

function useInvalidateClaims() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.claims.all });
}

export function useOpenClaim(admissionId: number) {
  const invalidate = useInvalidateClaims();
  return useMutation({ mutationFn: (body: OpenClaimRequest) => api<HealthClaimView>(`/admissions/${admissionId}/claim`, { method: 'POST', body }), onSuccess: invalidate });
}

export function useClaimAction() {
  const invalidate = useInvalidateClaims();
  return useMutation({
    mutationFn: (
      a:
        | { kind: 'update'; claimId: number; body: UpdateClaimRequest }
        | { kind: 'deadline'; claimId: number; body: AddClaimDeadlineRequest }
        | { kind: 'complete'; deadlineId: number }
        | { kind: 'toggle'; itemId: number },
    ) => {
      switch (a.kind) {
        case 'update':
          return api<HealthClaimView>(`/claims/${a.claimId}`, { method: 'PATCH', body: a.body });
        case 'deadline':
          return api<HealthClaimView>(`/claims/${a.claimId}/deadlines`, { method: 'POST', body: a.body });
        case 'complete':
          return api<HealthClaimView>(`/claim-deadlines/${a.deadlineId}/complete`, { method: 'POST' });
        case 'toggle':
          return api<HealthClaimView>(`/claim-checklist/${a.itemId}/toggle`, { method: 'POST' });
      }
    },
    onSuccess: invalidate,
  });
}
