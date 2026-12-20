import { Injectable, Logger } from '@nestjs/common';
import type { Server } from 'socket.io';
import { Rooms, SocketEvent, type ServerToClientEvents } from '@hp/shared';

type EventArgs<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

/** Thin, typed facade over the Socket.io server so domain code never touches sockets directly. */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private server: Server<Record<string, never>, ServerToClientEvents> | null = null;

  attach(server: Server<Record<string, never>, ServerToClientEvents>): void {
    this.server = server;
  }

  emit<E extends keyof ServerToClientEvents>(rooms: string | string[], event: E, payload: EventArgs<E>): void {
    if (!this.server) {
      this.logger.warn(`Socket server not ready; dropped "${event}"`);
      return;
    }
    // Socket.io's typed emit cannot narrow a generic event key, hence the cast.
    (this.server.to(rooms) as unknown as { emit: (e: string, p: unknown) => void }).emit(event, payload);
  }

  queueChanged(sessionId: number, departmentId: number): void {
    this.emit([Rooms.staff(), Rooms.tv(departmentId)], SocketEvent.QUEUE_UPDATED, { sessionId, departmentId });
  }

  sessionChanged(sessionId: number, departmentId: number): void {
    this.emit([Rooms.staff(), Rooms.tv(departmentId)], SocketEvent.SESSION_UPDATED, { sessionId, departmentId });
  }
}
