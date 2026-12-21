const DAY_MS = 24 * 60 * 60 * 1000;

/** The day this many working days after, skipping Saturdays and Sundays, at the same hour. */
export function workingDaysAfter(start: Date, days: number): Date {
  let day = new Date(start);
  let left = days;
  while (left > 0) {
    day = new Date(day.getTime() + DAY_MS);
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return day;
}
