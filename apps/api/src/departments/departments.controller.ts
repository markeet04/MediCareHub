import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type DepartmentAdminView, type DepartmentView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreateDepartmentDto, SetOnDutyDto, UpdateDepartmentDto } from './departments.dto';
import { DepartmentsService } from './departments.service';

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  list(): Promise<DepartmentView[]> {
    return this.departments.list();
  }

  /** Includes inactive departments and TV display keys. */
  @Roles(Role.ADMIN)
  @Get('admin')
  listAdmin(): Promise<DepartmentAdminView[]> {
    return this.departments.listAdmin();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<DepartmentView> {
    return this.departments.get(id);
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateDepartmentDto, @CurrentUser() user: RequestUser): Promise<DepartmentAdminView> {
    return this.departments.create(dto, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDepartmentDto, @CurrentUser() user: RequestUser): Promise<DepartmentAdminView> {
    return this.departments.update(id, dto, user);
  }

  /** Who is on duty today — receives patients whose consultant left with results pending. */
  @Roles(Role.ADMIN, Role.MANAGER, Role.NURSE)
  @Post(':id/on-duty')
  @HttpCode(HttpStatus.OK)
  setOnDuty(@Param('id', ParseIntPipe) id: number, @Body() dto: SetOnDutyDto, @CurrentUser() user: RequestUser): Promise<DepartmentView> {
    return this.departments.setOnDuty(id, dto.doctorId ?? null, user);
  }

  @Roles(Role.ADMIN)
  @Post(':id/rotate-display-key')
  @HttpCode(HttpStatus.OK)
  rotate(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<DepartmentAdminView> {
    return this.departments.rotateDisplayKey(id, user);
  }
}
