import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  Role,
  type ComplaintDetail,
  type ComplaintView,
  type Paginated,
  type PublicQrLocationView,
  type QrLocationView,
  type SubmitComplaintResponse,
} from '@hp/shared';
import { CurrentUser, Public, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import {
  AssignComplaintDto,
  ComplaintNoteDto,
  ComplaintQueryDto,
  CreateQrLocationDto,
  ResolveComplaintDto,
  StaffCreateComplaintDto,
  SubmitComplaintDto,
  UpdateQrLocationDto,
} from './complaints.dto';
import { ComplaintsService } from './complaints.service';
import { QrLocationsService } from './qr-locations.service';

/** The two-field form behind the QR codes in waiting areas and wards. No login. */
@ApiTags('Public')
@Public()
@Controller('public')
export class PublicComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get('qr/:code')
  location(@Param('code') code: string): Promise<PublicQrLocationView> {
    return this.complaints.publicLocation(code);
  }

  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  @Post('complaints')
  submit(@Body() dto: SubmitComplaintDto): Promise<SubmitComplaintResponse> {
    return this.complaints.submitPublic(dto);
  }
}

@ApiTags('Complaints')
@ApiBearerAuth()
@Controller('complaints')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get()
  list(@Query() q: ComplaintQueryDto, @CurrentUser() user: RequestUser): Promise<Paginated<ComplaintView>> {
    return this.complaints.list(q, user);
  }

  /** Complaints received by phone or in person, logged by staff. */
  @Roles(Role.ADMIN, Role.MANAGER, Role.RECEPTIONIST, Role.NURSE)
  @Post()
  create(@Body() dto: StaffCreateComplaintDto, @CurrentUser() user: RequestUser): Promise<ComplaintView> {
    return this.complaints.createByStaff(dto, user);
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<ComplaintDetail> {
    return this.complaints.detail(id, user);
  }

  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  assign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignComplaintDto, @CurrentUser() user: RequestUser): Promise<ComplaintView> {
    return this.complaints.assign(id, dto, user);
  }

  @Post(':id/notes')
  @HttpCode(HttpStatus.OK)
  note(@Param('id', ParseIntPipe) id: number, @Body() dto: ComplaintNoteDto, @CurrentUser() user: RequestUser): Promise<ComplaintView> {
    return this.complaints.addNote(id, dto.note, user);
  }

  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  start(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<ComplaintView> {
    return this.complaints.start(id, user);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('id', ParseIntPipe) id: number, @Body() dto: ResolveComplaintDto, @CurrentUser() user: RequestUser): Promise<ComplaintView> {
    return this.complaints.resolve(id, dto.resolution, user);
  }
}

@ApiTags('QR locations')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('qr-locations')
export class QrLocationsController {
  constructor(private readonly qr: QrLocationsService) {}

  @Get()
  list(): Promise<QrLocationView[]> {
    return this.qr.list();
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateQrLocationDto, @CurrentUser() user: RequestUser): Promise<QrLocationView> {
    return this.qr.create(dto, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateQrLocationDto, @CurrentUser() user: RequestUser): Promise<QrLocationView> {
    return this.qr.update(id, dto, user);
  }
}
