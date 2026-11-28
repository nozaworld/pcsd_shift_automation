// 作ったシフトの送信：日付名のシートの「シフト」の列を，募集のスレッドへの返信として送る．
// 自動送信がオフのときは，送る前にシフト担当へ確認を求めるメールを送る．

import { errorMessage } from "../lib/error";
import { dateSheetName, hasShiftPlan, readShiftColumn } from "../sheets/dateSheet";
import { readShiftManagerAddresses } from "../sheets/members";
import { readSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail, recordShiftSentAt } from "../sheets/timeLine";
import { buildConfirmMail, buildShiftScheduleMail, findStaffGaps } from "./scheduleMailText";
import { registerShiftCalendar } from "./shiftCalendar";

// latest の募集のシフトについて，employeeID シートの「シフト担当」にチェックがある全員へ，
// 確認を求めるメールを1通で送る．チェックが0人か列がなければ，ログに警告を残すだけで送らない．
// 募集のスレッドに送ると，返信の集計が本文の破線の部分を提出として読むので，新しいスレッドで送る．
export function sendConfirmMail(latest: LatestSentMail): void {
  const addresses = readShiftManagerAddresses();
  if (addresses === null) {
    console.warn("employeeID シートに「シフト担当」の列がないので，確認のメールを送りません。");
    return;
  }
  if (addresses.length === 0) {
    console.warn("「シフト担当」にチェックがある人がいないので，確認のメールを送りません。");
    return;
  }
  const sheet = getSheet(dateSheetName(latest.sentAt));
  const days = readShiftColumn(sheet);
  if (days === null || !hasShiftPlan(sheet)) {
    throw new Error(`シート ${sheet.getName()} の「シフト」の列にシフトがありません。`);
  }
  // URL の末尾に #gid= とシートの番号を付けると，開いたときに日付名のシートが表示される．
  const url = `${SpreadsheetApp.getActiveSpreadsheet().getUrl()}#gid=${sheet.getSheetId()}`;
  const { subject, body } = buildConfirmMail(days, url);
  GmailApp.sendEmail(addresses.join(","), subject, body);
  console.log(`シフト担当（${addresses.length} 人）に確認のメールを送りました。`);
}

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
