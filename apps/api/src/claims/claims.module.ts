import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { ClaimsController } from './claims.controller';
import { ClaimRemindersProcessor, ClaimTimers, ClaimsService } from './claims.service';

/** Sehat card claim tracker with checklist, deadlines and WhatsApp reminders. */
@Module({
  imports: [BullModule.registerQueue({ name: Queues.CLAIM_TIMERS })],
  controllers: [ClaimsController],
  providers: [ClaimsService, ClaimTimers, ClaimRemindersProcessor],
})
export class ClaimsModule {}
