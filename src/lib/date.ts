import { toHalfWidth } from "./format";

export const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

export function parseWeekday(text: string): number | null {
  const match = toHalfWidth(text)
    .trim()
    .match(/^([日月火水木金土])(?:曜日?)?$/);
  const weekdays: readonly string[] = WEEKDAYS_JA;
  return match ? weekdays.indexOf(match[1] ?? "") : null;
}

export function nextWeekdayHour(after: Date, weekday: number, hour: number): Date {
  for (let i = 0; i <= 7; i++) {
    const candidate = addDays(after, i);
    candidate.setHours(hour, 0, 0, 0);
    if (candidate.getDay() === weekday && candidate > after) return candidate;
  }
  throw new Error(`曜日 ${weekday} の ${hour} 時が見つかりません。`);
}

export function submissionDeadline(
  sentAt: Date,
  deadline: { weekday: number; hour: number },
): Date {
  return nextWeekdayHour(sentAt, deadline.weekday, deadline.hour);
}

export function addDays(date: Date, days: number): Date {
  const newDate = new Date(date);
  newDate.setDate(newDate.getDate() + days);
  return newDate;
}

export function formatDate(date: Date, pattern: string): string {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), pattern);
}

export function formatMonthDayWithWeekday(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}(${WEEKDAYS_JA[date.getDay()]})`;
}

export function isWeekend(date: Date): boolean {
  return date.getDay() === 0 || date.getDay() === 6;
}

export function fiscalYearOf(date: Date): number {
  return date.getMonth() + 1 >= 4 ? date.getFullYear() : date.getFullYear() - 1;
}

export function mondayOnOrAfter(date: Date): Date {
  return addDays(date, (1 + 7 - date.getDay()) % 7);
}

export function monthDayKey(month: number, day: number): string {
  return `${month}/${day}`;
}

function monthDayOf(value: unknown): { month: number; day: number } | null {
  if (value instanceof Date) {
    return { month: value.getMonth() + 1, day: value.getDate() };
  }
  const match = toHalfWidth(String(value ?? "")).match(/^\s*(\d{1,2})\/(\d{1,2})/);
  return match ? { month: Number(match[1]), day: Number(match[2]) } : null;
}

export function monthDayKeyOf(value: unknown): string | null {
  const monthDay = monthDayOf(value);
  return monthDay ? monthDayKey(monthDay.month, monthDay.day) : null;
}

export function dateOnOrAfter(base: Date, value: unknown): Date | null {
  const monthDay = monthDayOf(value);
  if (!monthDay) return null;
  const baseDay = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const date = new Date(base.getFullYear(), monthDay.month - 1, monthDay.day);
  if (date < baseDay) date.setFullYear(date.getFullYear() + 1);
  return date;
}
