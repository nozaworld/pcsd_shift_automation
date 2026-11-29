// 日付の計算と書式化．

import { toHalfWidth } from "./format";

export const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

// 曜日の書き方（「日」「日曜」「日曜日」）から，曜日の番号（日曜日が0）を返す．読めなければ null を返す．
export function parseWeekday(text: string): number | null {
  const match = toHalfWidth(text)
    .trim()
    .match(/^([日月火水木金土])(?:曜日?)?$/);
  // WEEKDAYS_JA の要素の型は曜日の文字の合併型で，indexOf に string を渡せないので，
  // 要素の型を string に広げた変数を通して探す．
  const weekdays: readonly string[] = WEEKDAYS_JA;
  return match ? weekdays.indexOf(match[1] ?? "") : null;
}

// after より後で最初の，曜日が weekday（日曜日が0）で時刻が hour:00 の日時を返す．
export function nextWeekdayHour(after: Date, weekday: number, hour: number): Date {
  for (let i = 0; i <= 7; i++) {
    const candidate = addDays(after, i);
    candidate.setHours(hour, 0, 0, 0);
    if (candidate.getDay() === weekday && candidate > after) return candidate;
  }
  // 8日のうちに必ず当てはまる日時があるので，ここには来ない．
  throw new Error(`曜日 ${weekday} の ${hour} 時が見つかりません。`);
}

// 依頼メールを sentAt に送った募集の提出期限（返信の受付の終わり）を返す．
// 送信の後で最初の，曜日と時が deadline（setting シートの「提出期限の曜日」「提出期限の時」）の日時である．
// メールに書く期限・返信の集計・募集の締めは，どれもこの関数で期限を求める．
export function submissionDeadline(
  sentAt: Date,
  deadline: { weekday: number; hour: number },
): Date {
  return nextWeekdayHour(sentAt, deadline.weekday, deadline.hour);
}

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
