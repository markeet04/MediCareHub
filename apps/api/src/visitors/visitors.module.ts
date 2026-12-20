import { Module } from '@nestjs/common';
import { PublicPassController, VisitorsController } from './visitors.controller';
import { VisitorsService } from './visitors.service';

/** Digital visitor passes, gate scanning with recorded rules, staff-approved exceptions. */
@Module({
  controllers: [VisitorsController, PublicPassController],
  providers: [VisitorsService],
})
export class VisitorsModule {}
