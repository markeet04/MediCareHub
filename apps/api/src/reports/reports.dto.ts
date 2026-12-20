import { IsEnum, IsOptional } from 'class-validator';
import { ReportType, type GenerateReportRequest } from '@hp/shared';
import { IsDateOnly } from '../common/validation';

export class GenerateReportDto implements GenerateReportRequest {
  @IsEnum(ReportType)
  type: ReportType;

  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;
}
