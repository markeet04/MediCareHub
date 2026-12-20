import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min, NotEquals, ValidateNested } from 'class-validator';
import {
  PrescriptionStatus,
  type CreatePrescriptionRequest,
  type DispenseRequest,
  type MedicineQuery,
  type PrescriptionItemInput,
  type PrescriptionQuery,
  type StockChangeRequest,
  type UpsertMedicineRequest,
} from '@hp/shared';
import { PageQueryDto, QueryBoolean, Trim } from '../common/validation';

export class UpsertMedicineDto implements UpsertMedicineRequest {
  @Trim()
  @IsString()
  @Length(2, 100)
  name: string;

  /** Generic name; medicines with the same generic are offered as alternatives. */
  @Trim()
  @IsString()
  @Length(2, 100)
  generic: string;

  @Trim()
  @IsString()
  @Length(2, 40)
  form: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40)
  strength?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  reorderLevel?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class MedicineQueryDto implements MedicineQuery {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 100)
  search?: string;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  lowStock?: boolean;
}

export class StockChangeDto implements StockChangeRequest {
  @IsInt()
  @NotEquals(0)
  @Min(-100_000)
  @Max(100_000)
  change: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 200)
  note?: string;
}

export class PrescriptionItemDto implements PrescriptionItemInput {
  @IsOptional()
  @IsInt()
  medicineId?: number;

  @Trim()
  @IsString()
  @Length(2, 100)
  medicineName: string;

  /** e.g. "1 tablet twice a day for 5 days" */
  @Trim()
  @IsString()
  @Length(1, 120)
  dose: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity: number;
}

export class CreatePrescriptionDto implements CreatePrescriptionRequest {
  @IsInt()
  patientId: number;

  @IsOptional()
  @IsInt()
  tokenId?: number;

  @IsOptional()
  @IsInt()
  admissionId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 500)
  notes?: string;

  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  items: PrescriptionItemDto[];
}

export class PrescriptionQueryDto extends PageQueryDto implements PrescriptionQuery {
  @IsOptional()
  @IsEnum(PrescriptionStatus)
  status?: PrescriptionStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;
}

export class DispenseItemDto {
  @IsInt()
  itemId: number;

  @IsInt()
  @Min(1)
  quantity: number;
}

export class DispenseDto implements DispenseRequest {
  @ValidateNested({ each: true })
  @Type(() => DispenseItemDto)
  @ArrayMinSize(1)
  items: DispenseItemDto[];
}
