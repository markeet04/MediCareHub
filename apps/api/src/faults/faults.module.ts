import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { FaultsController, PublicFaultsController } from './faults.controller';
import { FaultSlaProcessor, FaultsService } from './faults.service';

@Module({
  imports: [BullModule.registerQueue({ name: Queues.FAULT_TIMERS })],
  controllers: [FaultsController, PublicFaultsController],
  providers: [FaultsService, FaultSlaProcessor],
})
export class FaultsModule {}
