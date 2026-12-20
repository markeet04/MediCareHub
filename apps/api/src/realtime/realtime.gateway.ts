import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { Rooms, SOCKET_NAMESPACE, type ServerToClientEvents } from '@hp/shared';
import type { JwtPayload } from '../common/auth/request-user';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from './realtime.service';

/**
 * Socket.io entry point. Clients authenticate in the handshake:
 *  - staff:  { token: <access JWT> }  → rooms: staff, user:<id>, role:<ROLE>, department:<id>
 *  - TV:     { departmentId, displayKey } → room: tv:<departmentId>
 * CORS is configured by the custom IoAdapter in main.ts.
 */
@WebSocketGateway({ namespace: SOCKET_NAMESPACE })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly realtime: RealtimeService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server<Record<string, never>, ServerToClientEvents>): void {
    this.realtime.attach(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    const auth = (client.handshake.auth ?? {}) as Record<string, unknown>;
    try {
      if (typeof auth.token === 'string') {
        const payload = await this.jwt.verifyAsync<JwtPayload>(auth.token);
        await client.join([Rooms.staff(), Rooms.user(payload.sub), Rooms.role(payload.role)]);
        if (payload.dept) await client.join(Rooms.department(payload.dept));
        return;
      }
      if (typeof auth.displayKey === 'string' && auth.departmentId !== undefined) {
        const department = await this.prisma.department.findFirst({
          where: { id: Number(auth.departmentId), displayKey: auth.displayKey, isActive: true },
          select: { id: true },
        });
        if (department) {
          await client.join(Rooms.tv(department.id));
          return;
        }
      }
      throw new Error('missing or invalid credentials');
    } catch (err) {
      this.logger.debug(`Rejected socket ${client.id}: ${(err as Error).message}`);
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }
}
