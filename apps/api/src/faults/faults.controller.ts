import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role, type FaultTicketView, type Paginated, type SubmitFaultResponse } from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { FaultQueryDto, FixFaultDto, SubmitFaultDto } from './faults.dto';
import { FaultsService } from './faults.service';

@ApiTags('Maintenance')
@ApiBearerAuth()
@Controller('faults')
export class FaultsController {
  constructor(private readonly faults: FaultsService) {}

  @Roles(Role.ADMIN, Role.MANAGER, Role.NURSE)
  @Get()
  list(@Query() q: FaultQueryDto): Promise<Paginated<FaultTicketView>> {
    return this.faults.list(q);
  }

  /** Staff can report a fault too (e.g. a nurse noticing a broken fan). */
  @Post()
  report(@Body() dto: SubmitFaultDto, @CurrentUser() user: RequestUser): Promise<SubmitFaultResponse> {
    return this.faults.submit(dto, user);
  }

  @Roles(Role.ADMIN)
  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  start(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<FaultTicketView> {
    return this.faults.start(id, user);
  }

  @Roles(Role.ADMIN)
  @Post(':id/fix')
  @HttpCode(HttpStatus.OK)
  fix(@Param('id', ParseIntPipe) id: number, @Body() dto: FixFaultDto, @CurrentUser() user: RequestUser): Promise<FaultTicketView> {
    return this.faults.fix(id, dto.note, user);
  }
}

/** Fault QR form ("No water", "Fan broken"). No login. */
@ApiTags('Public')
@Public()
@Controller('public/faults')
export class PublicFaultsController {
  constructor(private readonly faults: FaultsService) {}

  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @Post()
  submit(@Body() dto: SubmitFaultDto): Promise<SubmitFaultResponse> {
    return this.faults.submit(dto, null);
  }
}
