import { addMinutes } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

export const SLOT_STEP = 30;
export const DAY_MINUTES = 24 * 60;

export function ymdInZone(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, 'yyyy-MM-dd');
}

export function localMinutes(date: Date, timeZone: string): number {
  const hh = Number(formatInTimeZone(date, timeZone, 'HH'));
  const mm = Number(formatInTimeZone(date, timeZone, 'mm'));
  return hh * 60 + mm;
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function zonedLocalToUtc(ymd: string, minutesFromMidnight: number, timeZone: string): Date {
  if (minutesFromMidnight >= DAY_MINUTES) {
    return fromZonedTime(`${addDaysYmd(ymd, 1)}T00:00:00`, timeZone);
  }
  const hh = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
  const mm = String(minutesFromMidnight % 60).padStart(2, '0');
  return fromZonedTime(`${ymd}T${hh}:${mm}:00`, timeZone);
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function bookableStarts(busy: Array<{ start: number; end: number }>, durationMinutes: number): number[] {
  if (durationMinutes <= 0 || durationMinutes > DAY_MINUTES) return [];
  const starts: number[] = [];
  for (let t = 0; t + durationMinutes <= DAY_MINUTES; t += SLOT_STEP) {
    const busyHit = busy.some((iv) => overlaps(t, t + durationMinutes, iv.start, iv.end));
    if (!busyHit) starts.push(t);
  }
  return starts;
}

export function addMinutesUtc(date: Date, minutes: number): Date {
  return addMinutes(date, minutes);
}

/** Validate civil dates before use in timezone conversion (ISO validators alone allow datetimes). */
export function validYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function inclusiveDayCount(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000) + 1;
}
