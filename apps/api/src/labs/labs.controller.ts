import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  Role,
  type ClinicalActivityRow,
  type LabOrderView,
  type Paginated,
  type PatientClinicalHistory,
  type PublicLabReportView,
  type ReferralView,
} from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { DateRangeDto } from '../dashboard/dashboard.dto';
import { addDays, localDate } from '../common/time';
import { ClinicalService } from './clinical.service';
import { CreateLabOrderDto, CreateReferralDto, LabOrderQueryDto, SubmitLabResultDto } from './labs.dto';
import { LabsService, MAX_REPORT_BYTES } from './labs.service';

const attachment = (res: Response, mime: string, name: string, inline = true) =>
  res.set({
    'Content-Type': mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\w.\- ]/g, '_')}"`,
    'Cache-Control': 'private, no-store',
  });

@ApiTags('Labs')
@ApiBearerAuth()
@Controller('lab-orders')
export class LabsController {
  constructor(private readonly labs: LabsService) {}

  /** Lab worklist, a doctor's "waiting for results" (mine=true&open=true), or a patient's tests. */
  @Get()
  list(@Query() q: LabOrderQueryDto, @CurrentUser() user: RequestUser): Promise<Paginated<LabOrderView>> {
    return this.labs.list(q, user);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<LabOrderView> {
    return this.labs.get(id);
  }

  @Roles(Role.DOCTOR)
  @Post()
  create(@Body() dto: CreateLabOrderDto, @CurrentUser() user: RequestUser): Promise<LabOrderView> {
    return this.labs.create(dto, user);
  }

  @Roles(Role.LAB_TECH, Role.ADMIN)
  @Post(':id/claim')
  @HttpCode(HttpStatus.OK)
  claim(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<LabOrderView> {
    return this.labs.claim(id, user);
  }

  @Roles(Role.LAB_TECH, Role.ADMIN)
  @Post(':id/collect-sample')
  @HttpCode(HttpStatus.OK)
  collect(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<LabOrderView> {
    return this.labs.collectSample(id, user);
  }

  @Roles(Role.LAB_TECH, Role.ADMIN)
  @Post(':id/result')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_REPORT_BYTES, files: 1 } }))
  submit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitLabResultDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: RequestUser,
  ): Promise<LabOrderView> {
    return this.labs.submitResult(id, dto, file, user);
  }

  @Roles(Role.DOCTOR, Role.ADMIN)
  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  review(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<LabOrderView> {
    return this.labs.review(id, user);
  }

  @Roles(Role.DOCTOR, Role.LAB_TECH, Role.ADMIN)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<LabOrderView> {
    return this.labs.cancel(id, user);
  }

  @Get(':id/file')
  async file(@Param('id', ParseIntPipe) id: number, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const f = await this.labs.file(id);
    attachment(res, f.mime, f.name);
    return new StreamableFile(f.stream);
  }
}

@ApiTags('Clinical record')
@ApiBearerAuth()
@Controller()
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @Roles(Role.DOCTOR)
  @Post('referrals')
  refer(@Body() dto: CreateReferralDto, @CurrentUser() user: RequestUser): Promise<ReferralView> {
    return this.clinical.refer(dto, user);
  }

  /** Every test, referral and prescription for a patient. */
  @Roles(Role.DOCTOR, Role.NURSE, Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST)
  @Get('patients/:id/clinical')
  history(@Param('id', ParseIntPipe) id: number): Promise<PatientClinicalHistory> {
    return this.clinical.history(id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('dashboard/clinical-activity')
  activity(@Query() q: DateRangeDto): Promise<ClinicalActivityRow[]> {
    const to = q.to ?? localDate();
    return this.clinical.activity(q.from ?? addDays(to, -29), to);
  }
}

/** The link sent to the patient on WhatsApp. Unguessable token, no login. */
@ApiTags('Public')
@Public()
@SkipThrottle()
@Controller('public/reports')
export class PublicReportsController {
  constructor(private readonly labs: LabsService) {}

  @Get(':token')
  report(@Param('token') token: string): Promise<PublicLabReportView> {
    return this.labs.publicReport(token);
  }

  @Get(':token/file')
  async file(@Param('token') token: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const f = await this.labs.publicFile(token);
    attachment(res, f.mime, f.name);
    return new StreamableFile(f.stream);
  }
}
