import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { ServiceCategory, type UpsertInfoTopicRequest, type UpsertServiceRequest } from '@hp/shared';
import { Trim } from '../common/validation';

export class UpsertServiceDto implements UpsertServiceRequest {
  @Trim()
  @IsString()
  @Length(2, 120)
  name: string;

  @IsEnum(ServiceCategory)
  category: ServiceCategory;

  @IsOptional()
  @IsInt()
  departmentId?: number | null;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 500)
  description?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 160)
  location?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 120)
  timings?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  fee?: number | null;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 40)
  phone?: string;

  /** Extra search words, e.g. "blood, donor, plasma". */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 200)
  keywords?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpsertInfoTopicDto implements UpsertInfoTopicRequest {
  /** Stable key used by the WhatsApp menu, e.g. "sehat-card". */
  @Trim()
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: 'key may only contain lower-case letters, digits and dashes' })
  key: string;

  @Trim()
  @IsString()
  @Length(2, 120)
  title: string;

  @Trim()
  @IsString()
  @Length(2, 3000)
  body: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
