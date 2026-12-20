import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type AdmissionDetail, type AdmissionView, type AttendantUpdateView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { AdmissionQueryDto, CreateAdmissionDto, SendAttendantUpdateDto, UpdateAdmissionDto } from './admissions.dto';
import { AdmissionsService } from './admissions.service';

@ApiTags('Admissions')
@ApiBearerAuth()
@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly admissions: AdmissionsService) {}

  @Get()
  list(@Query() q: AdmissionQueryDto): Promise<AdmissionView[]> {
    return this.admissions.list(q);
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number): Promise<AdmissionDetail> {
    return this.admissions.detail(id);
  }

  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN)
  @Post()
  create(@Body() dto: CreateAdmissionDto, @CurrentUser() user: RequestUser): Promise<AdmissionView> {
    return this.admissions.create(dto, user);
  }

  @Roles(Role.RECEPTIONIST, Role.NURSE, Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAdmissionDto, @CurrentUser() user: RequestUser): Promise<AdmissionView> {
    return this.admissions.update(id, dto, user);
  }

  @Roles(Role.NURSE, Role.DOCTOR, Role.ADMIN)
  @Post(':id/updates')
  sendUpdate(@Param('id', ParseIntPipe) id: number, @Body() dto: SendAttendantUpdateDto, @CurrentUser() user: RequestUser): Promise<AttendantUpdateView> {
    return this.admissions.sendUpdate(id, dto, user);
  }

  @Roles(Role.NURSE, Role.RECEPTIONIST, Role.ADMIN)
  @Post(':id/discharge')
  @HttpCode(HttpStatus.OK)
  discharge(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<AdmissionView> {
    return this.admissions.discharge(id, user);
  }
}
