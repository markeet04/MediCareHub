import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role, type GateEventView, type Paginated, type PublicVisitorPassView, type VisitorPassView } from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreateVisitorPassDto, GateDecisionDto, GateEventQueryDto, GateExceptionDto, GateScanDto } from './visitors.dto';
import { VisitorsService } from './visitors.service';

@ApiTags('Visitors & gate')
@ApiBearerAuth()
@Controller()
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  @Get('admissions/:id/passes')
  passes(@Param('id', ParseIntPipe) id: number): Promise<VisitorPassView[]> {
    return this.visitors.passes(id);
  }

  @Roles(Role.NURSE, Role.RECEPTIONIST, Role.ADMIN)
  @Post('admissions/:id/passes')
  issue(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateVisitorPassDto, @CurrentUser() user: RequestUser): Promise<VisitorPassView> {
    return this.visitors.issue(id, dto, user);
  }

  @Roles(Role.NURSE, Role.RECEPTIONIST, Role.ADMIN, Role.MANAGER)
  @Post('passes/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<VisitorPassView> {
    return this.visitors.revoke(id, user);
  }

  /** Guard scans a pass QR (or types its code). */
  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  @Post('gate/scan')
  @HttpCode(HttpStatus.OK)
  scan(@Body() dto: GateScanDto, @CurrentUser() user: RequestUser): Promise<GateEventView> {
    return this.visitors.scan(dto, user);
  }

  @Roles(Role.RECEPTIONIST, Role.ADMIN)
  @Post('gate/events/:id/exception')
  @HttpCode(HttpStatus.OK)
  exception(@Param('id', ParseIntPipe) id: number, @Body() dto: GateExceptionDto, @CurrentUser() user: RequestUser): Promise<GateEventView> {
    return this.visitors.requestException(id, dto.reason, user);
  }

  /** A named staff member approves or rejects the exception — recorded against their account. */
  @Roles(Role.NURSE, Role.MANAGER, Role.ADMIN)
  @Post('gate/events/:id/decide')
  @HttpCode(HttpStatus.OK)
  decide(@Param('id', ParseIntPipe) id: number, @Body() dto: GateDecisionDto, @CurrentUser() user: RequestUser): Promise<GateEventView> {
    return this.visitors.decide(id, dto.approve, dto.note, user);
  }

  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.MANAGER, Role.ADMIN)
  @Get('gate/events')
  events(@Query() q: GateEventQueryDto): Promise<Paginated<GateEventView>> {
    return this.visitors.events(q);
  }
}

@ApiTags('Public')
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('public/passes')
export class PublicPassController {
  constructor(private readonly visitors: VisitorsService) {}

  @Get(':code')
  pass(@Param('code') code: string): Promise<PublicVisitorPassView> {
    return this.visitors.publicPass(code);
  }
}
