import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingChannel, Prisma, Role, SessionStatus, TokenStatus } from '@prisma/client';
import {
  ELIGIBILITY_LABELS,
  HEALTH_CARD_LABELS,
  MessageTemplateKey,
  Rooms,
  SERVICE_CATEGORY_LABELS,
  SocketEvent,
  WEEKDAY_LABELS,
  normalizePhone,
} from '@hp/shared';
import { BillingService } from '../billing/billing.service';
import { formatLocalDate, formatLocalTime, localDate, minutesToHhmm, dateOnly } from '../common/time';
import { ComplaintsService } from '../complaints/complaints.service';
import { AppConfigService } from '../config/app-config.service';
import { locationText, visitingHoursText } from '../departments/departments.mapper';
import { DirectoryService } from '../directory/directory.service';
import { ConversationState } from '../feedback/conversation';
import { FeedbackService } from '../feedback/feedback.service';
import { MessagingService } from '../messaging/messaging.service';
import { formatEta } from '../opd/eta';
import { OpdQueryService } from '../opd/opd.query';
import { SessionsService } from '../opd/sessions.service';
import { TokensService } from '../opd/tokens.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';

import { WHATSAPP_INBOUND_EVENT as WHATSAPP_INBOUND } from '../messaging/whatsapp-webhook.controller';
export interface InboundEvent {
  phone: string;
  text: string;
  providerMessageId?: string;
}

type Ctx = Record<string, unknown>;
const GREETINGS = new Set(['hi', 'hello', 'hey', 'menu', '0', 'start', 'salam', 'aoa', 'assalam o alaikum', 'assalamualaikum', 'help']);
const pickNumber = (text: string, max: number): number | null => {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

/**
 * WhatsApp self-service assistant (pain points 3 & 4). Answers timings,
 * locations, fees, services, Sehat card and visiting questions from the same
 * admin-managed data reception uses, books appointments, reports token status,
 * takes complaints and collects post-visit ratings. Replies are free-form
 * messages, allowed because the patient wrote first (24-hour window).
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly realtime: RealtimeService,
    private readonly settings: SettingsService,
    private readonly config: AppConfigService,
    private readonly directory: DirectoryService,
    private readonly sessions: SessionsService,
    private readonly tokens: TokensService,
    private readonly opd: OpdQueryService,
    private readonly complaints: ComplaintsService,
    private readonly feedback: FeedbackService,
    private readonly billing: BillingService,
  ) {}

  @OnEvent(WHATSAPP_INBOUND, { async: true })
  async onInbound(e: InboundEvent): Promise<void> {
    try {
      await this.handle(e.phone, e.text, e.providerMessageId);
    } catch (err) {
      this.logger.error(`Failed to handle inbound message from ${e.phone}`, err as Error);
    }
  }

  /** Simulator entry point for the demo phone ("reply as the patient"). */
  async simulate(phone: string, text: string): Promise<void> {
    if (this.config.get('MESSAGING_PROVIDER') !== 'SIMULATOR') {
      throw new BadRequestException('Simulated replies are only available in simulator mode');
    }
    const normalized = normalizePhone(phone);
    if (!normalized) throw new BadRequestException('Invalid phone number');
    await this.handle(normalized, text);
  }

  async handle(phone: string, rawText: string, providerMessageId?: string): Promise<void> {
    if (providerMessageId && (await this.prisma.inboundMessage.count({ where: { providerMessageId } }))) return; // duplicate webhook
    const text = rawText.trim().slice(0, 1000);
    await this.prisma.inboundMessage.create({ data: { phone, body: text, providerMessageId } });
    const convo = await this.prisma.conversation.upsert({
      where: { phone },
      create: { phone, lastInboundAt: new Date() },
      update: { lastInboundAt: new Date() },
    });
    this.realtime.emit(Rooms.staff(), SocketEvent.MESSAGE_UPDATED, { messageId: 0, phone });

    const lower = text.toLowerCase();
    if (lower === 'stop') return this.optOut(phone);
    if (GREETINGS.has(lower)) return this.menu(phone);
    await this.route(phone, convo.state as ConversationState, (convo.context ?? {}) as Ctx, text);
  }

  private async route(phone: string, state: ConversationState, ctx: Ctx, text: string): Promise<void> {
    switch (state) {
      case ConversationState.AWAITING_RATING:
        return this.rating(phone, ctx, text);
      case ConversationState.AWAITING_RATING_COMMENT:
        return this.ratingComment(phone, ctx, text);
      case ConversationState.TIMINGS_DEPARTMENT:
        return this.timingsFor(phone, ctx, text);
      case ConversationState.BOOK_DEPARTMENT:
        return this.bookDoctorList(phone, ctx, text);
      case ConversationState.BOOK_DOCTOR:
        return this.bookSessionList(phone, ctx, text);
      case ConversationState.BOOK_SESSION:
        return this.bookPickSession(phone, ctx, text);
      case ConversationState.BOOK_NAME:
        return this.bookName(phone, ctx, text);
      case ConversationState.BOOK_CONFIRM:
        return this.bookConfirm(phone, ctx, text);
      case ConversationState.COMPLAINT_TEXT:
        return this.complaint(phone, text);
      default:
        return this.menuChoice(phone, text);
    }
  }

  // ───────── menu ─────────

  private async menu(phone: string): Promise<void> {
    const { hospitalName } = await this.settings.get();
    await this.setState(phone, ConversationState.MENU);
    await this.reply(
      phone,
      [
        `Assalam-o-Alaikum! Welcome to ${hospitalName}. Reply with a number:`,
        '',
        '1 — Doctor timings',
        '2 — Location & directions',
        '3 — Fees & services',
        '4 — Sehat card',
        '5 — Book an appointment',
        '6 — My token status',
        '7 — Visiting hours',
        '8 — Packages & prices',
        '9 — Make a complaint',
        '',
        'Reply 0 at any time to see this menu again. Reply STOP to stop messages.',
      ].join('\n'),
    );
  }

  private async menuChoice(phone: string, text: string): Promise<void> {
    switch (pickNumber(text, 9)) {
      case 1:
        return this.departmentPicker(phone, ConversationState.TIMINGS_DEPARTMENT, 'Which department? Reply with a number:');
      case 2:
        return this.locations(phone);
      case 3:
        return this.services(phone);
      case 4:
        return this.sehatCard(phone);
      case 5:
        return this.departmentPicker(phone, ConversationState.BOOK_DEPARTMENT, 'Book an appointment — which department? Reply with a number:');
      case 6:
        return this.tokenStatus(phone);
      case 7:
        return this.visiting(phone);
      case 8:
        return this.packages(phone);
      case 9:
        await this.setState(phone, ConversationState.COMPLAINT_TEXT);
        return this.reply(phone, 'Please describe what happened in one message. It goes straight to the department head, and you will get a ticket number.');
      default:
        return this.menu(phone);
    }
  }

  // ───────── information (one source: admin-managed data) ─────────

  /** Departments with at least one clinic on the schedule — nothing to show or book elsewhere. */
  private async departmentPicker(phone: string, state: ConversationState, prompt: string): Promise<void> {
    const depts = await this.prisma.department.findMany({
      where: { isActive: true, schedules: { some: { isActive: true, doctor: { isActive: true } } } },
      orderBy: { name: 'asc' },
    });
    await this.setState(phone, state, { departmentIds: depts.map((d) => d.id) });
    await this.reply(phone, [prompt, '', ...depts.map((d, i) => `${i + 1} — ${d.name}`)].join('\n'));
  }

  private async timingsFor(phone: string, ctx: Ctx, text: string): Promise<void> {
    const ids = (ctx.departmentIds as number[]) ?? [];
    const n = pickNumber(text, ids.length);
    if (!n) return this.reply(phone, `Please reply with a number from 1 to ${ids.length}, or 0 for the menu.`);
    const dept = await this.prisma.department.findUniqueOrThrow({ where: { id: ids[n - 1] } });
    const schedules = await this.prisma.doctorSchedule.findMany({
      where: { departmentId: dept.id, isActive: true, doctor: { isActive: true } },
      include: { doctor: { select: { fullName: true, doctorProfile: { select: { specialty: true } } } } },
      orderBy: [{ doctorId: 'asc' }, { weekday: 'asc' }],
    });
    const byDoctor = new Map<string, string[]>();
    for (const s of schedules) {
      const key = `${s.doctor.fullName} (${s.doctor.doctorProfile?.specialty ?? 'General'})`;
      byDoctor.set(key, [...(byDoctor.get(key) ?? []), `${WEEKDAY_LABELS[s.weekday]!.slice(0, 3)} ${minutesToHhmm(s.startMinute)}–${minutesToHhmm(s.endMinute)}`]);
    }
    const lines = [...byDoctor.entries()].map(([doc, slots]) => `• ${doc}\n   ${slots.join(', ')}`);
    await this.setState(phone, ConversationState.MENU);
    await this.reply(phone, [`${dept.name} — ${locationText(dept)}`, '', ...(lines.length ? lines : ['No clinics scheduled at the moment.']), '', 'Reply 5 to book, or 0 for the menu.'].join('\n'));
  }

  private async locations(phone: string): Promise<void> {
    const depts = await this.prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
    const services = await this.directory.services();
    const lines = [
      ...depts.map((d) => `• ${d.name}: ${locationText(d) || 'ask at reception'}`),
      ...services.filter((s) => s.location && s.category !== 'CLINIC').map((s) => `• ${s.name}: ${s.location}`),
    ];
    await this.reply(phone, ['Where to find us:', '', ...lines, '', 'Reply 0 for the menu.'].join('\n'));
  }

  private async services(phone: string): Promise<void> {
    const services = (await this.directory.services()).slice(0, 20);
    const lines = services.map(
      (s) => `• ${s.name} (${SERVICE_CATEGORY_LABELS[s.category]})${s.fee != null ? ` — Rs ${s.fee.toLocaleString('en-PK')}` : ''}${s.timings ? `\n   ${s.timings}` : ''}`,
    );
    const doctors = await this.prisma.doctorProfile.findMany({ where: { user: { isActive: true } }, include: { user: { select: { fullName: true } } } });
    const fees = doctors.filter((d) => d.consultationFee).map((d) => `• ${d.user.fullName}: Rs ${d.consultationFee!.toNumber().toLocaleString('en-PK')}`);
    await this.reply(phone, ['Services:', ...lines, '', 'Consultation fees:', ...fees, '', 'Reply 0 for the menu.'].join('\n'));
  }

  private async sehatCard(phone: string): Promise<void> {
    const topic = await this.directory.topic('sehat-card');
    const patients = await this.prisma.patient.findMany({ where: { phone, healthCard: { not: 'NONE' } }, take: 3 });
    const own = patients.map((p) => `Your record: ${p.fullName} — ${HEALTH_CARD_LABELS[p.healthCard]}, ${ELIGIBILITY_LABELS[p.eligibility]}.`);
    await this.reply(phone, [topic ? `${topic.title}\n\n${topic.body}` : 'Please ask at the Sehat card desk near reception.', ...(own.length ? ['', ...own] : []), '', 'Reply 0 for the menu.'].join('\n'));
  }

  private async visiting(phone: string): Promise<void> {
    const depts = await this.prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
    const rules = await this.directory.topic('visiting-rules');
    const lines = depts.map((d) => `• ${d.name}: ${visitingHoursText(d) ?? 'no fixed hours'} (max ${d.maxVisitorsPerPatient} visitors at a time)`);
    await this.reply(phone, ['Visiting hours:', ...lines, ...(rules ? ['', rules.body] : []), '', 'Reply 0 for the menu.'].join('\n'));
  }

  private async packages(phone: string): Promise<void> {
    const pkgs = await this.billing.packages({});
    const base = this.config.get('PUBLIC_WEB_URL');
    const lines = pkgs.map((p) => `• ${p.name}${p.department ? ` (${p.department.name})` : ''} — Rs ${p.price.toLocaleString('en-PK')}\n   What is included: ${base}/pk/${p.id}`);
    await this.reply(phone, ['Packages & prices (before admission):', '', ...(lines.length ? lines : ['Please ask at reception.']), '', 'Reply 0 for the menu.'].join('\n'));
  }

  private async tokenStatus(phone: string): Promise<void> {
    const tokens = await this.prisma.queueToken.findMany({
      where: {
        patient: { phone },
        status: { in: [TokenStatus.BOOKED, TokenStatus.WAITING, TokenStatus.CALLED, TokenStatus.IN_CONSULT] },
        session: { date: { gte: dateOnly.toDb(localDate()) } },
      },
      include: { patient: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!tokens.length) return this.reply(phone, 'You have no upcoming tokens. Reply 5 to book an appointment, or 0 for the menu.');
    const lines: string[] = [];
    for (const t of tokens) {
      const q = await this.opd.loadQueue(t.sessionId);
      const pos = q.state.positions.get(t.id);
      const when = `${formatLocalDate(q.session.scheduledStart)} ${formatLocalTime(q.session.scheduledStart)}`;
      const doctorState = q.session.status === SessionStatus.ACTIVE ? 'doctor is in' : 'doctor not arrived yet';
      lines.push(
        `• ${t.patient.fullName}: token #${t.tokenNo} with ${q.session.doctor.fullName}, ${when} (${doctorState}).` +
          (pos ? ` ${pos.ahead} ahead, ${formatEta(pos.etaMinutes)}.` : ''),
      );
    }
    await this.reply(phone, ['Your tokens:', ...lines, '', 'Reply 0 for the menu.'].join('\n'));
  }

  // ───────── booking ─────────

  private async bookDoctorList(phone: string, ctx: Ctx, text: string): Promise<void> {
    const ids = (ctx.departmentIds as number[]) ?? [];
    const n = pickNumber(text, ids.length);
    if (!n) return this.reply(phone, `Please reply with a number from 1 to ${ids.length}, or 0 for the menu.`);
    const departmentId = ids[n - 1]!;
    const doctors = await this.prisma.user.findMany({
      where: { role: Role.DOCTOR, isActive: true, schedules: { some: { departmentId, isActive: true } } },
      include: { doctorProfile: true },
      orderBy: { fullName: 'asc' },
    });
    if (!doctors.length) {
      await this.setState(phone, ConversationState.MENU);
      return this.reply(phone, 'No doctors are scheduled in this department at the moment. Reply 0 for the menu.');
    }
    await this.setState(phone, ConversationState.BOOK_DOCTOR, { departmentId, doctorIds: doctors.map((d) => d.id) });
    const lines = doctors.map((d, i) => `${i + 1} — ${d.fullName} (${d.doctorProfile?.specialty ?? 'General'})${d.doctorProfile?.consultationFee ? `, fee Rs ${d.doctorProfile.consultationFee.toNumber().toLocaleString('en-PK')}` : ''}`);
    await this.reply(phone, ['Which doctor? Reply with a number:', '', ...lines].join('\n'));
  }

  private async bookSessionList(phone: string, ctx: Ctx, text: string): Promise<void> {
    const ids = (ctx.doctorIds as number[]) ?? [];
    const n = pickNumber(text, ids.length);
    if (!n) return this.reply(phone, `Please reply with a number from 1 to ${ids.length}, or 0 for the menu.`);
    const doctorId = ids[n - 1]!;
    // Only dates when this doctor is actually scheduled.
    const now = Date.now();
    const sessions = (await this.sessions.upcoming(doctorId, 7))
      .filter((s) => s.department.id === ctx.departmentId && new Date(s.scheduledEnd).getTime() > now)
      .slice(0, 6);
    if (!sessions.length) {
      await this.setState(phone, ConversationState.MENU);
      return this.reply(phone, 'This doctor has no clinics in the next week. Reply 0 for the menu.');
    }
    await this.setState(phone, ConversationState.BOOK_SESSION, { doctorId, sessionIds: sessions.map((s) => s.id) });
    const lines = sessions.map((s, i) => `${i + 1} — ${formatLocalDate(new Date(s.scheduledStart))}, ${formatLocalTime(new Date(s.scheduledStart))} (${s.counts.total} booked)`);
    await this.reply(phone, [`${sessions[0]!.doctor.fullName} — available clinics:`, '', ...lines, '', 'Reply with a number.'].join('\n'));
  }

  private async bookPickSession(phone: string, ctx: Ctx, text: string): Promise<void> {
    const ids = (ctx.sessionIds as number[]) ?? [];
    const n = pickNumber(text, ids.length);
    if (!n) return this.reply(phone, `Please reply with a number from 1 to ${ids.length}, or 0 for the menu.`);
    const sessionId = ids[n - 1]!;
    const patient = await this.prisma.patient.findFirst({ where: { phone }, orderBy: { updatedAt: 'desc' } });
    if (!patient) {
      await this.setState(phone, ConversationState.BOOK_NAME, { sessionId });
      return this.reply(phone, 'Please reply with the full name of the patient.');
    }
    await this.askConfirm(phone, sessionId, patient.id, patient.fullName);
  }

  private async bookName(phone: string, ctx: Ctx, text: string): Promise<void> {
    const name = text.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 100 || /^\d+$/.test(name)) return this.reply(phone, 'Please reply with the patient’s full name.');
    const patient = await this.prisma.patient.create({ data: { fullName: name, phone, whatsappOptIn: true, optInAt: new Date() } });
    await this.askConfirm(phone, ctx.sessionId as number, patient.id, patient.fullName);
  }

  private async askConfirm(phone: string, sessionId: number, patientId: number, patientName: string): Promise<void> {
    const [view] = await this.opd.listSessions({ id: sessionId } satisfies Prisma.ClinicSessionWhereInput);
    await this.setState(phone, ConversationState.BOOK_CONFIRM, { sessionId, patientId });
    await this.reply(
      phone,
      [
        'Please confirm:',
        `Patient: ${patientName}`,
        `Doctor: ${view!.doctor.fullName}`,
        `When: ${formatLocalDate(new Date(view!.scheduledStart))}, clinic starts ${formatLocalTime(new Date(view!.scheduledStart))}`,
        `Where: ${view!.locationText}`,
        '',
        '1 — Confirm',
        '2 — Cancel',
      ].join('\n'),
    );
  }

  private async bookConfirm(phone: string, ctx: Ctx, text: string): Promise<void> {
    const choice = pickNumber(text, 2);
    if (choice === 2) {
      await this.setState(phone, ConversationState.MENU);
      return this.reply(phone, 'Booking cancelled. Reply 0 for the menu.');
    }
    if (choice !== 1) return this.reply(phone, 'Reply 1 to confirm or 2 to cancel.');
    await this.setState(phone, ConversationState.MENU);
    try {
      // The token confirmation (number, location, wait estimate) follows automatically.
      await this.tokens.issue({ sessionId: ctx.sessionId as number, patientId: ctx.patientId as number, channel: BookingChannel.WHATSAPP }, null);
      await this.prisma.patient.update({ where: { id: ctx.patientId as number }, data: { whatsappOptIn: true } });
    } catch (err) {
      return this.reply(phone, `Sorry, we could not book this: ${(err as Error).message}. Reply 0 for the menu.`);
    }
  }

  // ───────── complaints & ratings ─────────

  private async complaint(phone: string, text: string): Promise<void> {
    if (text.length < 10) return this.reply(phone, 'Please describe what happened in a little more detail (at least a short sentence).');
    await this.setState(phone, ConversationState.MENU);
    // The ticket number arrives as its own message (complaint_received).
    await this.complaints.submitPublic({ description: text, phone });
  }

  private async rating(phone: string, ctx: Ctx, text: string): Promise<void> {
    const n = pickNumber(text, 5);
    if (!n) return this.reply(phone, 'Please reply with a number from 1 (very poor) to 5 (excellent).');
    const feedbackId = ctx.feedbackId as number;
    const outcome = await this.feedback.recordRating(feedbackId, n);
    if (outcome === 'flagged') {
      await this.setState(phone, ConversationState.AWAITING_RATING_COMMENT, { feedbackId });
      return this.reply(phone, 'We are very sorry to hear that. Could you tell us in one message what went wrong? Our management will read it personally.');
    }
    await this.setState(phone, ConversationState.MENU);
    if (outcome === 'thanks') await this.reply(phone, 'Thank you for your feedback — it helps us improve.');
  }

  private async ratingComment(phone: string, ctx: Ctx, text: string): Promise<void> {
    await this.prisma.feedback.update({ where: { id: ctx.feedbackId as number }, data: { comment: text.slice(0, 1000) } });
    this.realtime.emit(Rooms.staff(), SocketEvent.FEEDBACK_UPDATED, { feedbackId: ctx.feedbackId as number });
    await this.setState(phone, ConversationState.MENU);
    await this.reply(phone, 'Thank you. Our patient relations team will contact you soon.');
  }

  private async optOut(phone: string): Promise<void> {
    await this.prisma.patient.updateMany({ where: { phone }, data: { whatsappOptIn: false, optInAt: null } });
    await this.prisma.admission.updateMany({ where: { attendantPhone: phone }, data: { attendantOptIn: false } });
    await this.setState(phone, ConversationState.MENU);
    await this.reply(phone, 'You will no longer receive updates from us on WhatsApp. Send "menu" any time to use the self-service menu.');
  }

  // ───────── helpers ─────────

  private async setState(phone: string, state: ConversationState, context: Ctx = {}): Promise<void> {
    await this.prisma.conversation.update({ where: { phone }, data: { state, context: context as Prisma.InputJsonValue } });
  }

  private async reply(phone: string, text: string): Promise<void> {
    await this.messaging.send({ template: MessageTemplateKey.SESSION_REPLY, to: phone, vars: { text }, optedIn: true, entity: { type: 'Conversation', id: 0 } });
  }
}
