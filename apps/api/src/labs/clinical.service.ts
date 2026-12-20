import { Injectable, NotFoundException } from '@nestjs/common';
import { TokenStatus } from '@prisma/client';
import type { ClinicalActivityRow, PatientClinicalHistory, ReferralView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { localDayRange } from '../common/time';
import { prescriptionInclude, toPrescriptionView } from '../pharmacy/pharmacy.mapper';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateReferralDto } from './labs.dto';
import { labInclude, referralInclude, toLabView, toReferralView } from './labs.mapper';

/**
 * Referrals and the per-patient record of every test, referral and prescription
 * (pain point 8: "every test and referral is logged per patient for internal audit").
 */
@Injectable()
export class ClinicalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async refer(dto: CreateReferralDto, user: RequestUser): Promise<ReferralView> {
    const patient = await this.prisma.patient.count({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Patient not found');
    const r = await this.prisma.referral.create({
      data: {
        patientId: dto.patientId,
        tokenId: dto.tokenId,
        fromDoctorId: user.id,
        toDepartmentId: dto.toDepartmentId,
        externalFacility: dto.externalFacility,
        reason: dto.reason,
      },
      include: referralInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'referral.created', entityType: 'Referral', entityId: r.id });
    return toReferralView(r);
  }

  async history(patientId: number): Promise<PatientClinicalHistory> {
    const exists = await this.prisma.patient.count({ where: { id: patientId } });
    if (!exists) throw new NotFoundException('Patient not found');
    const [labs, referrals, prescriptions] = await Promise.all([
      this.prisma.labOrder.findMany({ where: { patientId }, include: labInclude, orderBy: { createdAt: 'desc' } }),
      this.prisma.referral.findMany({ where: { patientId }, include: referralInclude, orderBy: { createdAt: 'desc' } }),
      this.prisma.prescription.findMany({ where: { patientId }, include: prescriptionInclude, orderBy: { createdAt: 'desc' } }),
    ]);
    return {
      labOrders: labs.map((l) => toLabView(l)),
      referrals: referrals.map(toReferralView),
      prescriptions: prescriptions.map(toPrescriptionView),
    };
  }

  /** Tests, referrals and prescriptions per doctor over a date range — framed as transparency, not policing. */
  async activity(from: string, to: string): Promise<ClinicalActivityRow[]> {
    const start = localDayRange(from).start;
    const end = localDayRange(to).end;
    const doctors = await this.prisma.user.findMany({ where: { role: 'DOCTOR' }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } });
    const range = { gte: start, lt: end };
    const rows = await Promise.all(
      doctors.map(async (d) => {
        const [consults, tests, referrals, prescriptions] = await Promise.all([
          this.prisma.queueToken.count({ where: { status: TokenStatus.DONE, consultEndedAt: range, session: { doctorId: d.id } } }),
          this.prisma.labOrder.count({ where: { orderedById: d.id, createdAt: range } }),
          this.prisma.referral.count({ where: { fromDoctorId: d.id, createdAt: range } }),
          this.prisma.prescription.count({ where: { doctorId: d.id, createdAt: range } }),
        ]);
        return { doctor: d, consults, tests, referrals, prescriptions, testsPerConsult: consults ? Math.round((tests / consults) * 100) / 100 : null };
      }),
    );
    return rows.filter((r) => r.consults || r.tests || r.referrals || r.prescriptions);
  }
}
