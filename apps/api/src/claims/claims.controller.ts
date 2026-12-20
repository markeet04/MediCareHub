import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type HealthClaimView, type Paginated } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { AddClaimDeadlineDto, ClaimQueryDto, OpenClaimDto, UpdateClaimDto } from './claims.dto';
import { ClaimsService } from './claims.service';

const CLAIM_STAFF = [Role.RECEPTIONIST, Role.NURSE, Role.ADMIN, Role.MANAGER] as const;

@ApiTags('Health-card claims')
@ApiBearerAuth()
@Roles(...CLAIM_STAFF)
@Controller()
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Get('claims')
  list(@Query() q: ClaimQueryDto): Promise<Paginated<HealthClaimView>> {
    return this.claims.list(q);
  }

  @Get('admissions/:id/claim')
  forAdmission(@Param('id', ParseIntPipe) id: number): Promise<HealthClaimView | null> {
    return this.claims.forAdmission(id);
  }

  @Post('admissions/:id/claim')
  open(@Param('id', ParseIntPipe) id: number, @Body() dto: OpenClaimDto, @CurrentUser() user: RequestUser): Promise<HealthClaimView> {
    return this.claims.open(id, dto, user);
  }

  @Patch('claims/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateClaimDto, @CurrentUser() user: RequestUser): Promise<HealthClaimView> {
    return this.claims.update(id, dto, user);
  }

  @Post('claims/:id/deadlines')
  addDeadline(@Param('id', ParseIntPipe) id: number, @Body() dto: AddClaimDeadlineDto, @CurrentUser() user: RequestUser): Promise<HealthClaimView> {
    return this.claims.addDeadline(id, dto, user);
  }

  @Post('claim-deadlines/:id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<HealthClaimView> {
    return this.claims.completeDeadline(id, user);
  }

  @Post('claim-checklist/:id/toggle')
  @HttpCode(HttpStatus.OK)
  toggle(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<HealthClaimView> {
    return this.claims.toggleChecklist(id, user);
  }
}
