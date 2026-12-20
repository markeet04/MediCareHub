import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { MessageStatus, Prisma, type Message } from '@prisma/client';
import type { Queue } from 'bullmq';
import {
  MESSAGE_TEMPLATES,
  renderTemplate,
  type ConversationSummary,
  type MessageTemplateKey,
  type MessageView,
  type Paginated,
} from '@hp/shared';
import { paginate } from '../common/validation';
import { Queues } from '../jobs/redis';
import { PrismaService } from '../prisma/prisma.service';
import type { MessageQueryDto } from './messaging.dto';
import { MESSAGING_PROVIDER, type MessagingProviderPort } from './providers/messaging-provider';

export interface SendMessageInput {
  template: MessageTemplateKey;
  to: string;
  recipientName?: string | null;
  vars: Record<string, string | number>;
  /** Recipient consented to WhatsApp messages. If false the message is recorded as SKIPPED, never sent. */
  optedIn: boolean;
  entity?: { type: string; id: number };
}

export interface MessageJob {
  messageId: number;
}

export const toMessageView = (m: Message): MessageView => ({
  id: m.id,
  provider: m.provider,
  toPhone: m.toPhone,
  recipientName: m.recipientName,
  template: m.template as MessageTemplateKey,
  body: m.body,
  status: m.status,
  error: m.error,
  attempts: m.attempts,
  entityType: m.entityType,
  entityId: m.entityId,
  createdAt: m.createdAt.toISOString(),
  sentAt: m.sentAt?.toISOString() ?? null,
  deliveredAt: m.deliveredAt?.toISOString() ?? null,
});

/**
 * Outbox: every patient/attendant message is first written to `messages`, then
 * delivered asynchronously by MessagingProcessor. Callers never block on the
 * provider, a check-in can fan out to hundreds of messages, and every message
 * has an auditable status.
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(Queues.MESSAGES) private readonly queue: Queue<MessageJob>,
    @Inject(MESSAGING_PROVIDER) private readonly provider: MessagingProviderPort,
  ) {}

  async send(input: SendMessageInput): Promise<Message> {
    const def = MESSAGE_TEMPLATES[input.template];
    const vars = Object.fromEntries(Object.entries(input.vars).map(([k, v]) => [k, String(v)]));
    const message = await this.prisma.message.create({
      data: {
        provider: this.provider.name,
        toPhone: input.to,
        recipientName: input.recipientName ?? null,
        template: input.template,
        variables: vars as Prisma.InputJsonValue,
        body: renderTemplate(def, vars),
        status: input.optedIn ? MessageStatus.QUEUED : MessageStatus.SKIPPED,
        error: input.optedIn ? null : 'Recipient has not opted in to WhatsApp messages',
        entityType: input.entity?.type,
        entityId: input.entity?.id,
      },
    });
    if (input.optedIn) await this.enqueue(message.id);
    return message;
  }

  async sendMany(inputs: SendMessageInput[]): Promise<Message[]> {
    const out: Message[] = [];
    for (const input of inputs) out.push(await this.send(input));
    return out;
  }

  async retry(id: number): Promise<MessageView> {
    const m = await this.prisma.message.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Message not found');
    if (m.status !== MessageStatus.FAILED) throw new BadRequestException('Only failed messages can be retried');
    const updated = await this.prisma.message.update({ where: { id }, data: { status: MessageStatus.QUEUED, error: null } });
    await this.enqueue(id, `retry-${Date.now()}`);
    return toMessageView(updated);
  }

  async list(q: MessageQueryDto): Promise<Paginated<MessageView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.MessageWhereInput = { toPhone: q.phone, status: q.status, template: q.template };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.message.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.message.count({ where }),
    ]);
    return { items: rows.map(toMessageView), total, page, pageSize };
  }

  /** One row per recipient phone, newest conversation first (powers the demo phone). */
  async conversations(): Promise<ConversationSummary[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{ to_phone: string; recipient_name: string | null; body: string; created_at: Date; count: bigint }>
    >`
      SELECT DISTINCT ON (m.to_phone)
             m.to_phone, m.recipient_name, m.body, m.created_at,
             COUNT(*) OVER (PARTITION BY m.to_phone) AS count
      FROM messages m
      WHERE m.status <> 'SKIPPED'
      ORDER BY m.to_phone, m.created_at DESC`;
    return rows
      .map((r) => ({
        phone: r.to_phone,
        recipientName: r.recipient_name,
        lastMessage: r.body,
        lastAt: r.created_at.toISOString(),
        count: Number(r.count),
      }))
      .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
      .slice(0, 200);
  }

  async conversation(phone: string): Promise<MessageView[]> {
    const rows = await this.prisma.message.findMany({
      where: { toPhone: phone, status: { not: MessageStatus.SKIPPED } },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return rows.map(toMessageView);
  }

  private async enqueue(messageId: number, suffix = ''): Promise<void> {
    await this.queue.add(
      'send',
      { messageId },
      {
        jobId: `message-${messageId}${suffix ? `-${suffix}` : ''}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: 1_000,
        removeOnFail: 5_000,
      },
    );
  }
}
