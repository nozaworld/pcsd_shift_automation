// 作ったシフトの Google カレンダーへの登録．
// 日付名のシートの「シフト」の列を，setting シートの「カレンダーID」のカレンダーに，1人の1回の勤務を1件の予定にして書く．
// 予定に招待客は入れず，リマインダーも消すので，予定を書いても誰にも通知は届かない．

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

// GAS が作った予定に付けるタグ．このタグのある予定だけを消したり作り直したりする．
// 今ある予定を見分ける値なので，組織の名前（lib/organization.ts）を変えても変えない．
const EVENT_TAG_KEY = "pcsd";
const EVENT_TAG_VALUE = "shift";
// 「カレンダーを作る」で作るカレンダーの名前．
const CALENDAR_NAME = `${ORGANIZATION_SHORT_NAME} シフト`;
// 毎時の反映で読む募集の範囲（送信日から今日までの日数）．
// 送信日からこの日数より前に送った募集は，期間の最後の日が過ぎているので読まない．
const SYNC_WINDOW_DAYS = MAX_DAYS_FROM_SEND_TO_PERIOD_END;

// date の日の0:00から minutes 分後の日時を返す．
function atMinutes(date: Date, minutes: number): Date {
  const result = new Date(date);
  result.setHours(0, minutes, 0, 0);
  return result;
}

// date の0:00からの分を返す．予定の開始・終了の日時（GoogleAppsScript.Base.Date）も受け付ける．
function minutesOf(date: Pick<Date, "getHours" | "getMinutes">): number {
  return date.getHours() * 60 + date.getMinutes();
}

// 今日の0:00を返す．
function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// setting シートの「カレンダーID」のカレンダーを返す．
// ID が空か，ID のカレンダーが見つからなければ，ログに警告を残して null を返す．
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

// date の日の，GAS が作った予定を wanted に揃える．予定が一致していれば何もせず false を返し，
// 一致しなければその日の予定をすべて消して作り直し，true を返す．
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

// sentAt に送った募集の日付名のシートの「シフト」の列を，今日以降の日だけカレンダーに反映する．
// シートか「シフト」の列がなければ何もしない．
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
    // 過ぎた日の予定は変えない．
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

// シフトを送った直後に呼ぶ．sentAt に送った募集のシフトをカレンダーに登録する．
// メールの送信と記録は終わっているので，登録に失敗しても警告を残すだけにする．登録し直しは毎時の反映が行う．
export function registerShiftCalendar(sentAt: Date): void {
  try {
    const calendar = openShiftCalendar();
    if (calendar) syncSheet(calendar, sentAt, today());
  } catch (e) {
    console.warn(`シフトをカレンダーに登録できませんでした: ${errorMessage(e)}`);
  }
}

// 毎時のトリガーで動かす．シフトを送った募集のうち，期間が終わっていないものの「シフト」の列を，
// 今日以降の日だけカレンダーに反映する．手で直した日の予定は作り直される．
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

// 「PCSD」メニューの「カレンダーを作る」から呼ぶ．シフトを書くカレンダーを作り，ID を setting シートに書く．
// 「カレンダーID」に値があれば作らない．作るカレンダーは共有しないので，作っても誰にも通知は届かない．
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
