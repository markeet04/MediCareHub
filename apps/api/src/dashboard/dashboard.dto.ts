import { IsOptional } from 'class-validator';
import type { DateRangeQuery } from '@hp/shared';
import { IsDateOnly } from '../common/validation';

export class DateRangeDto implements DateRangeQuery {
  /** Local date (YYYY-MM-DD), inclusive. Defaults to 29 days before `to`. */
  @IsOptional()
  @IsDateOnly()
  from?: string;

  /** Local date (YYYY-MM-DD), inclusive. Defaults to today. */
  @IsOptional()
  @IsDateOnly()
  to?: string;
}
