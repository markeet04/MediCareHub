import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Role, type SessionDetail, type SessionView, type TokenView, type TvBoard } from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CloseSessionDto, CollectFeeDto, IssueTokenDto, MySessionsQueryDto, RescheduleTokenDto, SessionQueryDto, TvQueryDto, UpcomingSessionsQueryDto } from './opd.dto';
import { SessionsService } from './sessions.service';
import { TokensService, type TokenAction } from './tokens.service';
import { TvService } from './tv.service';

@ApiTags('OPD sessions')
@ApiBearerAuth()
@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly tokens: TokensService,
  ) {}

  /** Clinic sessions for a date (generated from doctor schedules). */
  @Get()
  list(@Query() q: SessionQueryDto): Promise<SessionView[]> {
    return this.sessions.list(q);
  }

  /** The signed-in doctor's clinics. */
  @Roles(Role.DOCTOR)
  @Get('mine')
  mine(@CurrentUser() user: RequestUser, @Query() q: MySessionsQueryDto): Promise<SessionView[]> {
    return this.sessions.mine(user, q.date);
  }

  /** A doctor's upcoming clinics — the only dates offered for a follow-up visit. */
  @Get('upcoming')
  upcoming(@Query() q: UpcomingSessionsQueryDto): Promise<SessionView[]> {
    return this.sessions.upcoming(q.doctorId, q.days);
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number): Promise<SessionDetail> {
    return this.sessions.detail(id);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.ADMIN)
  @Post(':id/arrive')
  @HttpCode(HttpStatus.OK)
  arrive(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<SessionView> {
    return this.sessions.arrive(id, user);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN)
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @ApiConflictResponse({ description: 'Patients still waiting; body lists them. Resend with force=true to close anyway.' })
  close(@Param('id', ParseIntPipe) id: number, @Body() dto: CloseSessionDto, @CurrentUser() user: RequestUser): Promise<SessionView> {
    return this.sessions.close(id, user, dto.force ?? false);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN)
  @Post(':id/call-next')
  @HttpCode(HttpStatus.OK)
  callNext(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.tokens.callNext(id, user);
  }
}

@ApiTags('OPD tokens')
@ApiBearerAuth()
@Controller('tokens')
export class TokensController {
  constructor(private readonly tokens: TokensService) {}

  /** Reception books and registers walk-ins; doctors book follow-ups into their own clinics. */
  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN, Role.DOCTOR)
  @Post()
  issue(@Body() dto: IssueTokenDto, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.tokens.issue(dto, user);
  }

  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN)
  @Post(':id/check-in')
  @HttpCode(HttpStatus.OK)
  checkIn(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'check-in', user);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN)
  @Post(':id/call')
  @HttpCode(HttpStatus.OK)
  call(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'call', user);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN)
  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  start(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'start', user);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN)
  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'complete', user);
  }

  @Roles(Role.DOCTOR, Role.NURSE, Role.RECEPTIONIST, Role.ADMIN)
  @Post(':id/no-show')
  @HttpCode(HttpStatus.OK)
  noShow(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'no-show', user);
  }

  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.act(id, 'cancel', user);
  }

  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  @Post(':id/collect-fee')
  @HttpCode(HttpStatus.OK)
  collectFee(@Param('id', ParseIntPipe) id: number, @Body() dto: CollectFeeDto, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.tokens.collectFee(id, dto.amount, user);
  }

  /** Move to another clinic of the same doctor (free of charge after a long delay, if the policy is on). */
  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.DOCTOR, Role.ADMIN)
  @Post(':id/reschedule')
  @HttpCode(HttpStatus.OK)
  reschedule(@Param('id', ParseIntPipe) id: number, @Body() dto: RescheduleTokenDto, @CurrentUser() user: RequestUser): Promise<TokenView> {
    return this.tokens.reschedule(id, dto.sessionId, user);
  }

  private act(id: number, action: TokenAction, user: RequestUser): Promise<TokenView> {
    return this.tokens.transition(id, action, user);
  }
}

/** Waiting-room TV board. No staff login: protected by the department's display key. */
@ApiTags('Public')
@Public()
@SkipThrottle()
@Controller('public/tv')
export class TvController {
  constructor(private readonly tv: TvService) {}

  @Get(':departmentId')
  board(@Param('departmentId', ParseIntPipe) departmentId: number, @Query() q: TvQueryDto): Promise<TvBoard> {
    return this.tv.board(departmentId, q.key);
  }
}
