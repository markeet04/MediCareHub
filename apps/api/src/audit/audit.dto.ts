import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString } from 'class-validator';
import type { AuditQuery } from '@hp/shared';
import { PageQueryDto } from '../common/validation';

export class AuditQueryDto extends PageQueryDto implements AuditQuery {
  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  actorId?: number;
}
