import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min, ValidateBy, ValidationOptions } from 'class-validator';
import { normalizeCnic, normalizePhone } from '@hp/shared';

/** Trims strings; turns empty strings into undefined so @IsOptional works for blank form fields. */
export const Trim = () =>
  Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  });

/** Normalises to E.164 and validates. Accepts Pakistani local formats. */
export function IsPhone(options?: ValidationOptions) {
  return applyDecorators(
    Transform(({ value }) => {
      if (typeof value !== 'string') return value;
      if (!value.trim()) return undefined;
      return normalizePhone(value) ?? value;
    }),
    ValidateBy(
      {
        name: 'isPhone',
        validator: {
          validate: (v: unknown) => typeof v === 'string' && /^\+[1-9]\d{9,14}$/.test(v),
          defaultMessage: () => 'must be a valid phone number, e.g. 0300-1234567',
        },
      },
      options,
    ),
  );
}

/** Normalises to `12345-1234567-1` and validates. */
export function IsCnic(options?: ValidationOptions) {
  return applyDecorators(
    Transform(({ value }) => {
      if (typeof value !== 'string') return value;
      if (!value.trim()) return undefined;
      return normalizeCnic(value) ?? value;
    }),
    ValidateBy(
      {
        name: 'isCnic',
        validator: {
          validate: (v: unknown) => typeof v === 'string' && /^\d{5}-\d{7}-\d$/.test(v),
          defaultMessage: () => 'must be a valid 13-digit CNIC, e.g. 35202-1234567-1',
        },
      },
      options,
    ),
  );
}

export const IsTimeOfDay = () =>
  Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: '$property must be a time in HH:mm format' });

export const IsDateOnly = (options?: ValidationOptions) =>
  Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must be a date in YYYY-MM-DD format', ...options });

/** Query-string boolean: "true"/"1" → true, "false"/"0" → false. */
export const QueryBoolean = () =>
  Transform(({ value }) => {
    if (value === undefined || value === '') return undefined;
    return value === true || value === 'true' || value === '1';
  });

export class PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 25;
}

export const paginate = (q: { page?: number; pageSize?: number }) => {
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 25;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};
