import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Role, type ReportView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { GenerateReportDto } from './reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  list(): Promise<ReportView[]> {
    return this.reports.list();
  }

  /** Builds the PDF now and keeps it in the report history. */
  @Post()
  generate(@Body() dto: GenerateReportDto, @CurrentUser() user: RequestUser): Promise<ReportView> {
    return this.reports.generate(dto, user);
  }

  @Get(':id/file')
  async file(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const { stream, name } = await this.reports.file(id, user);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${name}"`, 'Cache-Control': 'private, no-store' });
    return new StreamableFile(stream);
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<void> {
    return this.reports.remove(id, user);
  }
}
