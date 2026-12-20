import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Role, SessionStatus, TokenStatus } from '@prisma/client';
import { MessageTemplateKey } from '@hp/shared';
import { formatLocalDate, formatLocalTime } from '../common/time';
import { MessagingService, type SendMessageInput } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { formatEta } from './eta';
import {
  DoctorArrivedEvent,
  DoctorLateEvent,
  LongDelayEvent,
  QueueChangedEvent,
  SessionClosedEvent,
  TokenCalledEvent,
  TokenIssuedEvent,
} from './opd.events';
import { OpdQueryService, sessionLocation, type LoadedQueue, type TokenRow } from './opd.query';

const PENDING: TokenStatus[] = [TokenStatus.BOOKED, TokenStatus.WAITING];

/**
 * Event → patient message fan-out. Each handler re-reads current state, so a
 * retried or late event never sends stale information. Failures are logged and
 * never bubble into the HTTP request that raised the event.
 */
@Injectable()
export class OpdListener {
  private readonly logger = new Logger(OpdListener.name);

  constructor(
    private readonly query: OpdQueryService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly prisma: PrismaService,
  ) {}

  @OnEvent(TokenIssuedEvent.key, { async: true })
  async onTokenIssued(e: TokenIssuedEvent): Promise<void> {
    await this.safely('token issued', async () => {
      const token = await this.prisma.queueToken.findUniqueOrThrow({ where: { id: e.tokenId }, select: { sessionId: true } });
      const q = await this.query.loadQueue(token.sessionId);
      const t = q.tokens.find((x) => x.id === e.tokenId)!;
      const pos = q.state.positions.get(t.id);
      await this.messaging.send(
        this.toPatient(t, MessageTemplateKey.TOKEN_ISSUED, {
          tokenNo: t.tokenNo,
          doctorName: q.session.doctor.fullName,
          date: formatLocalDate(q.session.scheduledStart),
          time: formatLocalTime(q.session.scheduledStart),
          location: sessionLocation(q.session),
          eta: pos ? (pos.ahead === 0 ? 'you are first in line' : formatEta(pos.etaMinutes)) : '-',
        }),
      );
    });
  }

  @OnEvent(DoctorLateEvent.key, { async: true })
  async onDoctorLate(e: DoctorLateEvent): Promise<void> {
    await this.safely('doctor late', async () => {
      const q = await this.query.loadQueue(e.sessionId);
      const recipients = q.tokens.filter((t) => PENDING.includes(t.status));
      await this.messaging.sendMany(
        recipients.map((t) => this.toPatient(t, MessageTemplateKey.DOCTOR_LATE, { doctorName: q.session.doctor.fullName })),
      );
      await this.notifications.notifyRoles(
        [Role.RECEPTIONIST, Role.NURSE, Role.MANAGER],
        {
          title: `${q.session.doctor.fullName} has not checked in`,
          body: `${recipients.length} booked patient(s) were told the doctor is running late.`,
          link: `/opd/sessions/${q.session.id}`,
        },
      );
      this.logger.log(`Session ${e.sessionId}: late notice sent to ${recipients.length} patient(s)`);
    });
  }

  @OnEvent(LongDelayEvent.key, { async: true })
  async onLongDelay(e: LongDelayEvent): Promise<void> {
    await this.safely('long delay', async () => {
      const q = await this.query.loadQueue(e.sessionId);
      await this.messaging.sendMany(
        q.tokens
          .filter((t) => PENDING.includes(t.status))
          .map((t) =>
            this.toPatient(t, MessageTemplateKey.LONG_DELAY, { doctorName: q.session.doctor.fullName, helpline: q.settings.helpline }),
          ),
      );
    });
  }

  @OnEvent(DoctorArrivedEvent.key, { async: true })
  async onDoctorArrived(e: DoctorArrivedEvent): Promise<void> {
    if (!e.patientsWereWarned) return;
    await this.safely('doctor arrived', async () => {
      const q = await this.query.loadQueue(e.sessionId);
      await this.messaging.sendMany(
        q.tokens
          .filter((t) => PENDING.includes(t.status))
          .map((t) =>
            this.toPatient(t, MessageTemplateKey.DOCTOR_ARRIVED, {
              doctorName: q.session.doctor.fullName,
              tokenNo: t.tokenNo,
              eta: formatEta(q.state.positions.get(t.id)?.etaMinutes ?? 0),
            }),
          ),
      );
    });
  }

  @OnEvent(TokenCalledEvent.key, { async: true })
  async onTokenCalled(e: TokenCalledEvent): Promise<void> {
    await this.safely('token called', async () => {
      const token = await this.prisma.queueToken.findUniqueOrThrow({ where: { id: e.tokenId }, select: { sessionId: true } });
      const q = await this.query.loadQueue(token.sessionId);
      const t = q.tokens.find((x) => x.id === e.tokenId)!;
      await this.messaging.send(this.toPatient(t, MessageTemplateKey.YOUR_TURN, { tokenNo: t.tokenNo, location: sessionLocation(q.session) }));
    });
  }

  /** "Your turn is near — please come in now." Sent once per token, only while the doctor is in. */
  @OnEvent(QueueChangedEvent.key, { async: true })
  async onQueueChanged(e: QueueChangedEvent): Promise<void> {
    await this.safely('near-turn check', async () => {
      const q = await this.query.loadQueue(e.sessionId);
      if (q.session.status !== SessionStatus.ACTIVE) return;
      for (const t of this.nearTurnCandidates(q)) {
        const { count } = await this.prisma.queueToken.updateMany({
          where: { id: t.id, nearTurnNotifiedAt: null, status: { in: PENDING } },
          data: { nearTurnNotifiedAt: new Date() },
        });
        if (!count) continue;
        await this.messaging.send(
          this.toPatient(t, MessageTemplateKey.NEAR_TURN, {
            tokenNo: t.tokenNo,
            ahead: q.state.positions.get(t.id)!.ahead,
            location: sessionLocation(q.session),
          }),
        );
      }
    });
  }

  @OnEvent(SessionClosedEvent.key, { async: true })
  async onSessionClosed(e: SessionClosedEvent): Promise<void> {
    if (!e.cancelledTokenIds.length) return;
    await this.safely('session closed', async () => {
      const q = await this.query.loadQueue(e.sessionId);
      const names = q.tokens
        .filter((t) => e.cancelledTokenIds.includes(t.id))
        .map((t) => `#${t.tokenNo} ${t.patient.fullName}`)
        .join(', ');
      await this.notifications.notifyRoles([Role.RECEPTIONIST, Role.NURSE], {
        title: `${q.session.doctor.fullName} left with patients waiting`,
        body: `Please arrange another doctor for: ${names}`,
        link: `/opd/sessions/${q.session.id}`,
      });
    });
  }

  private nearTurnCandidates(q: LoadedQueue): TokenRow[] {
    return q.tokens.filter((t) => {
      const pos = q.state.positions.get(t.id);
      return PENDING.includes(t.status) && !t.nearTurnNotifiedAt && pos && pos.ahead <= q.settings.nearTurnThreshold;
    });
  }

  private toPatient(t: TokenRow, template: MessageTemplateKey, vars: Record<string, string | number>): SendMessageInput {
    return {
      template,
      to: t.patient.phone,
      recipientName: t.patient.fullName,
      vars: { patientName: t.patient.fullName, ...vars },
      optedIn: t.patient.whatsappOptIn,
      entity: { type: 'QueueToken', id: t.id },
    };
  }

  private async safely(what: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`Failed to handle "${what}" event`, err as Error);
    }
  }
}
