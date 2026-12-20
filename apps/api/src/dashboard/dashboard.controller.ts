import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type ComplaintsReport, type DashboardOverview, type PunctualityRow, type WaitTimesReport } from '@hp/shared';
import { Roles } from '../common/auth/decorators';
import { DateRangeDto } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.MANAGER)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  overview(@Query() q: DateRangeDto): Promise<DashboardOverview> {
    return this.dashboard.overview(q);
  }

  @Get('punctuality')
  punctuality(@Query() q: DateRangeDto): Promise<PunctualityRow[]> {
    return this.dashboard.punctuality(q);
  }

  @Get('wait-times')
  waitTimes(@Query() q: DateRangeDto): Promise<WaitTimesReport> {
    return this.dashboard.waitTimes(q);
  }

  @Get('complaints')
  complaints(@Query() q: DateRangeDto): Promise<ComplaintsReport> {
    return this.dashboard.complaints(q);
  }
}
