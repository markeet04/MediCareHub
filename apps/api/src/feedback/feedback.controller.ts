import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { Role, type FeedbackQuery, type FeedbackSummary, type FeedbackView, type HandleFeedbackRequest, type Paginated } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { addDays, localDate } from '../common/time';
import { PageQueryDto, QueryBoolean, Trim } from '../common/validation';
import { DateRangeDto } from '../dashboard/dashboard.dto';
import { FeedbackService } from './feedback.service';

class FeedbackQueryDto extends PageQueryDto implements FeedbackQuery {
  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  flagged?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  unhandled?: boolean;
}

class HandleFeedbackDto implements HandleFeedbackRequest {
  /** What was done (kept internally). */
  @Trim()
  @IsString()
  @Length(2, 1000)
  note: string;

  /** Optional WhatsApp reply to the patient (only within the 24 h window). */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 1000)
  reply?: string;
}

@ApiTags('Feedback')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  list(@Query() q: FeedbackQueryDto): Promise<Paginated<FeedbackView>> {
    return this.feedback.list(q);
  }

  @Get('summary')
  summary(@Query() q: DateRangeDto): Promise<FeedbackSummary> {
    const to = q.to ?? localDate();
    return this.feedback.summary(q.from ?? addDays(to, -29), to);
  }

  @Post(':id/handle')
  @HttpCode(HttpStatus.OK)
  handle(@Param('id', ParseIntPipe) id: number, @Body() dto: HandleFeedbackDto, @CurrentUser() user: RequestUser): Promise<FeedbackView> {
    return this.feedback.handle(id, dto.note, dto.reply, user);
  }
}
