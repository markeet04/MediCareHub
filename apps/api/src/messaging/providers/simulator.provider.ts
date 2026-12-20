import { Injectable, Logger } from '@nestjs/common';
import { MessageProvider, type Message } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { MessagingProviderPort, SendResult } from './messaging-provider';

/**
 * Demo/development channel: nothing leaves the server. Messages appear in the
 * in-app "Demo phone" so the full patient experience can be shown to clients
 * without touching real patients.
 */
@Injectable()
export class SimulatorProvider implements MessagingProviderPort {
  readonly name = MessageProvider.SIMULATOR;
  private readonly logger = new Logger(SimulatorProvider.name);

  async send(message: Message): Promise<SendResult> {
    this.logger.debug(`[simulated WhatsApp → ${message.toPhone}] ${message.body}`);
    return { providerMessageId: `sim-${randomUUID()}`, deliveredImmediately: true };
  }
}
