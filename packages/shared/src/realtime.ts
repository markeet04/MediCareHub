import type { NotificationView } from './contracts';

/**
 * Socket.io contract. The server pushes small "something changed" events and
 * clients refetch through the HTTP API, so there is one source of truth for
 * shapes and permissions.
 */
export const SOCKET_NAMESPACE = '/realtime';

export const SocketEvent = {
  QUEUE_UPDATED: 'queue.updated',
  SESSION_UPDATED: 'session.updated',
  ADMISSION_UPDATED: 'admission.updated',
  COMPLAINT_UPDATED: 'complaint.updated',
  MESSAGE_UPDATED: 'message.updated',
  NOTIFICATION_CREATED: 'notification.created',
  LAB_UPDATED: 'lab.updated',
  GATE_UPDATED: 'gate.updated',
  CLAIM_UPDATED: 'claim.updated',
  BILLING_UPDATED: 'billing.updated',
  PHARMACY_UPDATED: 'pharmacy.updated',
  FAULT_UPDATED: 'fault.updated',
  FEEDBACK_UPDATED: 'feedback.updated',
} as const;
export type SocketEvent = (typeof SocketEvent)[keyof typeof SocketEvent];

export interface ServerToClientEvents {
  [SocketEvent.QUEUE_UPDATED]: (p: { sessionId: number; departmentId: number }) => void;
  [SocketEvent.SESSION_UPDATED]: (p: { sessionId: number; departmentId: number }) => void;
  [SocketEvent.ADMISSION_UPDATED]: (p: { admissionId: number; departmentId: number }) => void;
  [SocketEvent.COMPLAINT_UPDATED]: (p: { complaintId: number }) => void;
  [SocketEvent.MESSAGE_UPDATED]: (p: { messageId: number; phone: string }) => void;
  [SocketEvent.NOTIFICATION_CREATED]: (p: NotificationView) => void;
  [SocketEvent.LAB_UPDATED]: (p: { labOrderId: number }) => void;
  [SocketEvent.GATE_UPDATED]: (p: { eventId: number }) => void;
  [SocketEvent.CLAIM_UPDATED]: (p: { claimId: number }) => void;
  [SocketEvent.BILLING_UPDATED]: (p: { admissionId: number }) => void;
  [SocketEvent.PHARMACY_UPDATED]: (p: { medicineId?: number; prescriptionId?: number }) => void;
  [SocketEvent.FAULT_UPDATED]: (p: { faultId: number }) => void;
  [SocketEvent.FEEDBACK_UPDATED]: (p: { feedbackId: number }) => void;
}

export type ClientToServerEvents = Record<string, never>;

/** Handshake `auth` payload. Staff send a JWT; TV screens send their department display key. */
export type SocketAuth = { token: string } | { departmentId: number; displayKey: string };

export const Rooms = {
  staff: () => 'staff',
  user: (id: number) => `user:${id}`,
  role: (role: string) => `role:${role}`,
  department: (id: number) => `department:${id}`,
  tv: (departmentId: number) => `tv:${departmentId}`,
} as const;
