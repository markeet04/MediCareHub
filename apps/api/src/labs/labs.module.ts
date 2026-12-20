import { Module } from '@nestjs/common';
import { ClinicalService } from './clinical.service';
import { ClinicalController, LabsController, PublicReportsController } from './labs.controller';
import { LabsService } from './labs.service';

/** Lab orders, results, the doctor's "waiting for results" list, referrals and the per-patient clinical record. */
@Module({
  controllers: [LabsController, ClinicalController, PublicReportsController],
  providers: [LabsService, ClinicalService],
  exports: [LabsService],
})
export class LabsModule {}
