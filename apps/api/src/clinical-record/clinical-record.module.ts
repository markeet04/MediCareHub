import { Module } from '@nestjs/common';
import { ClinicalRecordController } from './clinical-record.controller';
import { ClinicalRecordService } from './clinical-record.service';

/** My Patients, medical history (encounters), doctor notes and risk assessments — carried over from the Blazor HMS. */
@Module({
  controllers: [ClinicalRecordController],
  providers: [ClinicalRecordService],
})
export class ClinicalRecordModule {}
