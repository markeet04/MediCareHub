import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  Role,
  type AdmissionFinance,
  type BillView,
  type CarePackageView,
  type ProcedureView,
  type PublicBillView,
  type PublicPackageView,
} from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { AddBillItemDto, CreateProcedureDto, PackageQueryDto, SendPackageDto, UpsertPackageDto } from './billing.dto';
import { BillingService } from './billing.service';

const BILLING_STAFF = [Role.RECEPTIONIST, Role.NURSE, Role.ADMIN] as const;

@ApiTags('Billing')
@ApiBearerAuth()
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('admissions/:id/finance')
  finance(@Param('id', ParseIntPipe) id: number): Promise<AdmissionFinance> {
    return this.billing.finance(id);
  }

  @Roles(Role.NURSE, Role.DOCTOR, Role.ADMIN)
  @Post('admissions/:id/procedures')
  addProcedure(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateProcedureDto, @CurrentUser() user: RequestUser): Promise<ProcedureView> {
    return this.billing.addProcedure(id, dto, user);
  }

  /** "Consultant present" — required before the consultant fee can be billed. */
  @Roles(Role.NURSE, Role.DOCTOR, Role.ADMIN)
  @Post('procedures/:id/attendance')
  @HttpCode(HttpStatus.OK)
  attendance(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<ProcedureView> {
    return this.billing.logAttendance(id, user);
  }

  @Roles(...BILLING_STAFF)
  @Post('admissions/:id/bill/items')
  addItem(@Param('id', ParseIntPipe) id: number, @Body() dto: AddBillItemDto, @CurrentUser() user: RequestUser): Promise<BillView> {
    return this.billing.addItem(id, dto, user);
  }

  @Roles(...BILLING_STAFF)
  @Delete('bill-items/:id')
  removeItem(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<BillView> {
    return this.billing.removeItem(id, user);
  }

  @Roles(...BILLING_STAFF)
  @Post('admissions/:id/bill/send')
  @HttpCode(HttpStatus.OK)
  send(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<BillView> {
    return this.billing.finalizeAndSend(id, user);
  }

  @Get('packages')
  packages(@Query() q: PackageQueryDto): Promise<CarePackageView[]> {
    return this.billing.packages(q);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('packages/all')
  allPackages(@Query() q: PackageQueryDto): Promise<CarePackageView[]> {
    return this.billing.packages(q, true);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('packages')
  createPackage(@Body() dto: UpsertPackageDto, @CurrentUser() user: RequestUser): Promise<CarePackageView> {
    return this.billing.savePackage(null, dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('packages/:id')
  updatePackage(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertPackageDto, @CurrentUser() user: RequestUser): Promise<CarePackageView> {
    return this.billing.savePackage(id, dto, user);
  }

  /** Share package contents and price with a family before admission. */
  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN, Role.MANAGER)
  @Post('packages/:id/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  sendPackage(@Param('id', ParseIntPipe) id: number, @Body() dto: SendPackageDto, @CurrentUser() user: RequestUser): Promise<void> {
    return this.billing.sendPackage(id, dto, user);
  }
}

@ApiTags('Public')
@Public()
@SkipThrottle()
@Controller('public')
export class PublicBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('bills/:token')
  bill(@Param('token') token: string): Promise<PublicBillView> {
    return this.billing.publicBill(token);
  }

  @Get('packages/:id')
  package(@Param('id', ParseIntPipe) id: number): Promise<PublicPackageView> {
    return this.billing.publicPackage(id);
  }
}
