import { InjectQueue } from '@nestjs/bullmq';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Queue } from 'bullmq';
import { Public } from '../common/auth/decorators';
import { Queues } from '../jobs/redis';
import { PrismaService } from '../prisma/prisma.service';

/** Liveness/readiness for load balancers and uptime monitors. */
@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(Queues.MESSAGES) private readonly messages: Queue,
  ) {}

  @Get()
  async check(): Promise<{ status: 'ok'; database: 'up'; redis: 'up'; queuedMessages: number }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      // Any queue call round-trips to Redis, so this doubles as the Redis check.
      const queuedMessages = await this.messages.getWaitingCount();
      return { status: 'ok', database: 'up', redis: 'up', queuedMessages };
    } catch (err) {
      throw new ServiceUnavailableException({ status: 'error', message: (err as Error).message });
    }
  }
}
