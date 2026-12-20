import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { SOCKET_NAMESPACE, SocketEvent, type ClientToServerEvents, type ServerToClientEvents } from '@hp/shared';
import { keys } from '@/api/keys';
import { useAuth } from '@/auth/AuthProvider';
import { refreshSession, sessionStore } from '@/lib/api-client';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const ConnectedContext = createContext(false);
export const useRealtimeConnected = () => useContext(ConnectedContext);

/** Which cached queries each server event makes stale. */
const INVALIDATES: Record<keyof ServerToClientEvents, QueryKey[]> = {
  [SocketEvent.QUEUE_UPDATED]: [keys.sessions.all, keys.dashboard.all],
  [SocketEvent.SESSION_UPDATED]: [keys.sessions.all, keys.dashboard.all],
  [SocketEvent.ADMISSION_UPDATED]: [keys.admissions.all],
  [SocketEvent.COMPLAINT_UPDATED]: [keys.complaints.all, keys.dashboard.all],
  [SocketEvent.MESSAGE_UPDATED]: [keys.messages.all, keys.admissions.all, keys.chat.all],
  [SocketEvent.NOTIFICATION_CREATED]: [keys.notifications],
  [SocketEvent.LAB_UPDATED]: [keys.labs.all, keys.sessions.all, keys.dashboard.all],
  [SocketEvent.GATE_UPDATED]: [keys.gate.all, keys.admissions.all, keys.dashboard.all],
  [SocketEvent.CLAIM_UPDATED]: [keys.claims.all, keys.dashboard.all],
  [SocketEvent.BILLING_UPDATED]: [keys.billing.all, keys.admissions.all],
  [SocketEvent.PHARMACY_UPDATED]: [keys.pharmacy.all, keys.dashboard.all],
  [SocketEvent.FAULT_UPDATED]: [keys.faults.all, keys.dashboard.all],
  [SocketEvent.FEEDBACK_UPDATED]: [keys.feedback.all, keys.dashboard.all],
};

/**
 * Keeps every open screen live: the server pushes "X changed" events and the
 * affected queries refetch. Events are coalesced so a burst (e.g. 50 messages
 * going out) causes one refetch, not fifty.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (status !== 'authenticated') return;

    const socket: AppSocket = io(SOCKET_NAMESPACE, {
      auth: (cb) => cb({ token: sessionStore.token ?? '' }),
      transports: ['websocket'],
    });

    const pending = new Map<string, QueryKey>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const invalidate = (event: keyof ServerToClientEvents) => {
      for (const key of INVALIDATES[event]) pending.set(JSON.stringify(key), key);
      clearTimeout(timer);
      timer = setTimeout(() => {
        pending.forEach((key) => void queryClient.invalidateQueries({ queryKey: key }));
        pending.clear();
      }, 300);
    };

    for (const event of Object.keys(INVALIDATES) as Array<keyof ServerToClientEvents>) {
      socket.on(event, () => invalidate(event));
    }
    socket.on(SocketEvent.NOTIFICATION_CREATED, (n) => toast(n.title, { description: n.body }));

    let everConnected = false;
    socket.on('connect', () => {
      setConnected(true);
      // After a drop, catch up on anything missed while disconnected.
      if (everConnected) void queryClient.invalidateQueries();
      everConnected = true;
    });
    socket.on('disconnect', async (reason) => {
      setConnected(false);
      // The server drops sockets whose token expired; refresh and reconnect.
      if (reason === 'io server disconnect' && (await refreshSession())) socket.connect();
    });

    return () => {
      clearTimeout(timer);
      socket.disconnect();
      setConnected(false);
    };
  }, [status, queryClient]);

  return <ConnectedContext.Provider value={connected}>{children}</ConnectedContext.Provider>;
}
