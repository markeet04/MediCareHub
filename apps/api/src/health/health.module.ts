import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { HealthController } from './health.controller';

@Module({
  imports: [BullModule.registerQueue({ name: Queues.MESSAGES })],
  controllers: [HealthController],
})
export class HealthModule {}
