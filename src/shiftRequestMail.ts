// シフト提出依頼メール：翌週月曜日から平日10日分の営業時間を送り，シフトの提出を依頼する

import {
  addDays,
  formatDate,
  formatMonthDayWithWeekday,
  isSendWeek,
  isWeekend,
  mondayOnOrAfter,
} from "./date";
import { errorMessage } from "./error";
import { normalizeCellText } from "./format";
import { fetchIrregularLectureDays } from "./lectureCalendar";
import { readSettings } from "./settings";
import { createSheet, writeColumn } from "./sheet";
import { buildShiftRequestMail, hasWorkDay, type ShiftDay } from "./shiftRequestMailText";
import { fetchShopSchedule, NO_SCHEDULE_INFO, scheduleKey } from "./shopSchedule";
import { recordSentMail } from "./timeLine";

// メールに載せる営業日の数
const SHIFT_DAY_COUNT = 10;

// 基準日を実際の日付の何日後にするか
const BASE_DATE_OFFSET_DAYS = 7;

// 提出期限を基準日の何日前にするか（実際の日付の2日後になる）
const DEADLINE_DAYS_BEFORE_BASE = 5;

// start から土日を飛ばして平日を count 日分並べる
function listWeekdays(start: Date, count: number): Date[] {
  const dates: Date[] = [];
  let current = new Date(start);
  while (dates.length < count) {
    if (!isWeekend(current)) {
      dates.push(current);
    }
    current = addDays(current, 1);
  }
  return dates;
}

// 日付名のシート（例: 「2026/11/19」）を作り，A 列に日付，B 列に営業時間を書く．
// このシートの C 列以降には，あとで返信を集計する処理が各メンバーのシフトを書く
function writeShiftSheet(sheetName: string, shiftDays: ShiftDay[]): void {
  createSheet(sheetName);
  const dates = ["日付", ...shiftDays.map(({ date }) => formatMonthDayWithWeekday(date))];
  const shifts = ["営業時間", ...shiftDays.map(({ shiftInfo }) => shiftInfo)];
  writeColumn(sheetName, 1, dates.map(normalizeCellText));
  writeColumn(sheetName, 2, shifts.map(normalizeCellText));
}

export function sendShiftRequestEmail(): void {
  // 設定値が足りなければ，ここで例外を投げてメールを送らずに止まる
  const { recipientEmail, autoSend } = readSettings();

  const today = new Date();
  const baseDate = addDays(today, BASE_DATE_OFFSET_DAYS);

  if (!isSendWeek(baseDate)) {
    console.log("今週はシフト提出依頼メール送信の週ではありません。スキップします。");
    return;
  }
  if (!autoSend) {
    console.log("自動送信がオフになっています。");
    return;
  }

  // 基準日以降で最初の月曜日から平日を並べる
  const dates = listWeekdays(mondayOnOrAfter(baseDate), SHIFT_DAY_COUNT);
  const schedule = fetchShopSchedule(dates);
  const shiftDays = dates.map((date) => ({
    date,
    shiftInfo: schedule[scheduleKey(date)] ?? NO_SCHEDULE_INFO,
  }));
  if (!hasWorkDay(shiftDays)) {
    console.log("出勤日がないため送信しません。");
    return;
  }

  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  const irregularDays = firstDate && lastDate ? fetchIrregularLectureDays(firstDate, lastDate) : [];

  const { subject, body } = buildShiftRequestMail(
    shiftDays,
    irregularDays,
    addDays(baseDate, -DEADLINE_DAYS_BEFORE_BASE),
  );

  try {
    GmailApp.sendEmail(recipientEmail, subject, body);
    console.log("シフト提出依頼メールを送信しました。");

    // 送ったメールのスレッドを検索して threadId を取得する
    const threads = GmailApp.search(`subject:"${subject}" to:${recipientEmail}`, 0, 1);

    recordSentMail({
      subject,
      // 送信者には，スクリプトを実行しているアカウント（トリガーの持ち主）を記録する
      sender: Session.getEffectiveUser().getEmail(),
      recipient: recipientEmail,
      // 送信日時には，元のコードと同じく実際の日時の7日後を記録する．
      // 日付名のシートの名前（実際の日付）と食い違うので，返信を集計する処理の移植と一緒に直す
      sentAt: addDays(new Date(), BASE_DATE_OFFSET_DAYS),
      threadId: threads[0]?.getId() ?? "",
    });

    writeShiftSheet(formatDate(today, "yyyy/MM/dd"), shiftDays);
  } catch (e) {
    console.error(`メールの送信または記録に失敗しました: ${errorMessage(e)}`);
  }
}
