import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Length, Matches } from 'class-validator';
import {
  ComplaintStatus,
  QrLocationType,
  type AssignComplaintRequest,
  type ComplaintNoteRequest,
  type ComplaintQuery,
  type CreateQrLocationRequest,
  type ResolveComplaintRequest,
  type StaffCreateComplaintRequest,
  type SubmitComplaintRequest,
  type UpdateQrLocationRequest,
} from '@hp/shared';
import { IsPhone, PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class SubmitComplaintDto implements SubmitComplaintRequest {
  /** Code printed in the QR link; identifies where the complaint was made. */
  @IsOptional()
  @Trim()
  @IsString()
  @Matches(/^[a-z0-9-]{4,40}$/)
  qrCode?: string;

  /** What happened. */
  @Trim()
  @IsString()
  @Length(10, 2000, { message: 'Please describe what happened (at least 10 characters)' })
  description: string;

  /** Optional: to receive the ticket number and outcome on WhatsApp. */
  @IsOptional()
  @IsPhone()
  phone?: string;

  /** Optional: name of the staff member involved. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  staffNamed?: string;
}

export class StaffCreateComplaintDto extends SubmitComplaintDto implements StaffCreateComplaintRequest {
  @IsOptional()
  @IsInt()
  departmentId?: number;
}

export class ComplaintQueryDto extends PageQueryDto implements ComplaintQuery {
  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  open?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  assignedToMe?: boolean;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  overdue?: boolean;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 100)
  search?: string;
}

export class AssignComplaintDto implements AssignComplaintRequest {
  @IsOptional()
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @IsInt()
  assigneeId?: number;
}

export class ComplaintNoteDto implements ComplaintNoteRequest {
  @Trim()
  @IsString()
  @Length(2, 2000)
  note: string;
}

export class ResolveComplaintDto implements ResolveComplaintRequest {
  /** Sent to the complainant, so write it for them. */
  @Trim()
  @IsString()
  @Length(5, 1000)
  resolution: string;
}

export class CreateQrLocationDto implements CreateQrLocationRequest {
  @Trim()
  @IsString()
  @Length(2, 80)
  label: string;

  @IsEnum(QrLocationType)
  type: QrLocationType;

  @IsOptional()
  @IsInt()
  departmentId?: number | null;
}

export class UpdateQrLocationDto implements UpdateQrLocationRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 80)
  label?: string;

  @IsOptional()
  @IsEnum(QrLocationType)
  type?: QrLocationType;

  @IsOptional()
  @IsInt()
  departmentId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
