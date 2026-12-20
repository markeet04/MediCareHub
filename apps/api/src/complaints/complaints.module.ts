import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { ComplaintsController, PublicComplaintsController, QrLocationsController } from './complaints.controller';
import { ComplaintsListener } from './complaints.listener';
import { ComplaintsService } from './complaints.service';
import { ComplaintTimers, ComplaintTimersProcessor } from './complaints.timers';
import { QrLocationsService } from './qr-locations.service';

/** QR complaints with ticket numbers, auto-assignment, SLA deadlines and escalation. */
@Module({
  imports: [BullModule.registerQueue({ name: Queues.COMPLAINT_TIMERS })],
  controllers: [PublicComplaintsController, ComplaintsController, QrLocationsController],
  providers: [ComplaintsService, QrLocationsService, ComplaintTimers, ComplaintTimersProcessor, ComplaintsListener],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
