import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { ComplaintsModule } from '../complaints/complaints.module';
import { DirectoryModule } from '../directory/directory.module';
import { FeedbackModule } from '../feedback/feedback.module';
import { OpdModule } from '../opd/opd.module';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { ChatService } from './chat.service';

/** WhatsApp self-service: menu, information, booking, token status, complaints, ratings. */
@Module({
  imports: [OpdModule, ComplaintsModule, DirectoryModule, FeedbackModule, BillingModule],
  controllers: [AssistantController],
  providers: [AssistantService, ChatService],
})
export class AssistantModule {}
