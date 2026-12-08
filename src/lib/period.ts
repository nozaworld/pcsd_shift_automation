import { addDays, isWeekend, mondayOnOrAfter } from "./date";

const BASE_DATE_OFFSET_DAYS = 7;

const PERIOD_WEEKDAY_COUNT = 10;

export const WEEKDAYS_PER_WEEK = 5;

const MAX_DAYS_TO_MONDAY = 6;

const PERIOD_SPAN_DAYS =
  Math.floor((PERIOD_WEEKDAY_COUNT - 1) / WEEKDAYS_PER_WEEK) * 7 +
  ((PERIOD_WEEKDAY_COUNT - 1) % WEEKDAYS_PER_WEEK);

export const MAX_DAYS_FROM_SEND_TO_PERIOD_END =
  BASE_DATE_OFFSET_DAYS + MAX_DAYS_TO_MONDAY + PERIOD_SPAN_DAYS;

const SEND_CYCLE_ORIGIN = new Date(2025, 7, 4);

export function periodStartFor(sentAt: Date): Date {
  return mondayOnOrAfter(addDays(sentAt, BASE_DATE_OFFSET_DAYS));
}

export function periodDates(periodStart: Date): Date[] {
  const dates: Date[] = [];
  let current = new Date(periodStart);
  while (dates.length < PERIOD_WEEKDAY_COUNT) {
    if (!isWeekend(current)) {
      dates.push(current);
    }
    current = addDays(current, 1);
  }
  return dates;
}

export function isSendWeek(periodStart: Date): boolean {
  const day = new Date(periodStart.getFullYear(), periodStart.getMonth(), periodStart.getDate());
  const diffDays = Math.round(
    (day.getTime() - SEND_CYCLE_ORIGIN.getTime()) / (1000 * 60 * 60 * 24),
  );
  const passedWeeks = Math.floor(diffDays / 7);
  const result = passedWeeks % 2 === 0;

  console.log(
    `期間の始まり: ${day.toLocaleDateString()}，経過日数: ${diffDays}日，経過週数: ${passedWeeks}週`,
  );
  console.log(`送信する週か（偶数週か）: ${result}`);

  return result;
}
