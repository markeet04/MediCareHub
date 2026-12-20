import { Prisma } from '@prisma/client';

/**
 * Arrival delay of a clinic session (alias `cs`) in minutes. If the doctor never
 * checked in, the delay runs until the clinic's scheduled end (or now, if earlier).
 */
export const sessionDelayMinutesSql = Prisma.sql`
  GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(cs.arrived_at, LEAST(now(), cs.scheduled_end)) - cs.scheduled_start)) / 60)::float8`;
