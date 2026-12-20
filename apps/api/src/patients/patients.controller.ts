import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type Paginated, type PatientView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreatePatientDto, PatientQueryDto, UpdatePatientDto } from './patients.dto';
import { PatientsService } from './patients.service';

@ApiTags('Patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  search(@Query() q: PatientQueryDto): Promise<Paginated<PatientView>> {
    return this.patients.search(q);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<PatientView> {
    return this.patients.get(id);
  }

  @Roles(Role.ADMIN, Role.RECEPTIONIST, Role.NURSE)
  @Post()
  create(@Body() dto: CreatePatientDto, @CurrentUser() user: RequestUser): Promise<PatientView> {
    return this.patients.create(dto, user);
  }

  @Roles(Role.ADMIN, Role.RECEPTIONIST, Role.NURSE)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePatientDto, @CurrentUser() user: RequestUser): Promise<PatientView> {
    return this.patients.update(id, dto, user);
  }

  /** Re-runs the Sehat card eligibility check. */
  @Roles(Role.ADMIN, Role.RECEPTIONIST, Role.NURSE)
  @Post(':id/check-eligibility')
  @HttpCode(HttpStatus.OK)
  checkEligibility(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<PatientView> {
    return this.patients.checkEligibility(id, user);
  }
}
