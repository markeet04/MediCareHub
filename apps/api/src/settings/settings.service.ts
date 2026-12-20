import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { SettingsView, UpdateSettingsRequest } from '@hp/shared';
import { AuditService } from '../audit/audit.service';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../prisma/prisma.service';

export type Settings = Omit<SettingsView, 'messagingProvider'>;

export const DEFAULT_SETTINGS: Settings = {
  hospitalName: 'City Hospital',
  helpline: '042-111-000-000',
  lateThresholdMinutes: 30,
  longDelayMinutes: 120,
  offerFreeReschedule: false,
  collectFeeAfterArrival: false,
  nearTurnThreshold: 3,
  defaultConsultMinutes: 8,
  complaintSlaHours: 48,
  faultSlaHours: 24,
  feedbackEnabled: true,
  feedbackDelayMinutes: 60,
  googleReviewUrl: 'https://g.page/r/your-hospital/review',
};

/** Cache lifetime; keeps multiple API instances eventually consistent without a pub/sub. */
const CACHE_MS = 15_000;

/** Management-controlled operating policies, stored as key/value rows. */
@Injectable()
export class SettingsService {
  private cache: { value: Settings; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<Settings> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const rows = await this.prisma.setting.findMany();
    const stored = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<Settings>;
    const value: Settings = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      if (stored[key] !== undefined && typeof stored[key] === typeof DEFAULT_SETTINGS[key]) {
        (value as Record<string, unknown>)[key] = stored[key];
      }
    }
    this.cache = { value, at: Date.now() };
    return value;
  }

  async view(): Promise<SettingsView> {
    return { ...(await this.get()), messagingProvider: this.config.get('MESSAGING_PROVIDER') };
  }

  async update(patch: UpdateSettingsRequest, actorId: number): Promise<SettingsView> {
    const entries = Object.entries(patch).filter(([k, v]) => v !== undefined && k in DEFAULT_SETTINGS);
    await this.prisma.$transaction(
      entries.map(([key, value]) =>
        this.prisma.setting.upsert({
          where: { key },
          create: { key, value: value as Prisma.InputJsonValue, updatedById: actorId },
          update: { value: value as Prisma.InputJsonValue, updatedById: actorId },
        }),
      ),
    );
    this.cache = null;
    await this.audit.log({ actorId, action: 'settings.updated', entityType: 'Setting', meta: Object.fromEntries(entries) });
    return this.view();
  }
}
