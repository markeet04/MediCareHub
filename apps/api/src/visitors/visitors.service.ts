import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdmissionStatus, GateDirection, GateResult, Prisma, Role, VisitorPassStatus } from '@prisma/client';
import { randomInt } from 'node:crypto';
import {
  MessageTemplateKey,
  Rooms,
  SocketEvent,
  type GateEventView,
  type Paginated,
  type PublicVisitorPassView,
  type VisitorPassView,
} from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { formatLocalDate, formatLocalTime, localDate, localDateTimeToUtc } from '../common/time';
import { paginate } from '../common/validation';
import { AppConfigService } from '../config/app-config.service';
import { visitingHoursText } from '../departments/departments.mapper';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SettingsService } from '../settings/settings.service';
import { RULE_TEXT, decideGate, type GateRule } from './gate-rules';
import type { CreateVisitorPassDto, GateEventQueryDto, GateScanDto } from './visitors.dto';

const user = { select: { id: true, fullName: true } } as const;
const admissionRef = { select: { id: true, ward: true, patient: { select: { fullName: true } }, department: { select: { name: true } } } } as const;
const passInclude = { issuedBy: user, admission: admissionRef } satisfies Prisma.VisitorPassInclude;
const eventInclude = {
  pass: { select: { id: true, code: true, visitorName: true, relation: true } },
  admission: admissionRef,
  guard: user,
  approver: user,
} satisfies Prisma.GateEventInclude;

type PassRow = Prisma.VisitorPassGetPayload<{ include: typeof passInclude }>;
type EventRow = Prisma.GateEventGetPayload<{ include: typeof eventInclude }>;

/** Unambiguous characters (no 0/O, 1/I) so guards can type the code if the camera fails. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const admissionView = (a: EventRow['admission'] | PassRow['admission']) =>
  a ? { id: a.id, patientName: a.patient.fullName, ward: a.ward, department: a.department.name } : null;

function toEventView(e: EventRow): GateEventView {
  return {
    id: e.id,
    direction: e.direction,
    result: e.result,
    rule: e.rule,
    ruleText: RULE_TEXT[e.rule as GateRule] ?? e.rule,
    reason: e.reason,
    pass: e.pass,
    admission: admissionView(e.admission),
    guard: e.guard,
    approver: e.approver,
    createdAt: e.createdAt.toISOString(),
    decidedAt: e.decidedAt?.toISOString() ?? null,
  };
}

/**
 * Visitor passes and the gate (pain point 5). Every entry records who, when and
 * under which rule; any exception needs a named staff member's approval.
 */
@Injectable()
export class VisitorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    private readonly settings: SettingsService,
  ) {}

  // ───────── passes ─────────

  async passes(admissionId: number): Promise<VisitorPassView[]> {
    const rows = await this.prisma.visitorPass.findMany({ where: { admissionId }, include: passInclude, orderBy: { createdAt: 'desc' } });
    const inside = await this.insidePasses(rows.map((r) => r.id));
    return rows.map((r) => this.toPassView(r, inside.has(r.id)));
  }

  async issue(admissionId: number, dto: CreateVisitorPassDto, actor: RequestUser): Promise<VisitorPassView> {
    const a = await this.prisma.admission.findUnique({ where: { id: admissionId }, include: { patient: { select: { fullName: true } } } });
    if (!a) throw new NotFoundException('Admission not found');
    if (a.status !== AdmissionStatus.ADMITTED) throw new BadRequestException('The patient has been discharged');

    const validUntil = new Date(Date.now() + (dto.validDays ?? 7) * 86_400_000);
    let pass: PassRow | null = null;
    for (let attempt = 0; attempt < 5 && !pass; attempt++) {
      try {
        pass = await this.prisma.visitorPass.create({
          data: {
            code: newCode(),
            admissionId,
            visitorName: dto.visitorName,
            visitorPhone: dto.visitorPhone,
            visitorCnic: dto.visitorCnic,
            relation: dto.relation,
            validUntil,
            issuedById: actor.id,
          },
          include: passInclude,
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      }
    }
    if (!pass) throw new ConflictException('Could not generate a unique pass code, please retry');

    await this.messaging.send({
      template: MessageTemplateKey.VISITOR_PASS,
      to: dto.visitorPhone,
      recipientName: dto.visitorName,
      vars: {
        visitorName: dto.visitorName,
        patientName: a.patient.fullName,
        validUntil: `${formatLocalDate(validUntil)} ${formatLocalTime(validUntil)}`,
        link: `${this.config.get('PUBLIC_WEB_URL')}/p/${pass.code}`,
      },
      // The visitor's number is registered at the family's request to receive this pass.
      optedIn: true,
      entity: { type: 'VisitorPass', id: pass.id },
    });
    await this.audit.log({ actorId: actor.id, action: 'visitor_pass.issued', entityType: 'VisitorPass', entityId: pass.id, meta: { admissionId, visitor: dto.visitorName } });
    this.changed(0);
    return this.toPassView(pass, false);
  }

  async revoke(passId: number, actor: RequestUser): Promise<VisitorPassView> {
    const { count } = await this.prisma.visitorPass.updateMany({
      where: { id: passId, status: VisitorPassStatus.ACTIVE },
      data: { status: VisitorPassStatus.REVOKED, revokedAt: new Date() },
    });
    if (!count) throw new ConflictException('This pass is not active');
    await this.audit.log({ actorId: actor.id, action: 'visitor_pass.revoked', entityType: 'VisitorPass', entityId: passId });
    const p = await this.prisma.visitorPass.findUniqueOrThrow({ where: { id: passId }, include: passInclude });
    return this.toPassView(p, false);
  }

  async publicPass(code: string): Promise<PublicVisitorPassView> {
    const p = await this.prisma.visitorPass.findUnique({
      where: { code: code.toUpperCase() },
      include: { admission: { include: { patient: { select: { fullName: true } }, department: true } } },
    });
    if (!p) throw new NotFoundException('Pass not found');
    const { hospitalName } = await this.settings.get();
    return {
      code: p.code,
      hospitalName,
      visitorName: p.visitorName,
      patientName: p.admission.patient.fullName,
      ward: p.admission.ward,
      department: p.admission.department.name,
      validUntil: p.validUntil.toISOString(),
      status: p.validUntil < new Date() || p.admission.status !== AdmissionStatus.ADMITTED ? VisitorPassStatus.REVOKED : p.status,
      visitingHours: visitingHoursText(p.admission.department),
    };
  }

  // ───────── gate ─────────

  async scan(dto: GateScanDto, guard: RequestUser): Promise<GateEventView> {
    const pass = await this.prisma.visitorPass.findUnique({
      where: { code: dto.code.toUpperCase() },
      include: { admission: { include: { department: true } } },
    });
    const now = new Date();
    const today = localDate(now);
    const nowMinute = Math.floor((now.getTime() - localDateTimeToUtc(today, 0).getTime()) / 60_000);

    const insidePasses = pass ? await this.insidePasses([pass.id]) : new Set<number>();
    const insideCount = pass ? await this.insideCount(pass.admissionId) : 0;
    const decision = decideGate({
      direction: dto.direction,
      now,
      nowMinute,
      pass: pass ? { status: pass.status, validUntil: pass.validUntil, insideNow: insidePasses.has(pass.id) } : null,
      admissionStatus: pass?.admission.status ?? null,
      visiting: {
        startMinute: pass?.admission.department.visitingStartMinute ?? null,
        endMinute: pass?.admission.department.visitingEndMinute ?? null,
        maxVisitors: pass?.admission.department.maxVisitorsPerPatient ?? 2,
      },
      insideCount,
    });

    const event = await this.prisma.gateEvent.create({
      data: { passId: pass?.id, admissionId: pass?.admissionId, direction: dto.direction, result: decision.result, rule: decision.rule, guardId: guard.id },
      include: eventInclude,
    });
    this.changed(event.id);
    return toEventView(event);
  }

  /** The guard asks for an exception on a denied entry — it must be approved by a named staff member. */
  async requestException(eventId: number, reason: string, guard: RequestUser): Promise<GateEventView> {
    const e = await this.prisma.gateEvent.findUnique({ where: { id: eventId }, include: eventInclude });
    if (!e) throw new NotFoundException('Gate event not found');
    if (e.result !== GateResult.DENIED) throw new ConflictException('Only a denied entry can be escalated');
    if (!e.passId || e.rule === 'pass-revoked' || e.rule === 'unknown-pass') {
      throw new ConflictException('A valid pass is needed for an exception; issue a pass at the ward first');
    }
    const updated = await this.prisma.gateEvent.update({
      where: { id: eventId },
      data: { result: GateResult.PENDING_APPROVAL, reason },
      include: eventInclude,
    });
    const who = `${updated.pass?.visitorName ?? 'Visitor'} for ${updated.admission?.patient.fullName ?? 'patient'}`;
    await this.notifications.notifyRoles([Role.NURSE, Role.MANAGER], {
      title: 'Gate exception needs approval',
      body: `${who} — ${RULE_TEXT[e.rule as GateRule] ?? e.rule}. Reason: ${reason}`,
      link: '/gate/approvals',
    });
    await this.audit.log({ actorId: guard.id, action: 'gate.exception_requested', entityType: 'GateEvent', entityId: eventId, meta: { reason } });
    this.changed(eventId);
    return toEventView(updated);
  }

  async decide(eventId: number, approve: boolean, note: string | undefined, approver: RequestUser): Promise<GateEventView> {
    const { count } = await this.prisma.gateEvent.updateMany({
      where: { id: eventId, result: GateResult.PENDING_APPROVAL },
      data: {
        result: approve ? GateResult.EXCEPTION_APPROVED : GateResult.EXCEPTION_REJECTED,
        approverId: approver.id,
        decidedAt: new Date(),
      },
    });
    if (!count) throw new ConflictException('This request has already been decided');
    if (note) {
      const e = await this.prisma.gateEvent.findUniqueOrThrow({ where: { id: eventId } });
      await this.prisma.gateEvent.update({ where: { id: eventId }, data: { reason: `${e.reason ?? ''} — ${approver.fullName}: ${note}`.trim() } });
    }
    await this.audit.log({ actorId: approver.id, action: approve ? 'gate.exception_approved' : 'gate.exception_rejected', entityType: 'GateEvent', entityId: eventId, meta: { note } });
    this.changed(eventId);
    return toEventView(await this.prisma.gateEvent.findUniqueOrThrow({ where: { id: eventId }, include: eventInclude }));
  }

  async events(q: GateEventQueryDto): Promise<Paginated<GateEventView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.GateEventWhereInput = q.pending
      ? { result: GateResult.PENDING_APPROVAL }
      : q.exceptions
        ? { result: { in: [GateResult.PENDING_APPROVAL, GateResult.EXCEPTION_APPROVED, GateResult.EXCEPTION_REJECTED] } }
        : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.gateEvent.findMany({ where, include: eventInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.gateEvent.count({ where }),
    ]);
    return { items: rows.map(toEventView), total, page, pageSize };
  }

  // ───────── internals ─────────

  private toPassView(p: PassRow, insideNow: boolean): VisitorPassView {
    return {
      id: p.id,
      code: p.code,
      admission: admissionView(p.admission)!,
      visitorName: p.visitorName,
      visitorPhone: p.visitorPhone,
      relation: p.relation,
      validUntil: p.validUntil.toISOString(),
      status: p.status,
      issuedBy: p.issuedBy,
      insideNow,
      link: `/p/${p.code}`,
      createdAt: p.createdAt.toISOString(),
    };
  }

  /** Passes whose latest counted gate event is an entry. */
  private async insidePasses(passIds: number[]): Promise<Set<number>> {
    if (!passIds.length) return new Set();
    const rows = await this.prisma.$queryRaw<Array<{ pass_id: number; direction: GateDirection }>>`
      SELECT DISTINCT ON (pass_id) pass_id, direction
      FROM gate_events
      WHERE pass_id = ANY(${passIds}::int[]) AND result IN ('ALLOWED', 'EXCEPTION_APPROVED')
      ORDER BY pass_id, created_at DESC`;
    return new Set(rows.filter((r) => r.direction === GateDirection.IN).map((r) => r.pass_id));
  }

  private async insideCount(admissionId: number): Promise<number> {
    const passIds = (await this.prisma.visitorPass.findMany({ where: { admissionId }, select: { id: true } })).map((p) => p.id);
    return (await this.insidePasses(passIds)).size;
  }

  private changed(eventId: number): void {
    this.realtime.emit(Rooms.staff(), SocketEvent.GATE_UPDATED, { eventId });
  }
}

