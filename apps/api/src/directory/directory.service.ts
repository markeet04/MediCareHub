import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { InfoTopicView, ServiceItemView } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import type { RequestUser } from '../common/auth/request-user';
import { PrismaService } from '../prisma/prisma.service';
import type { UpsertInfoTopicDto, UpsertServiceDto } from './directory.dto';

const serviceInclude = { department: { select: { id: true, name: true } } } satisfies Prisma.ServiceItemInclude;
type ServiceRow = Prisma.ServiceItemGetPayload<{ include: typeof serviceInclude }>;

export const toServiceView = (s: ServiceRow): ServiceItemView => ({
  id: s.id,
  name: s.name,
  category: s.category,
  department: s.department,
  description: s.description,
  location: s.location,
  timings: s.timings,
  fee: s.fee?.toNumber() ?? null,
  phone: s.phone,
  keywords: s.keywords,
  sortOrder: s.sortOrder,
  isActive: s.isActive,
});

/**
 * One admin-managed source for services, timings, fees and FAQs (pain points 3–4).
 * Reception, phone operators and the WhatsApp menu all read the same rows.
 */
@Injectable()
export class DirectoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async services(search?: string, includeInactive = false): Promise<ServiceItemView[]> {
    const where: Prisma.ServiceItemWhereInput = {
      ...(includeInactive ? {} : { isActive: true }),
      ...(search
        ? {
            OR: ['name', 'description', 'keywords', 'location'].map((f) => ({ [f]: { contains: search, mode: 'insensitive' } })),
          }
        : {}),
    };
    const rows = await this.prisma.serviceItem.findMany({ where, include: serviceInclude, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    return rows.map(toServiceView);
  }

  async saveService(id: number | null, dto: UpsertServiceDto, actor: RequestUser): Promise<ServiceItemView> {
    const data = { ...dto, departmentId: dto.departmentId ?? null, fee: dto.fee ?? null };
    const s = id
      ? await this.prisma.serviceItem.update({ where: { id }, data, include: serviceInclude })
      : await this.prisma.serviceItem.create({ data, include: serviceInclude });
    await this.audit.log({ actorId: actor.id, action: id ? 'service.updated' : 'service.created', entityType: 'ServiceItem', entityId: s.id });
    return toServiceView(s);
  }

  async topics(includeInactive = false): Promise<InfoTopicView[]> {
    const rows = await this.prisma.infoTopic.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { title: 'asc' } });
    return rows.map((t) => ({ id: t.id, key: t.key, title: t.title, body: t.body, isActive: t.isActive }));
  }

  async topic(key: string): Promise<InfoTopicView | null> {
    const t = await this.prisma.infoTopic.findFirst({ where: { key, isActive: true } });
    return t ? { id: t.id, key: t.key, title: t.title, body: t.body, isActive: t.isActive } : null;
  }

  async saveTopic(id: number | null, dto: UpsertInfoTopicDto, actor: RequestUser): Promise<InfoTopicView> {
    const t = id ? await this.prisma.infoTopic.update({ where: { id }, data: dto }) : await this.prisma.infoTopic.create({ data: dto });
    await this.audit.log({ actorId: actor.id, action: id ? 'info_topic.updated' : 'info_topic.created', entityType: 'InfoTopic', entityId: t.id });
    return { id: t.id, key: t.key, title: t.title, body: t.body, isActive: t.isActive };
  }

  async assertTopic(id: number): Promise<void> {
    if (!(await this.prisma.infoTopic.count({ where: { id } }))) throw new NotFoundException('Topic not found');
  }
}
