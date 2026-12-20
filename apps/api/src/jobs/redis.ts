import type { RedisOptions } from 'ioredis';

/** Converts REDIS_URL into ioredis options (BullMQ needs maxRetriesPerRequest: null for workers). */
export function redisOptionsFromUrl(url: string): RedisOptions {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname && u.pathname !== '/' ? Number(u.pathname.slice(1)) : undefined,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

/** Queue names. */
export const Queues = {
  MESSAGES: 'messages',
  OPD_TIMERS: 'opd-timers',
  COMPLAINT_TIMERS: 'complaint-timers',
  CLAIM_TIMERS: 'claim-timers',
  FEEDBACK_TIMERS: 'feedback-timers',
  FAULT_TIMERS: 'fault-timers',
} as const;
