import { Injectable } from '@nestjs/common';
import type { Notification, Role } from '@prisma/client';
import { Rooms, SocketEvent, type NotificationList, type NotificationView } from '@hp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

export interface NotifyInput {
  title: string;
  body: string;
  link?: string;
}

const toView = (n: Notification): NotificationView => ({
  id: n.id,
  title: n.title,
  body: n.body,
  link: n.link,
  readAt: n.readAt?.toISOString() ?? null,
  createdAt: n.createdAt.toISOString(),
});

/** In-app notifications for staff (bell icon), pushed live over the socket. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async notifyUsers(userIds: number[], input: NotifyInput): Promise<void> {
    const unique = [...new Set(userIds)];
    for (const userId of unique) {
      const n = await this.prisma.notification.create({ data: { userId, ...input } });
      this.realtime.emit(Rooms.user(userId), SocketEvent.NOTIFICATION_CREATED, toView(n));
    }
  }

  async notifyRoles(roles: Role[], input: NotifyInput, departmentId?: number): Promise<void> {
    const users = await this.prisma.user.findMany({
      where: { role: { in: roles }, isActive: true, ...(departmentId ? { departmentId } : {}) },
      select: { id: true },
    });
    await this.notifyUsers(
      users.map((u) => u.id),
      input,
    );
  }

  async list(userId: number): Promise<NotificationList> {
    const [items, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { items: items.map(toView), unread };
  }

  async markRead(userId: number, id: number): Promise<void> {
    await this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
  }

  async markAllRead(userId: number): Promise<void> {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  }
}
