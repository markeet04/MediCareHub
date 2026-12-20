import { IsBoolean, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import type { CreateDepartmentRequest, UpdateDepartmentRequest } from '@hp/shared';
import { IsTimeOfDay, Trim } from '../common/validation';

export class CreateDepartmentDto implements CreateDepartmentRequest {
  @Trim()
  @IsString()
  @Length(2, 80)
  name: string;

  /** Short code shown on tokens and screens, e.g. "GYN". */
  @Trim()
  @IsString()
  @Length(2, 10)
  @Matches(/^[A-Za-z0-9]+$/, { message: 'code may only contain letters and digits' })
  code: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  block?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  floor?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  room?: string;

  /** Short landmark-based direction, e.g. "next to the pharmacy". */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 160)
  directions?: string;

  @IsOptional()
  @IsInt()
  headUserId?: number | null;

  /** Doctor who takes over patients with pending results when a consultant leaves. */
  @IsOptional()
  @IsInt()
  onDutyDoctorId?: number | null;

  /** HH:mm; send null for both to remove the visiting-hours restriction. */
  @IsOptional()
  @IsTimeOfDay()
  visitingStart?: string | null;

  @IsOptional()
  @IsTimeOfDay()
  visitingEnd?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxVisitorsPerPatient?: number;
}

export class SetOnDutyDto {
  /** Send null to clear. */
  @IsOptional()
  @IsInt()
  doctorId: number | null;
}

export class UpdateDepartmentDto implements UpdateDepartmentRequest {
  @IsOptional()
  @IsInt()
  onDutyDoctorId?: number | null;

  @IsOptional()
  @IsTimeOfDay()
  visitingStart?: string | null;

  @IsOptional()
  @IsTimeOfDay()
  visitingEnd?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxVisitorsPerPatient?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 80)
  name?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 10)
  @Matches(/^[A-Za-z0-9]+$/, { message: 'code may only contain letters and digits' })
  code?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  block?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  floor?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  room?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 160)
  directions?: string;

  @IsOptional()
  @IsInt()
  headUserId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
