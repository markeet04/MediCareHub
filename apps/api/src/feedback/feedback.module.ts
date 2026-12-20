import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { FeedbackController } from './feedback.controller';
import { FeedbackRequestProcessor, FeedbackService } from './feedback.service';

/** Post-visit ratings, Google review nudges and flagged low ratings. */
@Module({
  imports: [BullModule.registerQueue({ name: Queues.FEEDBACK_TIMERS })],
  controllers: [FeedbackController],
  providers: [FeedbackService, FeedbackRequestProcessor],
  exports: [FeedbackService],
})
export class FeedbackModule {}
