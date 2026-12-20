import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Length } from 'class-validator';
import { LabOrderStatus, type CreateLabOrderRequest, type CreateReferralRequest, type LabOrderQuery } from '@hp/shared';
import { PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class CreateLabOrderDto implements CreateLabOrderRequest {
  @IsInt()
  patientId: number;

  /** The OPD visit the test was ordered in. */
  @IsOptional()
  @IsInt()
  tokenId?: number;

  @IsOptional()
  @IsInt()
  admissionId?: number;

  @Trim()
  @IsString()
  @Length(2, 120)
  testName: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 500)
  notes?: string;
}

export class LabOrderQueryDto extends PageQueryDto implements LabOrderQuery {
  @IsOptional()
  @IsEnum(LabOrderStatus)
  status?: LabOrderStatus;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  mine?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  open?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  claimedByMe?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  unclaimed?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;
}

/** Multipart form: optional `file` (PDF/JPG/PNG) plus these fields. */
export class SubmitLabResultDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 4000)
  resultText?: string;
}

export class CreateReferralDto implements CreateReferralRequest {
  @IsInt()
  patientId: number;

  @IsOptional()
  @IsInt()
  tokenId?: number;

  @IsOptional()
  @IsInt()
  toDepartmentId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 120)
  externalFacility?: string;

  @Trim()
  @IsString()
  @Length(3, 500)
  reason: string;
}
