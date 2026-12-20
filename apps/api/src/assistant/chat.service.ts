import { Injectable } from '@nestjs/common';
import { MessageStatus } from '@prisma/client';
import type { ChatEntry, ConversationSummary, MessageTemplateKey } from '@hp/shared';
import { PrismaService } from '../prisma/prisma.service';

/** Both directions of every WhatsApp conversation, for the demo phone and support staff. */
@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async conversations(): Promise<ConversationSummary[]> {
    const rows = await this.prisma.$queryRaw<Array<{ phone: string; body: string; at: Date; count: bigint; name: string | null }>>`
      WITH entries AS (
        SELECT to_phone AS phone, body, created_at AS at, recipient_name AS name
        FROM messages WHERE status <> 'SKIPPED'
        UNION ALL
        SELECT phone, body, received_at AS at, NULL AS name FROM inbound_messages
      )
      SELECT DISTINCT ON (e.phone)
             e.phone, e.body, e.at,
             COUNT(*) OVER (PARTITION BY e.phone) AS count,
             COALESCE(
               (SELECT name FROM entries n WHERE n.phone = e.phone AND n.name IS NOT NULL ORDER BY n.at DESC LIMIT 1),
               (SELECT full_name FROM patients p WHERE p.phone = e.phone ORDER BY p.updated_at DESC LIMIT 1)
             ) AS name
      FROM entries e
      ORDER BY e.phone, e.at DESC`;
    return rows
      .map((r) => ({ phone: r.phone, recipientName: r.name, lastMessage: r.body, lastAt: r.at.toISOString(), count: Number(r.count) }))
      .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
      .slice(0, 300);
  }

  async thread(phone: string): Promise<ChatEntry[]> {
    const [out, inbound] = await Promise.all([
      this.prisma.message.findMany({ where: { toPhone: phone, status: { not: MessageStatus.SKIPPED } }, orderBy: { createdAt: 'asc' }, take: 500 }),
      this.prisma.inboundMessage.findMany({ where: { phone }, orderBy: { receivedAt: 'asc' }, take: 500 }),
    ]);
    const entries: ChatEntry[] = [
      ...out.map((m) => ({
        id: `out-${m.id}`,
        direction: 'OUT' as const,
        body: m.body,
        at: m.createdAt.toISOString(),
        status: m.status,
        template: m.template as MessageTemplateKey,
      })),
      ...inbound.map((m) => ({ id: `in-${m.id}`, direction: 'IN' as const, body: m.body, at: m.receivedAt.toISOString(), status: null, template: null })),
    ];
    return entries.sort((a, b) => a.at.localeCompare(b.at));
  }
}
