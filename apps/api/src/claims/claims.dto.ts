import { IsBoolean, IsEnum, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import {
  ClaimStatus,
  type AddClaimDeadlineRequest,
  type ClaimQuery,
  type OpenClaimRequest,
  type UpdateClaimRequest,
} from '@hp/shared';
import { PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class OpenClaimDto implements OpenClaimRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 40)
  claimNumber?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;
}

export class UpdateClaimDto implements UpdateClaimRequest {
  @IsOptional()
  @IsEnum(ClaimStatus)
  status?: ClaimStatus;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 40)
  claimNumber?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number | null;
}

export class AddClaimDeadlineDto implements AddClaimDeadlineRequest {
  @Trim()
  @IsString()
  @Length(3, 160)
  title: string;

  @IsISO8601({ strict: true })
  dueAt: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  remindBeforeHours?: number;
}

export class ClaimQueryDto extends PageQueryDto implements ClaimQuery {
  @IsOptional()
  @IsEnum(ClaimStatus)
  status?: ClaimStatus;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  attention?: boolean;
}
