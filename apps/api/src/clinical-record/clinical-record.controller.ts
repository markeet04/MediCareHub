import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type DoctorNoteView, type EncounterView, type MyPatientRow, type Paginated, type PatientVisitOption, type RiskAssessmentView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreateDoctorNoteDto, DoctorNoteQueryDto, EncounterDto, MyPatientsQueryDto } from './clinical-record.dto';
import { ClinicalRecordService } from './clinical-record.service';

/** Clinical staff who may read a patient's medical history. */
const READERS = [Role.DOCTOR, Role.NURSE, Role.ADMIN];

@ApiTags('Clinical record')
@ApiBearerAuth()
@Controller()
export class ClinicalRecordController {
  constructor(private readonly record: ClinicalRecordService) {}

  /** "My Patients": everyone this doctor has seen, tested or written about. */
  @Roles(Role.DOCTOR)
  @Get('my-patients')
  myPatients(@Query() q: MyPatientsQueryDto, @CurrentUser() user: RequestUser): Promise<MyPatientRow[]> {
    return this.record.myPatients(user.id, q);
  }

  @Roles(...READERS)
  @Get('patients/:id/encounters')
  encounters(@Param('id', ParseIntPipe) id: number): Promise<EncounterView[]> {
    return this.record.encounters(id);
  }

  @Roles(Role.DOCTOR)
  @Post('patients/:id/encounters')
  addEncounter(@Param('id', ParseIntPipe) id: number, @Body() dto: EncounterDto, @CurrentUser() user: RequestUser): Promise<EncounterView> {
    return this.record.addEncounter(id, dto, user);
  }

  @Roles(Role.DOCTOR, Role.ADMIN)
  @Patch('encounters/:id')
  updateEncounter(@Param('id', ParseIntPipe) id: number, @Body() dto: EncounterDto, @CurrentUser() user: RequestUser): Promise<EncounterView> {
    return this.record.updateEncounter(id, dto, user);
  }

  @Roles(Role.DOCTOR)
  @Get('patients/:id/visits')
  visits(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<PatientVisitOption[]> {
    return this.record.visits(id, user.id);
  }

  /** Cardiovascular, diabetes and pneumonia scores from the latest history entry (null if none). */
  @Roles(Role.DOCTOR)
  @Get('patients/:id/risk-assessment')
  risk(@Param('id', ParseIntPipe) id: number): Promise<RiskAssessmentView | null> {
    return this.record.riskAssessment(id);
  }

  @Roles(...READERS)
  @Get('doctor-notes')
  notes(@Query() q: DoctorNoteQueryDto, @CurrentUser() user: RequestUser): Promise<Paginated<DoctorNoteView>> {
    return this.record.notes(q, user);
  }

  @Roles(Role.DOCTOR)
  @Post('doctor-notes')
  addNote(@Body() dto: CreateDoctorNoteDto, @CurrentUser() user: RequestUser): Promise<DoctorNoteView> {
    return this.record.addNote(dto, user);
  }
}
