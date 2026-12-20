import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import {
  GateDirection,
  type CreateVisitorPassRequest,
  type GateDecisionRequest,
  type GateEventQuery,
  type GateExceptionRequest,
  type GateScanRequest,
} from '@hp/shared';
import { IsCnic, IsPhone, PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class CreateVisitorPassDto implements CreateVisitorPassRequest {
  @Trim()
  @IsString()
  @Length(2, 100)
  visitorName: string;

  @IsPhone()
  visitorPhone: string;

  @IsOptional()
  @IsCnic()
  visitorCnic?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 40)
  relation?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14)
  validDays?: number;
}

export class GateScanDto implements GateScanRequest {
  /** The code printed under the QR (or read from it). */
  @Trim()
  @IsString()
  @Matches(/^[A-Za-z0-9]{6,16}$/, { message: 'Invalid pass code' })
  code: string;

  @IsEnum(GateDirection)
  direction: GateDirection;
}

export class GateExceptionDto implements GateExceptionRequest {
  @Trim()
  @IsString()
  @Length(3, 300)
  reason: string;
}

export class GateDecisionDto implements GateDecisionRequest {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 300)
  note?: string;
}

export class GateEventQueryDto extends PageQueryDto implements GateEventQuery {
  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  pending?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  exceptions?: boolean;
}
