// 作ったシフトの送信：日付名のシートの「シフト」の列を，募集のスレッドへの返信として送る．

import { errorMessage } from "../lib/error";
import { dateSheetName, hasShiftPlan, readShiftColumn } from "../sheets/dateSheet";
import { readSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail, recordShiftSentAt } from "../sheets/timeLine";
import { buildShiftScheduleMail, findStaffGaps } from "./scheduleMailText";
import { registerShiftCalendar } from "./shiftCalendar";

// latest の募集の日付名のシートから「シフト」の列を読み，募集のスレッドへの返信として送る．
// 送った日時を timeLine シートに記録する．「シフト」の列がなければ例外を投げる．
export function sendShiftSchedule(latest: LatestSentMail): void {
  const sheet = getSheet(dateSheetName(latest.sentAt));
  const days = readShiftColumn(sheet);
  if (days === null || !hasShiftPlan(sheet)) {
    throw new Error(`シート ${sheet.getName()} の「シフト」の列にシフトがありません。`);
  }

  if (latest.threadId === "") {
    throw new Error(`timeLine シートの ${latest.row} 行目にスレッドIDがありません。`);
  }
  const first = GmailApp.getThreadById(latest.threadId)?.getMessages()[0];
  if (!first) {
    throw new Error(`スレッド ${latest.threadId} が見つかりません。`);
  }
  // 空きを求められない日があっても，空きは補助の情報なので，警告だけ残して送る．
  const { unreadable } = findStaffGaps(days);
  if (unreadable.length > 0) {
    console.warn(
      `次の日はシフトを時間として読めないので，人のいない時間の記述に含めません: ${unreadable}`,
    );
  }
  const { recipientEmail } = readSettings();
  // 自分が送ったメールに replyAll したときの宛先は資料に書かれていないので，
  // reply（To は送ったアカウント自身になる）に宛先のアドレスを Cc で足して送る．
  first.reply(buildShiftScheduleMail(days), { cc: recipientEmail });
  console.log("シフトを送信しました。");
  recordShiftSentAt(latest.row, new Date());
  // 送った内容をカレンダーに登録する．登録に失敗しても送信は終わっているので，警告だけ残す．
  registerShiftCalendar(latest.sentAt);
}

// 「PCSD」メニューの「シフトを送る」から呼ぶ．最新の募集のシフトを，その時点の内容で送る．
export function sendShiftScheduleFromMenu(): void {
  const ui = SpreadsheetApp.getUi();
  try {
    const latest = findLatestSentMail();
    const sheet = getSheet(dateSheetName(latest.sentAt));
    if (!hasShiftPlan(sheet)) {
      ui.alert(`シート ${sheet.getName()} の「シフト」の列にシフトがないので，送りません。`);
      return;
    }
    if (latest.shiftSentAt) {
      const answer = ui.alert(
        "シフトはもう送っています。もう一度送りますか？",
        ui.ButtonSet.YES_NO,
      );
      if (answer !== ui.Button.YES) return;
    }
    sendShiftSchedule(latest);
    ui.alert(`シート ${sheet.getName()} のシフトを送りました。`);
  } catch (e) {
    ui.alert(`シフトを送れませんでした: ${errorMessage(e)}`);
  }
}
