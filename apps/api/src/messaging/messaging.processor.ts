import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { MessageStatus } from '@prisma/client';
import { UnrecoverableError, type Job } from 'bullmq';
import { Rooms, SocketEvent } from '@hp/shared';
import { Queues } from '../jobs/redis';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { MessageJob } from './messaging.service';
import { MESSAGING_PROVIDER, PermanentSendError, type MessagingProviderPort } from './providers/messaging-provider';

/** Delivers outbox messages. Rate-limited to stay inside the WhatsApp throughput tier. */
@Processor(Queues.MESSAGES, {
  concurrency: 5,
  limiter: { max: Number(process.env.MESSAGING_RATE_PER_SECOND ?? 20), duration: 1_000 },
})
export class MessagingProcessor extends WorkerHost {
  private readonly logger = new Logger(MessagingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    @Inject(MESSAGING_PROVIDER) private readonly provider: MessagingProviderPort,
  ) {
    super();
  }

  async process(job: Job<MessageJob>): Promise<void> {
    const message = await this.prisma.message.findUnique({ where: { id: job.data.messageId } });
    if (!message || message.status !== MessageStatus.QUEUED) return; // already handled or cancelled

    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    try {
      const result = await this.provider.send(message);
      const now = new Date();
      await this.prisma.message.update({
        where: { id: message.id },
        data: {
          status: result.deliveredImmediately ? MessageStatus.DELIVERED : MessageStatus.SENT,
          providerMessageId: result.providerMessageId,
          attempts: { increment: 1 },
          error: null,
          sentAt: now,
          deliveredAt: result.deliveredImmediately ? now : undefined,
        },
      });
    } catch (err) {
      const permanent = err instanceof PermanentSendError;
      const error = (err as Error).message.slice(0, 500);
      await this.prisma.message.update({
        where: { id: message.id },
        data: {
          attempts: { increment: 1 },
          error,
          ...(permanent || isLastAttempt ? { status: MessageStatus.FAILED } : {}),
        },
      });
      this.logger.warn(`Message ${message.id} to ${message.toPhone} failed: ${error}`);
      if (permanent) throw new UnrecoverableError(error);
      throw err;
    } finally {
      this.realtime.emit(Rooms.staff(), SocketEvent.MESSAGE_UPDATED, { messageId: message.id, phone: message.toPhone });
    }
  }
}
