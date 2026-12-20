import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { DIABETES_OPTIONS, ETHNICITY_OPTIONS, SMOKING_OPTIONS, type CreateDoctorNoteRequest, type DoctorNoteQuery, type EncounterInput } from '@hp/shared';
import { PageQueryDto, Trim } from '../common/validation';

const optionalNumber = (min: number, max: number) => [IsOptional(), IsNumber({ maxDecimalPlaces: 2 }), Min(min), Max(max)];
const apply = (...decorators: PropertyDecorator[]) => (target: object, key: string | symbol) => decorators.forEach((d) => d(target, key));
const Num = (min: number, max: number) => apply(...optionalNumber(min, max));
const Flag = () => apply(IsOptional(), IsBoolean());
const Text = (max: number) => apply(IsOptional(), Trim(), IsString(), MaxLength(max));

/** One medical-history entry — the fields of the Blazor app's PatientHistory, with plausible ranges. */
export class EncounterDto implements EncounterInput {
  @IsOptional()
  @IsISO8601()
  encounterAt?: string;

  @IsOptional()
  @IsInt()
  tokenId?: number | null;

  @Text(2000) symptoms?: string | null;
  @Text(4000) notes?: string | null;

  @Num(0.5, 400) weightKg?: number | null;
  @Num(30, 250) heightCm?: number | null;
  @IsOptional() @IsInt() @Min(20) @Max(250) pulseBpm?: number | null;

  @IsOptional()
  @Trim()
  @Matches(/^\d{2,3}\s*\/\s*\d{2,3}$/, { message: 'Blood pressure as systolic/diastolic, e.g. 120/80' })
  bloodPressure?: string | null;

  @Num(30, 45) temperatureC?: number | null;
  @IsOptional() @IsInt() @Min(4) @Max(80) respiratoryRate?: number | null;
  @Num(50, 100) oxygenSatPct?: number | null;

  @IsOptional() @IsIn([...ETHNICITY_OPTIONS, null]) ethnicity?: string | null;
  @IsOptional() @IsIn([...SMOKING_OPTIONS.map((o) => o.value), null]) smokingStatus?: string | null;
  @Num(1, 20) totalCholesterol?: number | null;
  @Num(0.2, 5) hdlCholesterol?: number | null;
  @IsOptional() @IsIn([...DIABETES_OPTIONS.map((o) => o.value), null]) diabetesType?: string | null;

  @Flag() familyCvdHistory?: boolean | null;
  @Flag() onBpMedication?: boolean | null;
  @Flag() onStatin?: boolean | null;
  @Num(30, 250) waistCm?: number | null;
  @Flag() physicalActivity?: boolean | null;
  @Flag() eatsVegetablesDaily?: boolean | null;
  @Flag() highBloodGlucoseHx?: boolean | null;
  @Flag() familyDiabetesHistory?: boolean | null;
  @Flag() confusion?: boolean | null;
  @Num(0.5, 80) bloodUreaMmolPerL?: number | null;
}

export class CreateDoctorNoteDto implements CreateDoctorNoteRequest {
  @IsInt()
  patientId: number;

  @IsOptional()
  @IsInt()
  tokenId?: number | null;

  @Trim()
  @IsString()
  @Length(2, 5000)
  text: string;
}

export class DoctorNoteQueryDto extends PageQueryDto implements DoctorNoteQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;
}

export class MyPatientsQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(80)
  search?: string;
}
