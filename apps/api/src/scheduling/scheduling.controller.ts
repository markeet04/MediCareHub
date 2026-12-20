import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type DoctorView, type ScheduleView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreateScheduleDto, DoctorQueryDto, ScheduleQueryDto, UpdateScheduleDto } from './scheduling.dto';
import { SchedulingService } from './scheduling.service';

@ApiTags('Doctors')
@ApiBearerAuth()
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get()
  list(@Query() q: DoctorQueryDto): Promise<DoctorView[]> {
    return this.scheduling.listDoctors(q);
  }
}

@ApiTags('Schedules')
@ApiBearerAuth()
@Controller('schedules')
export class SchedulesController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get()
  list(@Query() q: ScheduleQueryDto): Promise<ScheduleView[]> {
    return this.scheduling.list(q);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post()
  create(@Body() dto: CreateScheduleDto, @CurrentUser() user: RequestUser): Promise<ScheduleView> {
    return this.scheduling.create(dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateScheduleDto, @CurrentUser() user: RequestUser): Promise<ScheduleView> {
    return this.scheduling.update(id, dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<void> {
    return this.scheduling.remove(id, user);
  }
}
