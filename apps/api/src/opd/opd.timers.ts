import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionStatus } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import { Queues } from '../jobs/redis';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { DoctorLateEvent, LongDelayEvent } from './opd.events';

type TimerName = 'late-check' | 'long-delay';
interface TimerJob {
  sessionId: number;
}

const jobId = (name: TimerName, sessionId: number) => `${name}-${sessionId}`;

/** Schedules per-session timers. Idempotent: re-scheduling the same session is a no-op. */
@Injectable()
export class OpdTimers {
  constructor(
    @InjectQueue(Queues.OPD_TIMERS) private readonly queue: Queue<TimerJob, void, TimerName>,
    private readonly settings: SettingsService,
  ) {}

  async schedule(session: { id: number; scheduledStart: Date }): Promise<void> {
    const s = await this.settings.get();
    await this.add('late-check', session.id, session.scheduledStart.getTime() + s.lateThresholdMinutes * 60_000);
    if (s.offerFreeReschedule) {
      await this.add('long-delay', session.id, session.scheduledStart.getTime() + s.longDelayMinutes * 60_000);
    }
  }

  async cancel(sessionId: number): Promise<void> {
    await Promise.all((['late-check', 'long-delay'] as const).map((n) => this.queue.remove(jobId(n, sessionId)).catch(() => 0)));
  }

  /** `suffix` gives a distinct job id when re-scheduling from inside the running job (same id would be ignored). */
  async add(name: TimerName, sessionId: number, runAt: number, suffix = ''): Promise<void> {
    await this.queue.add(
      name,
      { sessionId },
      {
        jobId: jobId(name, sessionId) + suffix,
        delay: Math.max(0, runAt - Date.now()),
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: 1_000,
      },
    );
  }
}

@Processor(Queues.OPD_TIMERS)
export class OpdTimersProcessor extends WorkerHost {
  private readonly logger = new Logger(OpdTimersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly timers: OpdTimers,
    private readonly events: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job<TimerJob, void, TimerName>): Promise<void> {
    const session = await this.prisma.clinicSession.findUnique({ where: { id: job.data.sessionId } });
    if (!session || session.status !== SessionStatus.SCHEDULED || session.arrivedAt) return;

    const s = await this.settings.get();
    const thresholdMinutes = job.name === 'late-check' ? s.lateThresholdMinutes : s.longDelayMinutes;
    const dueAt = session.scheduledStart.getTime() + thresholdMinutes * 60_000;
    if (Date.now() < dueAt - 1_000) {
      // The threshold was raised after scheduling; try again at the new time.
      await this.timers.add(job.name, session.id, dueAt, `-r${dueAt}`);
      return;
    }

    if (job.name === 'late-check') {
      const { count } = await this.prisma.clinicSession.updateMany({
        where: { id: session.id, lateNotifiedAt: null, arrivedAt: null },
        data: { lateNotifiedAt: new Date() },
      });
      if (count) {
        this.logger.log(`Session ${session.id}: doctor not checked in ${thresholdMinutes} min after start — notifying patients`);
        await this.events.emitAsync(DoctorLateEvent.key, new DoctorLateEvent(session.id));
      }
    } else if (s.offerFreeReschedule) {
      const { count } = await this.prisma.clinicSession.updateMany({
        where: { id: session.id, longDelayNotifiedAt: null, arrivedAt: null },
        data: { longDelayNotifiedAt: new Date() },
      });
      if (count) await this.events.emitAsync(LongDelayEvent.key, new LongDelayEvent(session.id));
    }
  }
}
