import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuditLogView,
  AuditQuery,
  ConversationSummary,
  CreateDepartmentRequest,
  CreateScheduleRequest,
  CreateUserRequest,
  CreateUserResponse,
  DepartmentAdminView,
  DepartmentView,
  DoctorView,
  MessageQuery,
  MessageTemplateDefinition,
  MessageView,
  NotificationList,
  Paginated,
  ResetPasswordResponse,
  ScheduleQuery,
  ScheduleView,
  SettingsView,
  UpdateDepartmentRequest,
  UpdateScheduleRequest,
  UpdateSettingsRequest,
  UpdateUserRequest,
  UserQuery,
  UserView,
} from '@hp/shared';
import { api } from '@/lib/api-client';
import { keys } from './keys';

// ── reference data (long-lived) ──

export const useDepartments = () =>
  useQuery({ queryKey: keys.departments.all, queryFn: () => api<DepartmentView[]>('/departments'), staleTime: 5 * 60_000 });

export const useDepartmentsAdmin = () => useQuery({ queryKey: keys.departments.admin, queryFn: () => api<DepartmentAdminView[]>('/departments/admin') });

export const useDoctors = (departmentId?: number) =>
  useQuery({ queryKey: keys.doctors(departmentId), queryFn: () => api<DoctorView[]>('/doctors', { query: { departmentId } }), staleTime: 5 * 60_000 });

export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: () => api<SettingsView>('/settings'), staleTime: 60_000 });

export function useSaveDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: (CreateDepartmentRequest | UpdateDepartmentRequest) & { id?: number }) =>
      id ? api<DepartmentAdminView>(`/departments/${id}`, { method: 'PATCH', body }) : api<DepartmentAdminView>('/departments', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.departments.all }),
  });
}

export function useRotateDisplayKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<DepartmentAdminView>(`/departments/${id}/rotate-display-key`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.departments.all }),
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateSettingsRequest) => api<SettingsView>('/settings', { method: 'PATCH', body }),
    onSuccess: (data) => qc.setQueryData(keys.settings, data),
  });
}

// ── schedules ──

export const useSchedules = (q: ScheduleQuery) => useQuery({ queryKey: keys.schedules(q), queryFn: () => api<ScheduleView[]>('/schedules', { query: { ...q } }) });

export function useSaveSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: (CreateScheduleRequest | UpdateScheduleRequest) & { id?: number }) =>
      id ? api<ScheduleView>(`/schedules/${id}`, { method: 'PATCH', body }) : api<ScheduleView>('/schedules', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['schedules'] }),
  });
}

export function useDeleteSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/schedules/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['schedules'] }),
  });
}

// ── users ──

export const useUsers = (q: UserQuery, enabled = true) =>
  useQuery({ queryKey: keys.users(q), queryFn: () => api<UserView[]>('/users', { query: { ...q } }), enabled });

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateUserRequest) => api<CreateUserResponse>('/users', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateUserRequest & { id: number }) => api<UserView>(`/users/${id}`, { method: 'PATCH', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
}

export const useResetPassword = () =>
  useMutation({ mutationFn: (id: number) => api<ResetPasswordResponse>(`/users/${id}/reset-password`, { method: 'POST' }) });

// ── notifications ──

export const useNotifications = (enabled: boolean) =>
  useQuery({ queryKey: keys.notifications, queryFn: () => api<NotificationList>('/notifications'), enabled, refetchInterval: 120_000 });

export function useMarkNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id?: number) => api<void>(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.notifications }),
  });
}

// ── messages ──

export const useMessages = (q: MessageQuery) =>
  useQuery({ queryKey: keys.messages.list(q), queryFn: () => api<Paginated<MessageView>>('/messages', { query: { ...q } }), placeholderData: keepPreviousData });

export const useConversations = () =>
  useQuery({ queryKey: keys.messages.conversations, queryFn: () => api<ConversationSummary[]>('/messages/conversations') });

export const useConversation = (phone: string | null) =>
  useQuery({
    queryKey: keys.messages.conversation(phone ?? ''),
    queryFn: () => api<MessageView[]>(`/messages/conversations/${encodeURIComponent(phone!)}`),
    enabled: !!phone,
  });

export const useTemplates = () =>
  useQuery({ queryKey: keys.messages.templates, queryFn: () => api<MessageTemplateDefinition[]>('/messages/templates'), staleTime: Infinity });

export function useRetryMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<MessageView>(`/messages/${id}/retry`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.messages.all }),
  });
}

// ── audit ──

export const useAudit = (q: AuditQuery) =>
  useQuery({ queryKey: keys.audit(q), queryFn: () => api<Paginated<AuditLogView>>('/audit', { query: { ...q } }), placeholderData: keepPreviousData });

/** Nurse in charge / manager sets today's on-duty doctor (receives handed-over results). */
export function useSetOnDuty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ departmentId, doctorId }: { departmentId: number; doctorId: number | null }) =>
      api<DepartmentView>(`/departments/${departmentId}/on-duty`, { method: 'POST', body: { doctorId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.departments.all }),
  });
}
