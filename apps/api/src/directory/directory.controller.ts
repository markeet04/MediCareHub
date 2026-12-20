import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type InfoTopicView, type ServiceItemView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { QueryBoolean } from '../common/validation';
import { UpsertInfoTopicDto, UpsertServiceDto } from './directory.dto';
import { DirectoryService } from './directory.service';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

class DirectoryQueryDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  search?: string;

  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  includeInactive?: boolean;
}

@ApiTags('Service directory')
@ApiBearerAuth()
@Controller()
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  /** Searchable directory for reception and phone operators (blood bank, dialysis, which doctor does what…). */
  @Get('services')
  services(@Query() q: DirectoryQueryDto): Promise<ServiceItemView[]> {
    return this.directory.services(q.search, q.includeInactive);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('services')
  createService(@Body() dto: UpsertServiceDto, @CurrentUser() user: RequestUser): Promise<ServiceItemView> {
    return this.directory.saveService(null, dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('services/:id')
  updateService(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertServiceDto, @CurrentUser() user: RequestUser): Promise<ServiceItemView> {
    return this.directory.saveService(id, dto, user);
  }

  @Get('info-topics')
  topics(@Query() q: DirectoryQueryDto): Promise<InfoTopicView[]> {
    return this.directory.topics(q.includeInactive);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('info-topics')
  createTopic(@Body() dto: UpsertInfoTopicDto, @CurrentUser() user: RequestUser): Promise<InfoTopicView> {
    return this.directory.saveTopic(null, dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('info-topics/:id')
  updateTopic(@Param('id', ParseIntPipe) id: number, @Body() dto: UpsertInfoTopicDto, @CurrentUser() user: RequestUser): Promise<InfoTopicView> {
    return this.directory.saveTopic(id, dto, user);
  }
}
