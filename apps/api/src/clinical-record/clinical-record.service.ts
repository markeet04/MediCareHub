import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { DoctorNoteView, EncounterView, MyPatientRow, Paginated, PatientVisitOption, RiskAssessmentView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { dateOnly } from '../common/time';
import { paginate } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateDoctorNoteDto, DoctorNoteQueryDto, EncounterDto, MyPatientsQueryDto } from './clinical-record.dto';
import { encounterData, encounterInclude, noteInclude, toEncounterView, toNoteView } from './clinical-record.mapper';
import { ageOn, assessRisk } from './risk';

/**
 * The doctor's clinical record, carried over from the Blazor HMS: "My Patients",
 * medical-history entries with vitals and risk factors, doctor notes, and the
 * risk assessment computed from the latest entry.
 */
@Injectable()
export class ClinicalRecordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Patients this doctor has a visit, history entry, test or note with. */
  async myPatients(doctorId: number, q: MyPatientsQueryDto): Promise<MyPatientRow[]> {
    const term = q.search?.trim();
    const digits = term?.replace(/\D/g, '');
    const rows = await this.prisma.patient.findMany({
      where: {
        OR: [
          { tokens: { some: { session: { doctorId } } } },
          { encounters: { some: { doctorId } } },
          { labOrders: { some: { assignedDoctorId: doctorId } } },
          { doctorNotes: { some: { doctorId } } },
        ],
        ...(term
          ? {
              AND: {
                OR: [
                  { fullName: { contains: term, mode: 'insensitive' } },
                  ...(digits && digits.length >= 3 ? [{ phone: { contains: digits } }, { cnic: { contains: term } }] : []),
                ],
              },
            }
          : {}),
      },
      include: {
        _count: { select: { encounters: true } },
        encounters: { where: { doctorId }, orderBy: { encounterAt: 'desc' }, take: 1, select: { encounterAt: true } },
        tokens: {
          where: { session: { doctorId }, status: { in: ['DONE', 'IN_CONSULT'] } },
          orderBy: { consultStartedAt: 'desc' },
          take: 1,
          select: { consultStartedAt: true },
        },
      },
      orderBy: { fullName: 'asc' },
      take: 500,
    });

    return rows
      .map((p) => {
        const dob = p.dateOfBirth ? dateOnly.fromDb(p.dateOfBirth) : null;
        const seen = [p.encounters[0]?.encounterAt, p.tokens[0]?.consultStartedAt].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
        return {
          id: p.id,
          fullName: p.fullName,
          cnic: p.cnic,
          phone: p.phone,
          gender: p.gender,
          dateOfBirth: dob,
          age: ageOn(dob),
          lastSeenAt: seen?.toISOString() ?? null,
          historyEntries: p._count.encounters,
        };
      })
      .sort((a, b) => (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? '') || a.fullName.localeCompare(b.fullName));
  }

  // ───────── medical history ─────────

  async encounters(patientId: number): Promise<EncounterView[]> {
    await this.assertPatient(patientId);
    const rows = await this.prisma.encounter.findMany({ where: { patientId }, include: encounterInclude, orderBy: { encounterAt: 'desc' } });
    return rows.map(toEncounterView);
  }

  async addEncounter(patientId: number, dto: EncounterDto, doctor: RequestUser): Promise<EncounterView> {
    await this.assertPatient(patientId);
    if (dto.tokenId) await this.assertVisit(dto.tokenId, patientId);
    const e = await this.prisma.encounter.create({
      data: { patientId, doctorId: doctor.id, encounterAt: new Date(), ...encounterData(dto) },
      include: encounterInclude,
    });
    await this.audit.log({ actorId: doctor.id, action: 'encounter.created', entityType: 'Encounter', entityId: e.id, meta: { patientId } });
    return toEncounterView(e);
  }

  /** Only the doctor who wrote an entry may correct it; every change is audited. */
  async updateEncounter(id: number, dto: EncounterDto, doctor: RequestUser): Promise<EncounterView> {
    const existing = await this.prisma.encounter.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('History entry not found');
    if (existing.doctorId !== doctor.id && doctor.role !== Role.ADMIN) throw new ForbiddenException('Only the doctor who recorded this entry can edit it');
    if (dto.tokenId) await this.assertVisit(dto.tokenId, existing.patientId);
    const e = await this.prisma.encounter.update({ where: { id }, data: encounterData(dto), include: encounterInclude });
    await this.audit.log({ actorId: doctor.id, action: 'encounter.updated', entityType: 'Encounter', entityId: id });
    return toEncounterView(e);
  }

  // ───────── notes ─────────

  /** A doctor sees their own notes; with patientId, every note on that patient (the record is shared). */
  async notes(q: DoctorNoteQueryDto, user: RequestUser): Promise<Paginated<DoctorNoteView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.DoctorNoteWhereInput = q.patientId ? { patientId: q.patientId } : user.role === Role.DOCTOR ? { doctorId: user.id } : {};
    const [rows, total] = await Promise.all([
      this.prisma.doctorNote.findMany({ where, include: noteInclude, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.doctorNote.count({ where }),
    ]);
    return { items: rows.map(toNoteView), total, page, pageSize };
  }

  async addNote(dto: CreateDoctorNoteDto, doctor: RequestUser): Promise<DoctorNoteView> {
    await this.assertPatient(dto.patientId);
    if (dto.tokenId) await this.assertVisit(dto.tokenId, dto.patientId);
    const n = await this.prisma.doctorNote.create({
      data: { patientId: dto.patientId, doctorId: doctor.id, tokenId: dto.tokenId ?? null, text: dto.text },
      include: noteInclude,
    });
    await this.audit.log({ actorId: doctor.id, action: 'doctor_note.created', entityType: 'DoctorNote', entityId: n.id, meta: { patientId: dto.patientId } });
    return toNoteView(n);
  }

  /** The patient's visits with this doctor, to link a note or history entry to. */
  async visits(patientId: number, doctorId: number): Promise<PatientVisitOption[]> {
    const tokens = await this.prisma.queueToken.findMany({
      where: { patientId, session: { doctorId } },
      include: { session: { select: { date: true } } },
      orderBy: { session: { scheduledStart: 'desc' } },
      take: 30,
    });
    return tokens.map((t) => ({ tokenId: t.id, tokenNo: t.tokenNo, date: dateOnly.fromDb(t.session.date), status: t.status }));
  }

  // ───────── risk assessment ─────────

  /** Scores from the latest history entry; null when the patient has none (nothing to calculate from). */
  async riskAssessment(patientId: number): Promise<RiskAssessmentView | null> {
    const patient = await this.assertPatient(patientId);
    const latest = await this.prisma.encounter.findFirst({ where: { patientId }, include: encounterInclude, orderBy: { encounterAt: 'desc' } });
    if (!latest) return null;
    const view = toEncounterView(latest);
    const age = ageOn(patient.dateOfBirth ? dateOnly.fromDb(patient.dateOfBirth) : null);
    return {
      patient: { id: patient.id, fullName: patient.fullName, age, gender: patient.gender },
      basedOn: view,
      ...assessRisk(view, { age, gender: patient.gender }),
    };
  }

  // ───────── helpers ─────────

  private async assertPatient(id: number) {
    const p = await this.prisma.patient.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Patient not found');
    return p;
  }

  private async assertVisit(tokenId: number, patientId: number) {
    const t = await this.prisma.queueToken.findUnique({ where: { id: tokenId }, select: { patientId: true } });
    if (!t || t.patientId !== patientId) throw new BadRequestException('That visit does not belong to this patient');
  }
}
