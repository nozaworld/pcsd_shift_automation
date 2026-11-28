// シフト提出依頼メール：基準日（今日の7日後）以降の最初の月曜日から平日10日分の営業時間を送り，
// シフトの提出を依頼する．

import { addDays, isSendWeek, isWeekend, mondayOnOrAfter, submissionDeadline } from "../lib/date";
import { errorMessage } from "../lib/error";
import { createDateSheet, dateSheetName } from "../sheets/dateSheet";
import { readScheduleSettings, readSettings } from "../sheets/settings";
import { hasSentMailOn, recordSentMail } from "../sheets/timeLine";
import { fetchIrregularLectureDays } from "./lectureCalendar";
import { buildShiftRequestMail, hasWorkDay } from "./requestMailText";
import { fetchShopSchedule, NO_SCHEDULE_INFO, scheduleKey } from "./shopSchedule";

// メールに載せる営業日の数．
const SHIFT_DAY_COUNT = 10;

// 基準日を実際の日付の何日後にするか．
const BASE_DATE_OFFSET_DAYS = 7;

// start から土日を飛ばして平日を count 日分並べる．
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

export function sendShiftRequestEmail(): void {
  // 設定値が足りなければ，ここで例外を投げてメールを送らずに止まる．
  const { recipientEmail, autoSend } = readSettings();
  const settings = readScheduleSettings();

  const now = new Date();
  // 募集の期間は，基準日以降で最初の月曜日から始まる．
  const periodStart = mondayOnOrAfter(addDays(now, BASE_DATE_OFFSET_DAYS));

  if (!isSendWeek(periodStart)) {
    console.log("今週はシフト提出依頼メール送信の週ではありません。スキップします。");
    return;
  }
  if (!autoSend) {
    console.log("シフト依頼自動送信がオフになっています。");
    return;
  }
  if (hasSentMailOn(now)) {
    console.log("今日はシフト提出依頼メールをもう送っているので，送りません。");
    return;
  }

  const dates = listWeekdays(periodStart, SHIFT_DAY_COUNT);
  const schedule = fetchShopSchedule(dates, settings.marginMinutes);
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

  // 受付の終わりと同じ計算で期限を求める．送る直前の時刻から求めるので，送った時刻から求める
  // 受付の終わりと一致する（送る間に期限の時刻をまたぐ場合を除く）．
  const { subject, body } = buildShiftRequestMail(
    shiftDays,
    irregularDays,
    submissionDeadline(now, settings.deadline),
  );

  try {
    // 下書きを作ってから送ると，送ったメールが返るので，検索せずにスレッドIDを取れる．
    // 送った直後に検索すると，メールがまだ検索結果に出ず，スレッドIDが空になることがある．
    const message = GmailApp.createDraft(recipientEmail, subject, body).send();
    console.log("シフト提出依頼メールを送信しました。");
    // GAS の型定義では getDate() が GAS 独自の Date 型なので，標準の Date に直す．
    const sentAt = new Date(message.getDate().getTime());

    recordSentMail({
      subject,
      // 送信者には，スクリプトを実行しているアカウント（トリガーを設定した人，実行者）を記録する．
      sender: Session.getEffectiveUser().getEmail(),
      recipient: recipientEmail,
      sentAt,
      threadId: message.getThread().getId(),
    });

    // 返信を集計する処理は，送信日時の日付からこのシートの名前を求めるので，同じ日付を使う．
    createDateSheet(
      dateSheetName(sentAt),
      shiftDays.map(({ date, shiftInfo }) => ({ date, hours: shiftInfo })),
    );
  } catch (e) {
    console.error(`メールの送信または記録に失敗しました: ${errorMessage(e)}`);
  }
}
