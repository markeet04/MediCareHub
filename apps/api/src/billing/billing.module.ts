import { Module } from '@nestjs/common';
import { BillingController, PublicBillingController } from './billing.controller';
import { BillingService } from './billing.service';

/** Care packages, procedures with consultant attendance, itemised bills. */
@Module({
  controllers: [BillingController, PublicBillingController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
