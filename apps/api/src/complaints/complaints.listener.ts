import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Role } from '@prisma/client';
import { MessageTemplateKey } from '@hp/shared';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { ComplaintAssignedEvent, ComplaintCreatedEvent, ComplaintEscalatedEvent, ComplaintResolvedEvent } from './complaints.events';

/** Complaint events → staff notifications and messages to the complainant. */
@Injectable()
export class ComplaintsListener {
  private readonly logger = new Logger(ComplaintsListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  @OnEvent(ComplaintCreatedEvent.key, { async: true })
  async onCreated(e: ComplaintCreatedEvent): Promise<void> {
    await this.safely('complaint created', async () => {
      const c = await this.load(e.complaintId);
      const link = `/complaints/${c.id}`;
      const summary = `${c.ticketNo}${c.department ? ` · ${c.department.name}` : ''}: ${c.description.slice(0, 140)}`;
      if (c.assigneeId) {
        await this.notifications.notifyUsers([c.assigneeId], { title: 'New complaint assigned to you', body: summary, link });
      } else {
        await this.notifications.notifyRoles([Role.ADMIN, Role.MANAGER], { title: 'New complaint needs a department', body: summary, link });
      }
      if (c.phone) {
        const { complaintSlaHours } = await this.settings.get();
        // Leaving a number on the form is the request to be updated about this ticket.
        await this.messaging.send({
          template: MessageTemplateKey.COMPLAINT_RECEIVED,
          to: c.phone,
          vars: { ticketNo: c.ticketNo, hours: complaintSlaHours },
          optedIn: true,
          entity: { type: 'Complaint', id: c.id },
        });
      }
    });
  }

  @OnEvent(ComplaintAssignedEvent.key, { async: true })
  async onAssigned(e: ComplaintAssignedEvent): Promise<void> {
    await this.safely('complaint assigned', async () => {
      const c = await this.load(e.complaintId);
      await this.notifications.notifyUsers([e.assigneeId], {
        title: 'Complaint assigned to you',
        body: `${c.ticketNo}: ${c.description.slice(0, 140)}`,
        link: `/complaints/${c.id}`,
      });
    });
  }

  @OnEvent(ComplaintEscalatedEvent.key, { async: true })
  async onEscalated(e: ComplaintEscalatedEvent): Promise<void> {
    await this.safely('complaint escalated', async () => {
      const c = await this.load(e.complaintId);
      const input = {
        title: `Overdue complaint escalated: ${c.ticketNo}`,
        body: `${c.department?.name ?? 'No department'} · not closed by the deadline. ${c.description.slice(0, 120)}`,
        link: `/complaints/${c.id}`,
      };
      await this.notifications.notifyRoles([Role.ADMIN, Role.MANAGER], input);
      if (c.assigneeId) await this.notifications.notifyUsers([c.assigneeId], input);
    });
  }

  @OnEvent(ComplaintResolvedEvent.key, { async: true })
  async onResolved(e: ComplaintResolvedEvent): Promise<void> {
    await this.safely('complaint resolved', async () => {
      const c = await this.load(e.complaintId);
      if (!c.phone || !c.resolution) return;
      await this.messaging.send({
        template: MessageTemplateKey.COMPLAINT_RESOLVED,
        to: c.phone,
        vars: { ticketNo: c.ticketNo, resolution: c.resolution },
        optedIn: true,
        entity: { type: 'Complaint', id: c.id },
      });
    });
  }

  private load(id: number) {
    return this.prisma.complaint.findUniqueOrThrow({ where: { id }, include: { department: { select: { name: true } } } });
  }

  private async safely(what: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`Failed to handle "${what}" event`, err as Error);
    }
  }
}
