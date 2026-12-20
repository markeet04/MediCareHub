import { HOSPITAL_TIME_ZONE } from '@hp/shared';

/**
 * Time-zone helpers. Instants are stored in UTC (timestamptz); clinic schedules
 * and "dates" are expressed in the hospital's local time zone.
 */

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: HOSPITAL_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: HOSPITAL_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset of the hospital zone from UTC at the given instant, in minutes. */
function zoneOffsetMinutes(at: Date): number {
  const p = Object.fromEntries(partsFormatter.formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** `YYYY-MM-DD` of the given instant in the hospital zone. */
export function localDate(at: Date = new Date()): string {
  return dateFormatter.format(at);
}

/** UTC instant for a local date + minutes after local midnight. */
export function localDateTimeToUtc(date: string, minuteOfDay: number): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const naive = Date.UTC(y, m - 1, d, 0, minuteOfDay);
  let instant = naive - zoneOffsetMinutes(new Date(naive)) * 60_000;
  // Second pass corrects for offset changes (DST) between the guess and the result.
  instant = naive - zoneOffsetMinutes(new Date(instant)) * 60_000;
  return new Date(instant);
}

/** [start, end) UTC instants covering a local calendar date. */
export function localDayRange(date: string): { start: Date; end: Date } {
  return { start: localDateTimeToUtc(date, 0), end: localDateTimeToUtc(addDays(date, 1), 0) };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Prisma `@db.Date` columns are read/written as UTC-midnight Date objects. */
export const dateOnly = {
  toDb: (date: string): Date => new Date(`${date}T00:00:00Z`),
  fromDb: (value: Date): string => value.toISOString().slice(0, 10),
};

export function hhmmToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

export function minutesToHhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function minutesBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / 60_000;
}

const displayDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: HOSPITAL_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const displayTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: HOSPITAL_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "Fri 16 Oct" — for patient-facing messages. */
export const formatLocalDate = (at: Date): string => displayDate.format(at);
/** "9:00 am" — for patient-facing messages. */
export const formatLocalTime = (at: Date): string => displayTime.format(at);
