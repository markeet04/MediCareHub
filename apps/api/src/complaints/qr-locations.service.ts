import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { QrLocationView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateQrLocationDto, UpdateQrLocationDto } from './complaints.dto';

const include = {
  department: { select: { id: true, name: true } },
  _count: { select: { complaints: true } },
} satisfies Prisma.QrLocationInclude;

type Row = Prisma.QrLocationGetPayload<{ include: typeof include }>;

const toView = (q: Row): QrLocationView => ({
  id: q.id,
  code: q.code,
  label: q.label,
  type: q.type,
  department: q.department,
  isActive: q.isActive,
  complaintCount: q._count.complaints,
});

/** Unguessable but short, so printed QR codes stay low-density and easy to scan. */
const newCode = () => randomBytes(6).toString('hex');

@Injectable()
export class QrLocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<QrLocationView[]> {
    const rows = await this.prisma.qrLocation.findMany({ include, orderBy: [{ isActive: 'desc' }, { label: 'asc' }] });
    return rows.map(toView);
  }

  async create(dto: CreateQrLocationDto, user: RequestUser): Promise<QrLocationView> {
    const row = await this.prisma.qrLocation.create({
      data: { label: dto.label, type: dto.type, departmentId: dto.departmentId ?? null, code: newCode() },
      include,
    });
    await this.audit.log({ actorId: user.id, action: 'qr_location.created', entityType: 'QrLocation', entityId: row.id });
    return toView(row);
  }

  async update(id: number, dto: UpdateQrLocationDto, user: RequestUser): Promise<QrLocationView> {
    const row = await this.prisma.qrLocation.update({ where: { id }, data: { ...dto }, include });
    await this.audit.log({ actorId: user.id, action: 'qr_location.updated', entityType: 'QrLocation', entityId: id, meta: { ...dto } });
    return toView(row);
  }
}
