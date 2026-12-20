import { HOSPITAL_TIME_ZONE } from '@hp/shared';

export { formatPhone, maskPhone } from '@hp/shared';

const time = new Intl.DateTimeFormat('en-GB', { timeZone: HOSPITAL_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true });
const date = new Intl.DateTimeFormat('en-GB', { timeZone: HOSPITAL_TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' });
const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: HOSPITAL_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const isoDate = new Intl.DateTimeFormat('en-CA', { timeZone: HOSPITAL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** "9:05 am" in hospital time. */
export const formatTime = (iso: string | null | undefined) => (iso ? time.format(new Date(iso)) : '—');
/** "Sat 17 Oct" in hospital time. */
export const formatDate = (iso: string | null | undefined) => (iso ? date.format(new Date(iso)) : '—');
/** "17 Oct, 9:05 am" in hospital time. */
export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : '—');

/** Today's `YYYY-MM-DD` in hospital time. */
export const todayLocal = () => isoDate.format(new Date());

/** `YYYY-MM-DD` → "Sat 17 Oct" (date-only values are calendar dates, not instants). */
export const formatLocalDate = (ymd: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T00:00:00Z`));

export const addDaysLocal = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** "12 min", "1 h 5 min". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes == null) return '—';
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const diff = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (diff < 1) return 'just now';
  if (diff < 60) return `${diff} min ago`;
  const h = Math.round(diff / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** "in 3 h" / "2 h overdue" relative to a deadline. */
export function dueIn(iso: string, now = Date.now()): { text: string; overdue: boolean } {
  const diff = Math.round((new Date(iso).getTime() - now) / 60_000);
  const abs = Math.abs(diff);
  const text = abs < 60 ? `${abs} min` : abs < 1440 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
  return diff >= 0 ? { text: `due in ${text}`, overdue: false } : { text: `${text} overdue`, overdue: true };
}

const longDate = new Intl.DateTimeFormat('en-US', { timeZone: HOSPITAL_TIME_ZONE, month: 'short', day: '2-digit', year: 'numeric' });
/** "Oct 18, 2026" — the Blazor app's "MMM dd, yyyy", for records that span years. */
export const formatLongDate = (iso: string | null | undefined) => (iso ? longDate.format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)) : '—');
