import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type SettingsView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { UpdateSettingsDto } from './settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get(): Promise<SettingsView> {
    return this.settings.view();
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch()
  update(@Body() dto: UpdateSettingsDto, @CurrentUser() user: RequestUser): Promise<SettingsView> {
    return this.settings.update(dto, user.id);
  }
}
