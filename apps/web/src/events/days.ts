import { DATE_PATTERN } from '@orkult/contracts/event-rules';

const DAY_MS = 86_400_000;

/** A day as YYYY-MM-DD, counted in UTC so no clock change moves it. */
export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function msOf(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

export function addDays(day: string, days: number): string {
  return dayOf(msOf(day) + days * DAY_MS);
}

/** An event's "HH:MM" as a moment on the first day of 1970 in UTC, to be shown in each language's way. */
export function clockOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return Date.UTC(1970, 0, 1, hours, minutes);
}

/** Today in a time zone. */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

/** The Sunday that starts the week of a day, as the calendar of 2008 started it. */
export function weekOf(day: string): string {
  return addDays(day, -new Date(msOf(day)).getUTCDay());
}

/** A day typed in the address, when it is a real one. */
export function realDay(typed: string | undefined): string | undefined {
  if (!typed || !DATE_PATTERN.test(typed)) return undefined;
  const ms = msOf(typed);
  return Number.isNaN(ms) || dayOf(ms) !== typed ? undefined : typed;
}
