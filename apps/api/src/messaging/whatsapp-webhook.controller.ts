import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, HttpStatus, Logger, Post, Query, Req } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MessageStatus } from '@prisma/client';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Rooms, SocketEvent } from '@hp/shared';
import { Public } from '../common/auth/decorators';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

interface StatusUpdate {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp?: string;
  errors?: Array<{ title?: string; message?: string }>;
}

interface InboundWhatsApp {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  button?: { text: string };
  interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
}

interface WebhookBody {
  entry?: Array<{ changes?: Array<{ value?: { statuses?: StatusUpdate[]; messages?: InboundWhatsApp[] } }> }>;
}

/** Event consumed by the self-service assistant (assistant.service.ts). */
export const WHATSAPP_INBOUND_EVENT = 'whatsapp.inbound';

const RANK: Record<MessageStatus, number> = { QUEUED: 0, SKIPPED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4 };
const MAP: Record<StatusUpdate['status'], MessageStatus> = {
  sent: MessageStatus.SENT,
  delivered: MessageStatus.DELIVERED,
  read: MessageStatus.READ,
  failed: MessageStatus.FAILED,
};

/**
 * Meta webhook: delivery receipts for outbound messages.
 * Configure in the Meta app dashboard with callback URL `<api>/api/webhooks/whatsapp`.
 */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly events: EventEmitter2,
  ) {}

  /** Subscription handshake. */
  @Get()
  verify(@Query('hub.mode') mode: string, @Query('hub.verify_token') token: string, @Query('hub.challenge') challenge: string): string {
    const expected = this.config.get('WHATSAPP_VERIFY_TOKEN');
    if (mode === 'subscribe' && expected && token === expected) return challenge;
    throw new ForbiddenException();
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(@Req() req: RawBodyRequest<Request>, @Headers('x-hub-signature-256') signature: string, @Body() body: WebhookBody) {
    this.assertSignature(req.rawBody, signature);

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const s of change.value?.statuses ?? []) await this.applyStatus(s);
        for (const m of change.value?.messages ?? []) {
          const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
          if (!text) {
            this.logger.log(`Ignoring inbound ${m.type} message from ${m.from}`);
            continue;
          }
          this.events.emit(WHATSAPP_INBOUND_EVENT, { phone: `+${m.from}`, text, providerMessageId: m.id });
        }
      }
    }
    return { received: true };
  }

  private async applyStatus(s: StatusUpdate): Promise<void> {
    const message = await this.prisma.message.findUnique({ where: { providerMessageId: s.id } });
    if (!message) return;
    const next = MAP[s.status];
    if (!next || RANK[next] <= RANK[message.status]) return; // receipts can arrive out of order

    const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
    await this.prisma.message.update({
      where: { id: message.id },
      data: {
        status: next,
        ...(next === MessageStatus.DELIVERED ? { deliveredAt: at } : {}),
        ...(next === MessageStatus.READ ? { readAt: at, deliveredAt: message.deliveredAt ?? at } : {}),
        ...(next === MessageStatus.FAILED ? { error: s.errors?.map((e) => e.message ?? e.title).join('; ') ?? 'Delivery failed' } : {}),
      },
    });
    this.realtime.emit(Rooms.staff(), SocketEvent.MESSAGE_UPDATED, { messageId: message.id, phone: message.toPhone });
  }

  private assertSignature(raw: Buffer | undefined, header: string | undefined): void {
    const secret = this.config.get('WHATSAPP_APP_SECRET');
    if (!secret || !raw || !header?.startsWith('sha256=')) throw new ForbiddenException('Invalid signature');
    const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`);
    const given = Buffer.from(header);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new ForbiddenException('Invalid signature');
  }
}
