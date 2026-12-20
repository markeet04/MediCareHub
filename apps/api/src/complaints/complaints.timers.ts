import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ComplaintEventType, ComplaintStatus } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import { Rooms, SocketEvent } from '@hp/shared';
import { Queues } from '../jobs/redis';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { ComplaintEscalatedEvent } from './complaints.events';

interface SlaJob {
  complaintId: number;
}

const jobId = (complaintId: number) => `sla-${complaintId}`;

@Injectable()
export class ComplaintTimers {
  constructor(@InjectQueue(Queues.COMPLAINT_TIMERS) private readonly queue: Queue<SlaJob>) {}

  async schedule(c: { id: number; dueAt: Date }): Promise<void> {
    await this.queue.add(
      'sla-check',
      { complaintId: c.id },
      {
        jobId: jobId(c.id),
        delay: Math.max(0, c.dueAt.getTime() - Date.now()),
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: 1_000,
      },
    );
  }

  async cancel(complaintId: number): Promise<void> {
    await this.queue.remove(jobId(complaintId)).catch(() => 0);
  }
}

/** Escalates complaints that are still open at their deadline. */
@Processor(Queues.COMPLAINT_TIMERS)
export class ComplaintTimersProcessor extends WorkerHost {
  private readonly logger = new Logger(ComplaintTimersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    private readonly realtime: RealtimeService,
  ) {
    super();
  }

  async process(job: Job<SlaJob>): Promise<void> {
    const { complaintId } = job.data;
    const escalated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.complaint.updateMany({
        where: { id: complaintId, status: { not: ComplaintStatus.RESOLVED }, escalatedAt: null, dueAt: { lte: new Date() } },
        data: { escalatedAt: new Date() },
      });
      if (count) {
        await tx.complaintEvent.create({
          data: { complaintId, type: ComplaintEventType.ESCALATED, note: 'Deadline passed — escalated to the administrator' },
        });
      }
      return count > 0;
    });
    if (!escalated) return;
    this.logger.log(`Complaint ${complaintId} escalated`);
    await this.events.emitAsync(ComplaintEscalatedEvent.key, new ComplaintEscalatedEvent(complaintId));
    this.realtime.emit(Rooms.staff(), SocketEvent.COMPLAINT_UPDATED, { complaintId });
  }
}
