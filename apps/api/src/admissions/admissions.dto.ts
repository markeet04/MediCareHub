import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Length, ValidateNested } from 'class-validator';
import {
  AdmissionStatus,
  AttendantUpdateType,
  type AdmissionQuery,
  type AttendantInput,
  type CreateAdmissionRequest,
  type SendAttendantUpdateRequest,
  type UpdateAdmissionRequest,
} from '@hp/shared';
import { IsPhone, Trim } from '../common/validation';

export class AttendantDto implements AttendantInput {
  @Trim()
  @IsString()
  @Length(2, 100)
  name: string;

  @IsPhone()
  phone: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 40)
  relation?: string;

  /** Attendant agreed to receive WhatsApp updates. */
  @IsBoolean()
  whatsappOptIn: boolean;
}

export class UpdateAttendantDto implements Partial<AttendantInput> {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @IsPhone()
  phone?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 40)
  relation?: string;

  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;
}

export class CreateAdmissionDto implements CreateAdmissionRequest {
  @IsInt()
  patientId: number;

  @IsInt()
  departmentId: number;

  @Trim()
  @IsString()
  @Length(1, 60)
  ward: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 20)
  bed?: string;

  @ValidateNested()
  @Type(() => AttendantDto)
  attendant: AttendantDto;
}

export class UpdateAdmissionDto implements UpdateAdmissionRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 60)
  ward?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 20)
  bed?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateAttendantDto)
  attendant?: UpdateAttendantDto;

  /** Selecting a package puts it on the bill; null removes it. */
  @IsOptional()
  @IsInt()
  packageId?: number | null;
}

export class SendAttendantUpdateDto implements SendAttendantUpdateRequest {
  @IsEnum(AttendantUpdateType)
  type: AttendantUpdateType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 300)
  detail?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 120)
  place?: string;
}

export class AdmissionQueryDto implements AdmissionQuery {
  @IsOptional()
  @IsEnum(AdmissionStatus)
  status?: AdmissionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 100)
  search?: string;
}
