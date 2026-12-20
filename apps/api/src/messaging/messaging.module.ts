import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { MessageProvider } from '@prisma/client';
import { AppConfigService } from '../config/app-config.service';
import { Queues } from '../jobs/redis';
import { MessagesController } from './messages.controller';
import { MessagingProcessor } from './messaging.processor';
import { MessagingService } from './messaging.service';
import { MESSAGING_PROVIDER } from './providers/messaging-provider';
import { SimulatorProvider } from './providers/simulator.provider';
import { WhatsAppCloudProvider } from './providers/whatsapp-cloud.provider';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: Queues.MESSAGES })],
  controllers: [MessagesController, WhatsAppWebhookController],
  providers: [
    SimulatorProvider,
    WhatsAppCloudProvider,
    {
      provide: MESSAGING_PROVIDER,
      inject: [AppConfigService, SimulatorProvider, WhatsAppCloudProvider],
      useFactory: (config: AppConfigService, simulator: SimulatorProvider, whatsapp: WhatsAppCloudProvider) =>
        config.get('MESSAGING_PROVIDER') === MessageProvider.WHATSAPP ? whatsapp : simulator,
    },
    MessagingService,
    MessagingProcessor,
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
