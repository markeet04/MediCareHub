import { Module } from '@nestjs/common';
import { DoctorsController, SchedulesController } from './scheduling.controller';
import { SchedulingService } from './scheduling.service';

@Module({
  controllers: [DoctorsController, SchedulesController],
  providers: [SchedulingService],
})
export class SchedulingModule {}
