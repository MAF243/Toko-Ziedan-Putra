import { Controller, Get, Query, Req, SetMetadata } from '@nestjs/common';
import { Permission } from '../security/policy';
import { tenant, type AppRequest } from '../security/context';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto, SalesAnalyticsQueryDto } from './dashboard.dto';

@Controller('organizations/:orgId/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @Permission('store.read')
  @SetMetadata('businessQuery', true)
  summary(@Req() req: AppRequest, @Query() query: DashboardQueryDto) {
    return this.dashboard.getSummary(tenant(req), query);
  }

  @Get('sales-analytics')
  @Permission('decision-support.read')
  @SetMetadata('businessQuery', true)
  salesAnalytics(
    @Req() req: AppRequest,
    @Query() query: SalesAnalyticsQueryDto,
  ) {
    return this.dashboard.getSalesAnalytics(tenant(req), query);
  }
}
