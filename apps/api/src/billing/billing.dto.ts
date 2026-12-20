import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import {
  BillItemCategory,
  ProcedureType,
  type AddBillItemRequest,
  type CreateProcedureRequest,
  type SendPackageRequest,
  type UpsertPackageRequest,
} from '@hp/shared';
import { IsPhone, Trim } from '../common/validation';

export class CreateProcedureDto implements CreateProcedureRequest {
  @IsEnum(ProcedureType)
  type: ProcedureType;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 200)
  description?: string;

  @IsInt()
  consultantId: number;
}

export class AddBillItemDto implements AddBillItemRequest {
  @IsEnum(BillItemCategory)
  category: BillItemCategory;

  /** Required except for a consultant fee, whose line is generated from the procedure. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 200)
  description?: string;

  @IsInt()
  @Min(1)
  @Max(10_000)
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  unitPrice: number;

  /** Required for a consultant fee: the procedure whose consultant attendance was logged. */
  @IsOptional()
  @IsInt()
  procedureId?: number;
}

export class UpsertPackageDto implements UpsertPackageRequest {
  @Trim()
  @IsString()
  @Length(2, 120)
  name: string;

  @IsOptional()
  @IsInt()
  departmentId?: number | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  price: number;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @Length(1, 200, { each: true })
  inclusions: string[];

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @Length(1, 200, { each: true })
  exclusions: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SendPackageDto implements SendPackageRequest {
  @IsPhone()
  phone: string;

  @Trim()
  @IsString()
  @Length(2, 100)
  name: string;
}

export class PackageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;
}
