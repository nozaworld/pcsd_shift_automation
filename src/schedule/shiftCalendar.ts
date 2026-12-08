import { addDays, dateOnOrAfter } from "../lib/date";
import { errorMessage } from "../lib/error";
import { ORGANIZATION_SHORT_NAME } from "../lib/organization";
import { MAX_DAYS_FROM_SEND_TO_PERIOD_END } from "../lib/period";
import { dateOfDateSheetName, dateSheetName, readShiftColumn } from "../sheets/dateSheet";
import { readCalendarId, writeCalendarId } from "../sheets/settings";
import { findSheet } from "../sheets/sheet";
import { findShiftSentMailDates } from "../sheets/timeLine";
import { type ShiftEvent, sameEvents, shiftEvents } from "./calendarText";

type Calendar = GoogleAppsScript.Calendar.Calendar;

const EVENT_TAG_KEY = "pcsd";
const EVENT_TAG_VALUE = "shift";
const CALENDAR_NAME = `${ORGANIZATION_SHORT_NAME} シフト`;
const SYNC_WINDOW_DAYS = MAX_DAYS_FROM_SEND_TO_PERIOD_END;

function atMinutes(date: Date, minutes: number): Date {
  const result = new Date(date);
  result.setHours(0, minutes, 0, 0);
  return result;
}

function minutesOf(date: Pick<Date, "getHours" | "getMinutes">): number {
  return date.getHours() * 60 + date.getMinutes();
}

function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function openShiftCalendar(): Calendar | null {
  const id = readCalendarId();
  if (id === "") {
    console.warn("setting シートの「カレンダーID」が空なので，カレンダーに登録しません。");
    return null;
  }
  const calendar = CalendarApp.getCalendarById(id);
  if (!calendar) {
    console.warn(`カレンダー ${id} が見つからないので，カレンダーに登録しません。`);
    return null;
  }
  return calendar;
}

function syncDay(calendar: Calendar, date: Date, wanted: readonly ShiftEvent[]): boolean {
  const existing = calendar
    .getEvents(date, addDays(date, 1))
    .filter((event) => event.getTag(EVENT_TAG_KEY) === EVENT_TAG_VALUE);
  const current = existing.map((event) => ({
    title: event.getTitle(),
    start: minutesOf(event.getStartTime()),
    end: minutesOf(event.getEndTime()),
  }));
  if (sameEvents(current, wanted)) return false;

  for (const event of existing) event.deleteEvent();
  for (const { title, start, end } of wanted) {
    const event = calendar.createEvent(title, atMinutes(date, start), atMinutes(date, end));
    event.setTag(EVENT_TAG_KEY, EVENT_TAG_VALUE);
    event.removeAllReminders();
  }
  return true;
}

function syncSheet(calendar: Calendar, sentAt: Date, from: Date): void {
  const name = dateSheetName(sentAt);
  const sheet = findSheet(name);
  if (!sheet) return;
  const days = readShiftColumn(sheet);
  if (days === null) return;
  const base = dateOfDateSheetName(name) ?? sentAt;

  for (const day of days) {
    const date = dateOnOrAfter(base, day.label);
    if (!date) {
      console.warn(
        `シート ${name} の日付「${day.label}」を読めないので，カレンダーに反映しません。`,
      );
      continue;
    }
    if (date < from) continue;
    let wanted = shiftEvents(day.hours, day.shift);
    if (wanted === null) {
      console.warn(
        `シート ${name} の ${day.label} のシフトを時間として読めないので，その日の予定を消します: ${day.shift}`,
      );
      wanted = [];
    }
    if (syncDay(calendar, date, wanted)) {
      console.log(`${day.label} の予定を ${wanted.length} 件にしました。`);
    }
  }
}

export function registerShiftCalendar(sentAt: Date): void {
  try {
    const calendar = openShiftCalendar();
    if (calendar) syncSheet(calendar, sentAt, today());
  } catch (e) {
    console.warn(`シフトをカレンダーに登録できませんでした: ${errorMessage(e)}`);
  }
}

export function syncShiftCalendar(): void {
  const calendar = openShiftCalendar();
  if (!calendar) return;
  const from = today();
  const oldest = addDays(from, -SYNC_WINDOW_DAYS);
  for (const sentAt of findShiftSentMailDates()) {
    if (sentAt < oldest) continue;
    try {
      syncSheet(calendar, sentAt, from);
    } catch (e) {
      console.error(
        `シート ${dateSheetName(sentAt)} をカレンダーに反映できませんでした: ${errorMessage(e)}`,
      );
    }
  }
}

export function createShiftCalendarFromMenu(): void {
  const ui = SpreadsheetApp.getUi();
  try {
    const id = readCalendarId();
    if (id !== "") {
      ui.alert(`setting シートの「カレンダーID」に値があるので，カレンダーを作りません: ${id}`);
      return;
    }
    const calendar = CalendarApp.createCalendar(CALENDAR_NAME);
    writeCalendarId(calendar.getId());
    ui.alert(`カレンダー「${CALENDAR_NAME}」を作り，ID を setting シートに書きました。`);
  } catch (e) {
    ui.alert(`カレンダーを作れませんでした: ${errorMessage(e)}`);
  }
}
