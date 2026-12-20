import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EligibilityStatus, HealthCardType, Prisma, type Patient } from '@prisma/client';
import { normalizeCnic, normalizePhone, type EligibilityResult, type Paginated, type PatientView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import { ELIGIBILITY_PROVIDER, type EligibilityProviderPort } from '../claims/eligibility.provider';
import type { RequestUser } from '../common/auth/request-user';
import { dateOnly } from '../common/time';
import { paginate } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';
import type { CreatePatientDto, PatientQueryDto, UpdatePatientDto } from './patients.dto';

export const toPatientView = (p: Patient): PatientView => ({
  id: p.id,
  fullName: p.fullName,
  phone: p.phone,
  cnic: p.cnic,
  gender: p.gender,
  dateOfBirth: p.dateOfBirth ? dateOnly.fromDb(p.dateOfBirth) : null,
  address: p.address,
  bloodGroup: p.bloodGroup,
  whatsappOptIn: p.whatsappOptIn,
  source: p.source,
  externalRef: p.externalRef,
  healthCard: p.healthCard,
  healthCardNumber: p.healthCardNumber,
  eligibility: p.eligibility,
  eligibilityNote: p.eligibilityNote,
  eligibilityCheckedAt: p.eligibilityCheckedAt?.toISOString() ?? null,
  createdAt: p.createdAt.toISOString(),
});

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ELIGIBILITY_PROVIDER) private readonly eligibility: EligibilityProviderPort,
  ) {}

  async search(q: PatientQueryDto): Promise<Paginated<PatientView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where = this.searchWhere(q.search);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.patient.findMany({ where, orderBy: { updatedAt: 'desc' }, skip, take }),
      this.prisma.patient.count({ where }),
    ]);
    return { items: rows.map(toPatientView), total, page, pageSize };
  }

  async get(id: number): Promise<PatientView> {
    const p = await this.prisma.patient.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Patient not found');
    return toPatientView(p);
  }

  async create(dto: CreatePatientDto, actor: RequestUser): Promise<PatientView> {
    await this.assertCnicFree(dto.cnic);
    const p = await this.prisma.patient.create({
      data: {
        fullName: dto.fullName,
        phone: dto.phone,
        cnic: dto.cnic,
        gender: dto.gender,
        dateOfBirth: dto.dateOfBirth ? dateOnly.toDb(dto.dateOfBirth) : undefined,
        address: dto.address,
        bloodGroup: dto.bloodGroup,
        whatsappOptIn: dto.whatsappOptIn,
        optInAt: dto.whatsappOptIn ? new Date() : null,
        healthCard: dto.healthCard ?? HealthCardType.NONE,
        healthCardNumber: dto.healthCardNumber,
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'patient.created', entityType: 'Patient', entityId: p.id });
    // At registration: ask for the card and check eligibility straight away.
    if (p.healthCard !== HealthCardType.NONE) return this.checkEligibility(p.id, actor);
    return toPatientView(p);
  }

  async update(id: number, dto: UpdatePatientDto, actor: RequestUser): Promise<PatientView> {
    const existing = await this.prisma.patient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Patient not found');
    if (dto.cnic && dto.cnic !== existing.cnic) await this.assertCnicFree(dto.cnic);

    const optInChanged = dto.whatsappOptIn !== undefined && dto.whatsappOptIn !== existing.whatsappOptIn;
    const cardChanged =
      (dto.healthCard !== undefined && dto.healthCard !== existing.healthCard) ||
      (dto.cnic !== undefined && dto.cnic !== existing.cnic) ||
      (dto.healthCardNumber !== undefined && dto.healthCardNumber !== existing.healthCardNumber);

    const p = await this.prisma.patient.update({
      where: { id },
      data: {
        fullName: dto.fullName,
        phone: dto.phone,
        cnic: dto.cnic,
        gender: dto.gender,
        dateOfBirth: dto.dateOfBirth ? dateOnly.toDb(dto.dateOfBirth) : undefined,
        address: dto.address,
        bloodGroup: dto.bloodGroup,
        whatsappOptIn: dto.whatsappOptIn,
        healthCard: dto.healthCard,
        healthCardNumber: dto.healthCardNumber,
        ...(optInChanged ? { optInAt: dto.whatsappOptIn ? new Date() : null } : {}),
        // Details changed: the earlier eligibility answer no longer applies.
        ...(cardChanged ? { eligibility: EligibilityStatus.UNKNOWN, eligibilityNote: null, eligibilityCheckedAt: null } : {}),
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'patient.updated', entityType: 'Patient', entityId: id, meta: { fields: Object.keys(dto) } });
    if (cardChanged && p.healthCard !== HealthCardType.NONE) return this.checkEligibility(id, actor);
    return toPatientView(p);
  }

  /** Checks Sehat card eligibility (simulated until the programme's API is available) and stores the answer. */
  async checkEligibility(id: number, actor: RequestUser): Promise<PatientView> {
    const p = await this.prisma.patient.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Patient not found');
    const r: EligibilityResult = await this.eligibility.check({ cnic: p.cnic, cardType: p.healthCard, cardNumber: p.healthCardNumber });
    const coverage = r.remainingCoverage != null ? ` Remaining coverage: Rs ${r.remainingCoverage.toLocaleString('en-PK')}.` : '';
    const updated = await this.prisma.patient.update({
      where: { id },
      data: {
        eligibility: r.status,
        eligibilityNote: `${r.note}${coverage}${r.source === 'SIMULATED' ? ' (simulated check)' : ''}`,
        eligibilityCheckedAt: new Date(),
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'patient.eligibility_checked', entityType: 'Patient', entityId: id, meta: { status: r.status } });
    return toPatientView(updated);
  }

  private searchWhere(search?: string): Prisma.PatientWhereInput {
    if (!search) return {};
    const or: Prisma.PatientWhereInput[] = [{ fullName: { contains: search, mode: 'insensitive' } }];
    const phone = normalizePhone(search);
    if (phone) or.push({ phone });
    // Partial numbers: "0300", "300-12", "4567" — match anywhere, ignoring a leading trunk 0.
    const digits = search.replace(/\D/g, '').replace(/^0/, '');
    if (digits.length >= 3) or.push({ phone: { contains: digits } });
    const cnic = normalizeCnic(search);
    if (cnic) or.push({ cnic });
    return { OR: or };
  }

  private async assertCnicFree(cnic?: string): Promise<void> {
    if (!cnic) return;
    const clash = await this.prisma.patient.findUnique({ where: { cnic }, select: { id: true } });
    if (clash) throw new ConflictException(`A patient with CNIC ${cnic} is already registered (#${clash.id})`);
  }
}
