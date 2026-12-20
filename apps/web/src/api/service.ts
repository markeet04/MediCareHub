import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ChatEntry,
  ConversationSummary,
  DateRangeQuery,
  FaultQuery,
  FaultTicketView,
  FeedbackQuery,
  FeedbackSummary,
  FeedbackView,
  HandleFeedbackRequest,
  InfoTopicView,
  Paginated,
  PatientView,
  PublicBillView,
  PublicLabReportView,
  PublicPackageView,
  PublicVisitorPassView,
  ServiceItemView,
  SubmitFaultRequest,
  SubmitFaultResponse,
  UpsertInfoTopicRequest,
  UpsertServiceRequest,
} from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

// ── faults ──

export const useFaults = (q: FaultQuery) =>
  useQuery({ queryKey: keys.faults.list(q), queryFn: () => api<Paginated<FaultTicketView>>('/faults', { query: { ...q } }), placeholderData: keepPreviousData });

export function useFaultAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { id: number; action: 'start' } | { id: number; action: 'fix'; note?: string }) =>
      api<FaultTicketView>(`/faults/${a.id}/${a.action}`, { method: 'POST', body: a.action === 'fix' ? { note: a.note } : undefined }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.faults.all }),
  });
}

export function useReportFault(anonymous = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SubmitFaultRequest) => api<SubmitFaultResponse>(anonymous ? '/public/faults' : '/faults', { method: 'POST', body, anonymous }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.faults.all }),
  });
}

// ── services & information ──

export const useServices = (search?: string, includeInactive = false) =>
  useQuery({
    queryKey: keys.directory.services({ search, includeInactive }),
    queryFn: () => api<ServiceItemView[]>('/services', { query: { search, includeInactive } }),
    placeholderData: keepPreviousData,
  });

export const useInfoTopics = (includeInactive = false) =>
  useQuery({ queryKey: keys.directory.topics(includeInactive), queryFn: () => api<InfoTopicView[]>('/info-topics', { query: { includeInactive } }) });

export function useSaveService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpsertServiceRequest & { id?: number }) =>
      id ? api<ServiceItemView>(`/services/${id}`, { method: 'PATCH', body }) : api<ServiceItemView>('/services', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['directory'] }),
  });
}

export function useSaveTopic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpsertInfoTopicRequest & { id?: number }) =>
      id ? api<InfoTopicView>(`/info-topics/${id}`, { method: 'PATCH', body }) : api<InfoTopicView>('/info-topics', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['directory'] }),
  });
}

// ── feedback ──

export const useFeedback = (q: FeedbackQuery) =>
  useQuery({ queryKey: keys.feedback.list(q), queryFn: () => api<Paginated<FeedbackView>>('/feedback', { query: { ...q } }), placeholderData: keepPreviousData });

export const useFeedbackSummary = (q: DateRangeQuery) =>
  useQuery({ queryKey: keys.feedback.summary(q), queryFn: () => api<FeedbackSummary>('/feedback/summary', { query: { ...q } }) });

export function useHandleFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: HandleFeedbackRequest & { id: number }) => api<FeedbackView>(`/feedback/${id}/handle`, { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.feedback.all }),
  });
}

// ── WhatsApp chat (demo phone) ──

export const useChatConversations = () =>
  useQuery({ queryKey: keys.chat.conversations, queryFn: () => api<ConversationSummary[]>('/chat/conversations') });

export const useChatThread = (phone: string | null) =>
  useQuery({ queryKey: keys.chat.thread(phone ?? ''), queryFn: () => api<ChatEntry[]>(`/chat/${encodeURIComponent(phone!)}`), enabled: !!phone });

export function useSimulateInbound() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { phone: string; text: string }) => api<void>('/chat/simulate-inbound', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.chat.all }),
  });
}

// ── patients: eligibility ──

export function useCheckEligibility() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patientId: number) => api<PatientView>(`/patients/${patientId}/check-eligibility`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.patients.all }),
  });
}

// ── public pages (no login) ──

export const usePublicReport = (token: string) =>
  useQuery({ queryKey: ['public', 'report', token], queryFn: () => api<PublicLabReportView>(`/public/reports/${token}`, { anonymous: true }), retry: false });

export const usePublicBill = (token: string) =>
  useQuery({ queryKey: ['public', 'bill', token], queryFn: () => api<PublicBillView>(`/public/bills/${token}`, { anonymous: true }), retry: false });

export const usePublicPackage = (id: number) =>
  useQuery({ queryKey: ['public', 'package', id], queryFn: () => api<PublicPackageView>(`/public/packages/${id}`, { anonymous: true }), retry: false });

export const usePublicPass = (code: string) =>
  useQuery({ queryKey: ['public', 'pass', code], queryFn: () => api<PublicVisitorPassView>(`/public/passes/${code}`, { anonymous: true }), retry: false, refetchInterval: 60_000 });
