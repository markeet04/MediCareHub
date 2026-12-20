import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Queues } from '../jobs/redis';
import { LabsModule } from '../labs/labs.module';
import { SessionsController, TokensController, TvController } from './opd.controller';
import { OpdListener } from './opd.listener';
import { OpdQueryService } from './opd.query';
import { OpdTimers, OpdTimersProcessor } from './opd.timers';
import { SessionsService } from './sessions.service';
import { TokensService } from './tokens.service';
import { TvService } from './tv.service';

/** Outpatient clinics: doctor check-in, live tokens, wait estimates, delay alerts, TV board. */
@Module({
  imports: [BullModule.registerQueue({ name: Queues.OPD_TIMERS }), LabsModule],
  controllers: [SessionsController, TokensController, TvController],
  providers: [OpdQueryService, SessionsService, TokensService, TvService, OpdTimers, OpdTimersProcessor, OpdListener],
  exports: [TokensService, SessionsService, OpdQueryService],
})
export class OpdModule {}
