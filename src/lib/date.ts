// 日付の計算と書式化．

import { toHalfWidth } from "./format";

const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"];

// 2週間に1回の送信周期の起点．この日を含む週から数えて偶数週目に送信する．
const SEND_CYCLE_ORIGIN = new Date(Date.UTC(2025, 6, 31, 0, 0, 0));

// date から days 日ずらした日付を新しく作って返す（date は変更しない）．
export function addDays(date: Date, days: number): Date {
  const newDate = new Date(date);
  newDate.setDate(newDate.getDate() + days);
  return newDate;
}

// date をスクリプトのタイムゾーンで pattern（Utilities.formatDate の書式）に書式化する．
export function formatDate(date: Date, pattern: string): string {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), pattern);
}

// date を「11/30(月)」の形にする．曜日は日本語で書く．
export function formatMonthDayWithWeekday(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}(${WEEKDAYS_JA[date.getDay()]})`;
}

// date が土曜日か日曜日なら true を返す．
export function isWeekend(date: Date): boolean {
  return date.getDay() === 0 || date.getDay() === 6;
}

// date の月から年度（4月始まり）を返す．
export function fiscalYearOf(date: Date): number {
  return date.getMonth() + 1 >= 4 ? date.getFullYear() : date.getFullYear() - 1;
}

// date 以降で最初の月曜日を返す．date が月曜日なら date と同じ日を返す．
export function mondayOnOrAfter(date: Date): Date {
  return addDays(date, (1 + 7 - date.getDay()) % 7);
}

// date が，送信周期の起点から数えて偶数週目にあたるかを返す．
// シフト提出依頼メールは2週間に1回送るため，偶数週目だけ送信する．
export function isSendWeek(date: Date): boolean {
  const diffDays = Math.floor(
    (date.getTime() - SEND_CYCLE_ORIGIN.getTime()) / (1000 * 60 * 60 * 24),
  );
  const passedWeeks = Math.floor(diffDays / 7);
  const result = passedWeeks % 2 === 0;

  console.log(
    `基準日: ${date.toLocaleDateString()}，経過日数: ${diffDays}日，経過週数: ${passedWeeks}週`,
  );
  console.log(`送信する週か（偶数週か）: ${result}`);

  return result;
}

// 月と日から，日付を引くときのキー（例: 「12/7」）を返す．
export function monthDayKey(month: number, day: number): string {
  return `${month}/${day}`;
}

// 日付の表記（例: 「12/7(月)」）から月と日を返す．
// シートが日付として扱った値（Date）も受け付ける．日付でない値なら null を返す．
function monthDayOf(value: unknown): { month: number; day: number } | null {
  if (value instanceof Date) {
    return { month: value.getMonth() + 1, day: value.getDate() };
  }
  const match = toHalfWidth(String(value ?? "")).match(/^\s*(\d{1,2})\/(\d{1,2})/);
  return match ? { month: Number(match[1]), day: Number(match[2]) } : null;
}

// 日付の表記（例: 「12/7(月)」）から，日付を引くときのキーを返す．
// シートが日付として扱った値（Date）も受け付ける．日付でない値なら null を返す．
export function monthDayKeyOf(value: unknown): string | null {
  const monthDay = monthDayOf(value);
  return monthDay ? monthDayKey(monthDay.month, monthDay.day) : null;
}

// 日付の表記（例: 「12/7(月)」）の月日のうち，base の日以降で最初の日の0:00を返す．
// 日付の表記には年がないので，base（募集を送った日）より前の月日は翌年の日とする．日付でない値なら null を返す．
export function dateOnOrAfter(base: Date, value: unknown): Date | null {
  const monthDay = monthDayOf(value);
  if (!monthDay) return null;
  const baseDay = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const date = new Date(base.getFullYear(), monthDay.month - 1, monthDay.day);
  if (date < baseDay) date.setFullYear(date.getFullYear() + 1);
  return date;
}
