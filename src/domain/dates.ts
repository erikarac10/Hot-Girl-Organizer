const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Persist calendar days in local time; UTC serialization can move a log to another day. */
export function dateKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function fromDateKey(key: string): Date | null {
  const match = DATE_PATTERN.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month, day);
  return dateKey(date) === key ? date : null;
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function dayNumber(date: Date): number {
  const utc = new Date(0);
  utc.setUTCHours(0, 0, 0, 0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  return utc.getTime() / DAY_MS;
}

/** Compare calendar dates rather than elapsed hours, including daylight-saving changes. */
export function daysBetween(later: Date, earlier: Date): number {
  return dayNumber(later) - dayNumber(earlier);
}

export function getMonthDays(year: number, month: number): Date[] {
  const first = new Date(0);
  first.setHours(12, 0, 0, 0);
  first.setFullYear(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const last = new Date(first);
  last.setMonth(last.getMonth() + 1, 0);
  const cellCount = Math.ceil((mondayOffset + last.getDate()) / 7) * 7;
  return Array.from({ length: cellCount }, (_, index) => addDays(first, index - mondayOffset));
}

export function consecutiveDays(dates: readonly string[], endingOn: string): number {
  let date = fromDateKey(endingOn);
  if (!date) return 0;
  const logged = new Set(dates);
  let count = 0;
  while (logged.has(dateKey(date))) {
    count += 1;
    date = addDays(date, -1);
  }
  return count;
}

export function previousMonthKey(today: Date): string | null {
  const previous = new Date(today);
  previous.setMonth(previous.getMonth() - 1);
  return previous.getDate() === today.getDate() ? dateKey(previous) : null;
}

export function previousYearKey(today: Date): string | null {
  const previous = new Date(today);
  previous.setFullYear(previous.getFullYear() - 1);
  return previous.getMonth() === today.getMonth() && previous.getDate() === today.getDate()
    ? dateKey(previous) : null;
}

export function timeAgo(key: string | undefined, today = new Date()): string {
  const date = key ? fromDateKey(key) : null;
  if (!date) return "Not logged yet";
  const days = daysBetween(today, date);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return days < 0 ? "Future date" : `${days} days ago`;
}
