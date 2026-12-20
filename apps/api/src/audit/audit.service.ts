import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuditLogView, Paginated } from '@hp/shared';
import { paginate } from '../common/validation';
import { PrismaService, Tx } from '../prisma/prisma.service';
import type { AuditQueryDto } from './audit.dto';

export interface AuditEntry {
  actorId: number | null;
  action: string;
  entityType?: string;
  entityId?: number;
  meta?: Record<string, unknown>;
  ip?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records an audit entry. Pass `tx` to make it part of the business transaction;
   * otherwise it is best-effort and never fails the caller.
   */
  async log(entry: AuditEntry, tx?: Tx): Promise<void> {
    const data: Prisma.AuditLogUncheckedCreateInput = {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      meta: (entry.meta as Prisma.InputJsonValue) ?? undefined,
      ip: entry.ip,
    };
    if (tx) {
      await tx.auditLog.create({ data });
      return;
    }
    try {
      await this.prisma.auditLog.create({ data });
    } catch (err) {
      this.logger.error(`Failed to write audit log "${entry.action}"`, err as Error);
    }
  }

  async list(q: AuditQueryDto): Promise<Paginated<AuditLogView>> {
    const { page, pageSize, skip, take } = paginate(q);
    const where: Prisma.AuditLogWhereInput = { entityType: q.entityType, actorId: q.actorId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        actor: r.actor,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        meta: (r.meta as Record<string, unknown> | null) ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    };
  }
}
