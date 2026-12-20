import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import type { CreateScheduleRequest, ScheduleQuery, UpdateScheduleRequest } from '@hp/shared';
import { IsTimeOfDay, Trim } from '../common/validation';

export class CreateScheduleDto implements CreateScheduleRequest {
  @IsInt()
  doctorId: number;

  @IsInt()
  departmentId: number;

  /** 0 = Sunday … 6 = Saturday */
  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @IsTimeOfDay()
  startTime: string;

  @IsTimeOfDay()
  endTime: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  room?: string;
}

export class UpdateScheduleDto implements UpdateScheduleRequest {
  @IsOptional()
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number;

  @IsOptional()
  @IsTimeOfDay()
  startTime?: string;

  @IsOptional()
  @IsTimeOfDay()
  endTime?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  room?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ScheduleQueryDto implements ScheduleQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  doctorId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;
}

export class DoctorQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;
}
