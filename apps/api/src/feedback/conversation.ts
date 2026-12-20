import { Prisma } from '@prisma/client';
import type { PrismaService, Tx } from '../prisma/prisma.service';

/** WhatsApp allows free-form replies within 24 h of the patient's last message. */
export const CONVERSATION_WINDOW_MS = 24 * 3_600_000;

export const ConversationState = {
  MENU: 'MENU',
  AWAITING_RATING: 'AWAITING_RATING',
  AWAITING_RATING_COMMENT: 'AWAITING_RATING_COMMENT',
  TIMINGS_DEPARTMENT: 'TIMINGS_DEPARTMENT',
  BOOK_DEPARTMENT: 'BOOK_DEPARTMENT',
  BOOK_DOCTOR: 'BOOK_DOCTOR',
  BOOK_SESSION: 'BOOK_SESSION',
  BOOK_NAME: 'BOOK_NAME',
  BOOK_CONFIRM: 'BOOK_CONFIRM',
  COMPLAINT_TEXT: 'COMPLAINT_TEXT',
} as const;
export type ConversationState = (typeof ConversationState)[keyof typeof ConversationState];

/**
 * Sets the assistant state for a phone without touching the 24-hour window
 * (a business-initiated message does not open the window; only the patient can).
 */
export async function setConversationState(
  prisma: PrismaService | Tx,
  phone: string,
  state: ConversationState,
  context: Record<string, unknown> = {},
): Promise<void> {
  await prisma.conversation.upsert({
    where: { phone },
    create: { phone, state, context: context as Prisma.InputJsonValue, lastInboundAt: new Date(0) },
    update: { state, context: context as Prisma.InputJsonValue },
  });
}
