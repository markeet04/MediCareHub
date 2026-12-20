import { Module } from '@nestjs/common';
import { ELIGIBILITY_PROVIDER, SimulatedEligibilityProvider } from '../claims/eligibility.provider';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  controllers: [PatientsController],
  providers: [
    PatientsService,
    // Swap for a real Sehat Sahulat integration when the programme provides one.
    { provide: ELIGIBILITY_PROVIDER, useClass: SimulatedEligibilityProvider },
  ],
  exports: [PatientsService],
})
export class PatientsModule {}
