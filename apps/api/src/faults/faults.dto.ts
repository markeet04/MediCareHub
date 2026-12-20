import { IsBoolean, IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { FaultCategory, FaultStatus, type FaultQuery, type FixFaultRequest, type SubmitFaultRequest } from '@hp/shared';
import { IsPhone, PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class SubmitFaultDto implements SubmitFaultRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Matches(/^[a-z0-9-]{4,40}$/)
  qrCode?: string;

  @IsEnum(FaultCategory)
  category: FaultCategory;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 1000)
  description?: string;

  /** Optional — to be told when it is fixed. */
  @IsOptional()
  @IsPhone()
  phone?: string;
}

export class FaultQueryDto extends PageQueryDto implements FaultQuery {
  @IsOptional()
  @IsEnum(FaultStatus)
  status?: FaultStatus;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  open?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  overdue?: boolean;
}

export class FixFaultDto implements FixFaultRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 500)
  note?: string;
}
