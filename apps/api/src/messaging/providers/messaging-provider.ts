import type { Message, MessageProvider } from '@prisma/client';

export const MESSAGING_PROVIDER = Symbol('MESSAGING_PROVIDER');

export interface SendResult {
  providerMessageId: string;
  /** Simulator only: the message is known to be delivered immediately. */
  deliveredImmediately?: boolean;
}

/**
 * A channel that can deliver an outbox message. Add new channels (e.g. an SMS
 * gateway, or a different WhatsApp BSP) by implementing this interface and
 * selecting it in messaging.module.ts — nothing else changes.
 */
export interface MessagingProviderPort {
  readonly name: MessageProvider;
  send(message: Message): Promise<SendResult>;
}

/** Thrown for errors that will not succeed on retry (bad number, rejected template…). */
export class PermanentSendError extends Error {}
