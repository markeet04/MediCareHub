import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { BLOOD_GROUPS, Gender, HealthCardType, type CreatePatientRequest, type PatientQuery, type UpdatePatientRequest } from '@hp/shared';
import { IsCnic, IsDateOnly, IsPhone, PageQueryDto, Trim } from '../common/validation';

export class CreatePatientDto implements CreatePatientRequest {
  @Trim()
  @IsString()
  @Length(2, 100)
  fullName: string;

  @IsPhone()
  phone: string;

  @IsOptional()
  @IsCnic()
  cnic?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsDateOnly()
  dateOfBirth?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsIn([...BLOOD_GROUPS, null])
  bloodGroup?: string | null;

  /** Patient agreed to receive WhatsApp messages (required by Meta policy before messaging). */
  @IsBoolean()
  whatsappOptIn: boolean;

  /** Asked at registration; eligibility is checked automatically when set. */
  @IsOptional()
  @IsEnum(HealthCardType)
  healthCard?: HealthCardType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 40)
  healthCardNumber?: string;
}

export class UpdatePatientDto implements UpdatePatientRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  fullName?: string;

  @IsOptional()
  @IsPhone()
  phone?: string;

  @IsOptional()
  @IsCnic()
  cnic?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsDateOnly()
  dateOfBirth?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsIn([...BLOOD_GROUPS, null])
  bloodGroup?: string | null;

  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @IsOptional()
  @IsEnum(HealthCardType)
  healthCard?: HealthCardType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 40)
  healthCardNumber?: string;
}

export class PatientQueryDto extends PageQueryDto implements PatientQuery {
  /** Name, phone (any format) or CNIC. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 100)
  search?: string;
}
