import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import { Role, type MedicineView, type Paginated, type PrescriptionView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreatePrescriptionDto, DispenseDto, MedicineQueryDto, PrescriptionQueryDto, StockChangeDto, UpsertMedicineDto } from './pharmacy.dto';
import { PharmacyService } from './pharmacy.service';

class UpdateMedicineDto extends PartialType(UpsertMedicineDto) {}

@ApiTags('Pharmacy')
@ApiBearerAuth()
@Controller()
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  /** Doctors see live stock while prescribing. */
  @Roles(Role.DOCTOR, Role.PHARMACIST, Role.NURSE, Role.ADMIN, Role.MANAGER)
  @Get('medicines')
  medicines(@Query() q: MedicineQueryDto): Promise<MedicineView[]> {
    return this.pharmacy.medicines(q);
  }

  @Roles(Role.DOCTOR, Role.PHARMACIST, Role.NURSE, Role.ADMIN)
  @Get('medicines/:id/alternatives')
  alternatives(@Param('id', ParseIntPipe) id: number): Promise<MedicineView[]> {
    return this.pharmacy.alternatives(id);
  }

  @Roles(Role.PHARMACIST, Role.ADMIN)
  @Post('medicines')
  create(@Body() dto: UpsertMedicineDto, @CurrentUser() user: RequestUser): Promise<MedicineView> {
    return this.pharmacy.createMedicine(dto, user);
  }

  @Roles(Role.PHARMACIST, Role.ADMIN)
  @Patch('medicines/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMedicineDto, @CurrentUser() user: RequestUser): Promise<MedicineView> {
    return this.pharmacy.updateMedicine(id, dto, user);
  }

  /** Restock (+) or adjust (−); every change is a stock movement on record. */
  @Roles(Role.PHARMACIST, Role.ADMIN)
  @Post('medicines/:id/stock')
  @HttpCode(HttpStatus.OK)
  stock(@Param('id', ParseIntPipe) id: number, @Body() dto: StockChangeDto, @CurrentUser() user: RequestUser): Promise<MedicineView> {
    return this.pharmacy.changeStock(id, dto, user);
  }

  @Roles(Role.DOCTOR)
  @Post('prescriptions')
  prescribe(@Body() dto: CreatePrescriptionDto, @CurrentUser() user: RequestUser): Promise<PrescriptionView> {
    return this.pharmacy.prescribe(dto, user);
  }

  @Roles(Role.PHARMACIST, Role.DOCTOR, Role.NURSE, Role.ADMIN, Role.MANAGER)
  @Get('prescriptions')
  prescriptions(@Query() q: PrescriptionQueryDto): Promise<Paginated<PrescriptionView>> {
    return this.pharmacy.prescriptions(q);
  }

  @Roles(Role.PHARMACIST, Role.ADMIN)
  @Post('prescriptions/:id/dispense')
  @HttpCode(HttpStatus.OK)
  dispense(@Param('id', ParseIntPipe) id: number, @Body() dto: DispenseDto, @CurrentUser() user: RequestUser): Promise<PrescriptionView> {
    return this.pharmacy.dispense(id, dto, user);
  }
}
