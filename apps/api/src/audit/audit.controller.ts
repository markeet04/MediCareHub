import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type AuditLogView, type Paginated } from '@hp/shared';
import { Roles } from '../common/auth/decorators';
import { AuditQueryDto } from './audit.dto';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() q: AuditQueryDto): Promise<Paginated<AuditLogView>> {
    return this.audit.list(q);
  }
}
