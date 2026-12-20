import { BullModule } from '@nestjs/bullmq';
import { Module, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/app-throttler.guard';
import { LoggerModule } from 'nestjs-pino';
import { AdmissionsModule } from './admissions/admissions.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { RolesGuard } from './common/auth/roles.guard';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { ComplaintsModule } from './complaints/complaints.module';
import { AppConfigService } from './config/app-config.service';
import { AppConfigModule } from './config/config.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DepartmentsModule } from './departments/departments.module';
import { HealthModule } from './health/health.module';
import { redisOptionsFromUrl } from './jobs/redis';
import { MessagingModule } from './messaging/messaging.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OpdModule } from './opd/opd.module';
import { PatientsModule } from './patients/patients.module';
import { PrismaModule } from './prisma/prisma.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SchedulingModule } from './scheduling/scheduling.module';
import { SettingsModule } from './settings/settings.module';
import { UsersModule } from './users/users.module';
import { AssistantModule } from './assistant/assistant.module';
import { BillingModule } from './billing/billing.module';
import { ClaimsModule } from './claims/claims.module';
import { DirectoryModule } from './directory/directory.module';
import { FaultsModule } from './faults/faults.module';
import { FeedbackModule } from './feedback/feedback.module';
import { LabsModule } from './labs/labs.module';
import { ClinicalRecordModule } from './clinical-record/clinical-record.module';
import { ReportsModule } from './reports/reports.module';
import { PharmacyModule } from './pharmacy/pharmacy.module';
import { StorageModule } from './storage/storage.module';
import { VisitorsModule } from './visitors/visitors.module';

@Module({
  imports: [
    // ── infrastructure ──
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        // Express 5 / path-to-regexp v8 wildcard syntax.
        forRoutes: [{ path: '{*splat}', method: RequestMethod.ALL }],
        pinoHttp: {
          level: config.isProduction ? 'info' : 'debug',
          transport: config.isProduction ? undefined : { target: 'pino-pretty', options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' } },
          redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          autoLogging: { ignore: (req) => req.url?.startsWith('/api/health') ?? false },
        },
      }),
    }),
    PrismaModule,
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({ connection: redisOptionsFromUrl(config.get('REDIS_URL')) }),
    }),
    EventEmitterModule.forRoot({ wildcard: false, ignoreErrors: false }),
    ScheduleModule.forRoot(),
    // Generous per-IP budget: a whole hospital may share one public IP.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 1200 }]),

    // ── cross-cutting ──
    AuditModule,
    SettingsModule,
    RealtimeModule,
    NotificationsModule,
    MessagingModule,
    AuthModule,

    // ── features ──
    UsersModule,
    DepartmentsModule,
    SchedulingModule,
    PatientsModule,
    OpdModule,
    AdmissionsModule,
    ComplaintsModule,
    DashboardModule,
    HealthModule,
    // ── full platform (pain points 2–10) ──
    StorageModule,
    LabsModule,
    ClinicalRecordModule,
    ReportsModule,
    PharmacyModule,
    BillingModule,
    VisitorsModule,
    ClaimsModule,
    FaultsModule,
    DirectoryModule,
    FeedbackModule,
    AssistantModule,
  ],
  providers: [
    // Order matters: rate-limit, then authenticate, then authorise.
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
  ],
})
export class AppModule {}
