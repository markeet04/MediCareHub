import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import {
  BookingChannel,
  type CloseSessionRequest,
  type CollectFeeRequest,
  type IssueTokenRequest,
  type RescheduleTokenRequest,
  type SessionQuery,
  type UpcomingSessionsQuery,
} from '@hp/shared';
import { IsDateOnly, Trim } from '../common/validation';

export class SessionQueryDto implements SessionQuery {
  /** Local date (YYYY-MM-DD); defaults to today. */
  @IsOptional()
  @IsDateOnly()
  date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  doctorId?: number;
}

export class MySessionsQueryDto {
  @IsOptional()
  @IsDateOnly()
  date?: string;
}

export class CloseSessionDto implements CloseSessionRequest {
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class IssueTokenDto implements IssueTokenRequest {
  @IsInt()
  sessionId: number;

  @IsInt()
  patientId: number;

  @IsEnum(BookingChannel)
  channel: BookingChannel;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 200)
  reason?: string;
}

export class CollectFeeDto implements CollectFeeRequest {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  amount?: number;
}

export class RescheduleTokenDto implements RescheduleTokenRequest {
  @IsInt()
  sessionId: number;
}

export class UpcomingSessionsQueryDto implements UpcomingSessionsQuery {
  @Type(() => Number)
  @IsInt()
  doctorId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(14)
  days?: number;
}

export class TvQueryDto {
  @IsString()
  @Length(10, 100)
  key: string;
}
