import { ForbiddenException, Injectable } from '@nestjs/common';
import { SessionStatus, TokenStatus } from '@prisma/client';
import type { TvBoard } from '@hp/shared';
import { dateOnly, localDate } from '../common/time';
import { locationText } from '../departments/departments.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { OpdQueryService } from './opd.query';
import { SessionsService } from './sessions.service';

const UP_NEXT = 5;

/** Data for the waiting-room TV. Shows token numbers only — never patient names. */
@Injectable()
export class TvService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly query: OpdQueryService,
    private readonly settings: SettingsService,
  ) {}

  async board(departmentId: number, key: string): Promise<TvBoard> {
    const department = await this.prisma.department.findFirst({ where: { id: departmentId, displayKey: key, isActive: true } });
    if (!department) throw new ForbiddenException('Invalid display link');

    const today = localDate();
    await this.sessions.ensureSessionsForDate(today);
    const sessions = await this.prisma.clinicSession.findMany({
      where: { departmentId, date: dateOnly.toDb(today), status: { in: [SessionStatus.SCHEDULED, SessionStatus.ACTIVE] } },
      select: { id: true },
      orderBy: { scheduledStart: 'asc' },
    });

    const { hospitalName } = await this.settings.get();
    const boards = await Promise.all(
      sessions.map(async ({ id }) => {
        const q = await this.query.loadQueue(id);
        const view = this.query.toSessionView(q.session, q.tokens, q.settings, new Date());
        const waiting = q.state.queue.filter((t) => t.status === TokenStatus.WAITING);
        return {
          id,
          doctorName: q.session.doctor.fullName,
          room: q.session.room,
          status: q.session.status,
          isLate: view.isLate,
          delayMinutes: view.delayMinutes,
          nowServing: q.state.nowServing,
          upNext: waiting.slice(0, UP_NEXT).map((t) => t.tokenNo),
          waiting: waiting.length,
          avgConsultMinutes: view.avgConsultMinutes,
        };
      }),
    );

    return {
      hospitalName,
      department: { id: department.id, name: department.name, locationText: locationText(department) },
      sessions: boards,
      generatedAt: new Date().toISOString(),
    };
  }
}
