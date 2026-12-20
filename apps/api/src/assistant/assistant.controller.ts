import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { Role, normalizePhone, type ChatEntry, type ConversationSummary, type SimulateInboundRequest } from '@hp/shared';
import { Roles } from '../common/auth/decorators';
import { IsPhone } from '../common/validation';
import { AssistantService } from './assistant.service';
import { ChatService } from './chat.service';

class SimulateInboundDto implements SimulateInboundRequest {
  @IsPhone()
  phone: string;

  @IsString()
  @Length(1, 1000)
  text: string;
}

@ApiTags('WhatsApp chat')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('chat')
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly chat: ChatService,
  ) {}

  @Get('conversations')
  conversations(): Promise<ConversationSummary[]> {
    return this.chat.conversations();
  }

  @Get(':phone')
  thread(@Param('phone') phone: string): Promise<ChatEntry[]> {
    return this.chat.thread(normalizePhone(phone) ?? phone);
  }

  /** Demo phone: type as the patient; the assistant answers exactly as it would on WhatsApp. */
  @Post('simulate-inbound')
  @HttpCode(HttpStatus.NO_CONTENT)
  simulate(@Body() dto: SimulateInboundDto): Promise<void> {
    return this.assistant.simulate(dto.phone, dto.text);
  }
}
