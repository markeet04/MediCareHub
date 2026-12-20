import { Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  MESSAGE_TEMPLATES,
  Role,
  normalizePhone,
  type ConversationSummary,
  type MessageTemplateDefinition,
  type MessageView,
  type Paginated,
} from '@hp/shared';
import { Roles } from '../common/auth/decorators';
import { MessageQueryDto } from './messaging.dto';
import { MessagingService } from './messaging.service';

@ApiTags('Messages')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('messages')
export class MessagesController {
  constructor(private readonly messaging: MessagingService) {}

  @Get()
  list(@Query() q: MessageQueryDto): Promise<Paginated<MessageView>> {
    return this.messaging.list(q);
  }

  /** Template catalogue: exactly what must be submitted to Meta for approval. */
  @Get('templates')
  templates(): MessageTemplateDefinition[] {
    return Object.values(MESSAGE_TEMPLATES);
  }

  @Get('conversations')
  conversations(): Promise<ConversationSummary[]> {
    return this.messaging.conversations();
  }

  @Get('conversations/:phone')
  conversation(@Param('phone') phone: string): Promise<MessageView[]> {
    return this.messaging.conversation(normalizePhone(phone) ?? phone);
  }

  @Roles(Role.ADMIN)
  @Post(':id/retry')
  @HttpCode(HttpStatus.OK)
  retry(@Param('id', ParseIntPipe) id: number): Promise<MessageView> {
    return this.messaging.retry(id);
  }
}
