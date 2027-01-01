import { Module, Controller, Get } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CONFIG, readConfig } from './config';
import { Database } from './database';
import { Public } from './security/policy';
import {
  RateGuard,
  SessionGuard,
  CsrfGuard,
  TenantGuard,
} from './security/guards';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { SessionService } from './auth/session.service';
import { OrganizationController } from './organizations/organization.controller';
import { OrganizationService } from './organizations/organization.service';
import { MemberService } from './organizations/member.service';
import { BusinessController } from './business/business.controller';
import { CatalogService } from './business/catalog.service';
import { InventoryService } from './business/inventory.service';
import { SalesController } from './sales/sales.controller';
import { SalesService } from './sales/sales.service';
import { HistoricalImportController } from './historical-import/historical-import.controller';
import { HistoricalImportService } from './historical-import/historical-import.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { DecisionSupportController } from './decision-support/decision-support.controller';
import { DecisionSupportService } from './decision-support/decision-support.service';

@Controller()
class HealthController {
  @Public() @Get('health') health() {
    return { status: 'ok' };
  }
}

@Module({
  controllers: [
    HealthController,
    AuthController,
    OrganizationController,
    BusinessController,
    SalesController,
    HistoricalImportController,
    DashboardController,
    DecisionSupportController,
  ],
  providers: [
    { provide: CONFIG, useFactory: () => readConfig() },
    Database,
    SessionService,
    AuthService,
    OrganizationService,
    MemberService,
    CatalogService,
    InventoryService,
    SalesService,
    HistoricalImportService,
    DashboardService,
    DecisionSupportService,
    RateGuard,
    SessionGuard,
    CsrfGuard,
    TenantGuard,
    ...[RateGuard, SessionGuard, CsrfGuard, TenantGuard].map((useExisting) => ({
      provide: APP_GUARD,
      useExisting,
    })),
  ],
})
export class AppModule {}
