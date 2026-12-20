import { IsBoolean, IsInt, IsOptional, IsString, IsUrl, Length, Max, Min } from 'class-validator';
import type { UpdateSettingsRequest } from '@hp/shared';
import { Trim } from '../common/validation';

export class UpdateSettingsDto implements UpdateSettingsRequest {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 120)
  hospitalName?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 40)
  helpline?: string;

  /** Minutes after the scheduled start before booked patients are told the doctor is late. */
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  lateThresholdMinutes?: number;

  /** Minutes after the scheduled start at which a free reschedule is offered (if enabled). */
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(480)
  longDelayMinutes?: number;

  @IsOptional()
  @IsBoolean()
  offerFreeReschedule?: boolean;

  @IsOptional()
  @IsBoolean()
  collectFeeAfterArrival?: boolean;

  /** Patients this many places from the front get the "please come in" message. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  nearTurnThreshold?: number;

  /** Used for wait estimates until enough real consultations have been recorded. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  defaultConsultMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  complaintSlaHours?: number;

  /** Hours to fix a reported fault before it is escalated. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  faultSlaHours?: number;

  @IsOptional()
  @IsBoolean()
  feedbackEnabled?: boolean;

  /** Minutes after the consultation before asking for a rating. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  feedbackDelayMinutes?: number;

  @IsOptional()
  @Trim()
  @IsUrl({ require_protocol: true }, { message: 'googleReviewUrl must be a full https:// link' })
  googleReviewUrl?: string;
}
