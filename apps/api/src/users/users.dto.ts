import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Role, type CreateUserRequest, type DoctorProfileInput, type UpdateUserRequest, type UserQuery } from '@hp/shared';
import { IsPhone, QueryBoolean, Trim } from '../common/validation';

export class DoctorProfileDto implements DoctorProfileInput {
  @Trim()
  @IsString()
  @Length(2, 100)
  specialty: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 200)
  qualifications?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  consultationFee?: number;
}

export class UpdateDoctorProfileDto implements Partial<DoctorProfileInput> {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  specialty?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 200)
  qualifications?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  consultationFee?: number;
}

export class CreateUserDto implements CreateUserRequest {
  /** Lower-case letters, digits, dots, dashes and underscores. */
  @Trim()
  @IsString()
  @Length(3, 32)
  @Matches(/^[a-zA-Z0-9._-]+$/, { message: 'username may only contain letters, digits, ".", "_" and "-"' })
  username: string;

  @Trim()
  @IsString()
  @Length(2, 100)
  fullName: string;

  @IsOptional()
  @IsPhone()
  phone?: string;

  @IsEnum(Role)
  role: Role;

  @IsOptional()
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => DoctorProfileDto)
  doctorProfile?: DoctorProfileDto;
}

export class UpdateUserDto implements UpdateUserRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  fullName?: string;

  /** Send null to clear. */
  @IsOptional()
  @IsPhone()
  phone?: string | null;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  /** Send null to clear. */
  @IsOptional()
  @IsInt()
  departmentId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateDoctorProfileDto)
  doctorProfile?: UpdateDoctorProfileDto;
}

export class UserQueryDto implements UserQuery {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  includeInactive?: boolean;
}
