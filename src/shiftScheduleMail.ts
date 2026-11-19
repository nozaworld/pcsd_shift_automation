// 作ったシフトの送信：日付名のシートの「シフト」の列を，募集のスレッドへの返信として送る

import { formatMonthDayWithWeekday } from "./date";
import { errorMessage } from "./error";
import { readSettings } from "./settings";
import { getSheet } from "./sheet";
import { buildShiftScheduleMail } from "./shiftScheduleMailText";
import {
  findLatestSentMail,
  type LatestSentMail,
  recordShiftSentAt,
  sentSheetName,
} from "./timeLine";

// シフトの列の1行目の見出し
export const SHIFT_HEADER = "シフト";
// 日付名のシートで，日付とシフトが始まる行
const FIRST_DAY_ROW = 3;

// シートの1行目が「シフト」の列番号を返す．なければ null を返す
export function findShiftColumn(sheet: GoogleAppsScript.Spreadsheet.Sheet): number | null {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) return null;
  const header = sheet.getRange(1, 1, 1, lastColumn).getValues()[0] ?? [];
  const index = header.findIndex((cell) => String(cell).trim() === SHIFT_HEADER);
  return index === -1 ? null : index + 1;
}

// latest の募集の日付名のシートから「シフト」の列を読み，募集のスレッドへの返信として送る．
// 送った日時を timeLine シートに記録する．「シフト」の列がなければ例外を投げる
export function sendShiftSchedule(latest: LatestSentMail): void {
  const sheet = getSheet(sentSheetName(latest.sentAt));
  const column = findShiftColumn(sheet);
  if (column === null) {
    throw new Error(`シート ${sheet.getName()} に「${SHIFT_HEADER}」の列がありません。`);
  }
  const lastRow = sheet.getLastRow();
  if (lastRow < FIRST_DAY_ROW) {
    throw new Error(`シート ${sheet.getName()} に日付の行がありません。`);
  }
  const count = lastRow - FIRST_DAY_ROW + 1;
  const labels = sheet.getRange(FIRST_DAY_ROW, 1, count, 1).getValues();
  const shifts = sheet.getRange(FIRST_DAY_ROW, column, count, 1).getValues();
  const days = labels.map(([label], i) => ({
    // シートが日付として扱った値（Date）も「12/7(月)」の形にする
    label: label instanceof Date ? formatMonthDayWithWeekday(label) : String(label ?? "").trim(),
    shift: String(shifts[i]?.[0] ?? "").trim(),
  }));

  if (latest.threadId === "") {
    throw new Error(`timeLine シートの ${latest.row} 行目にスレッドIDがありません。`);
  }
  const first = GmailApp.getThreadById(latest.threadId)?.getMessages()[0];
  if (!first) {
    throw new Error(`スレッド ${latest.threadId} が見つかりません。`);
  }
  const { recipientEmail } = readSettings();
  // 自分が送ったメールに replyAll したときの宛先は資料に書かれていないので，
  // reply（To は送ったアカウント自身になる）に宛先のアドレスを Cc で足して送る
  first.reply(buildShiftScheduleMail(days), { cc: recipientEmail });
  console.log("シフトを送信しました。");
  recordShiftSentAt(latest.row, new Date());
}

// 「PCSD」メニューの「シフトを送る」から呼ぶ．最新の募集のシフトを，その時点の内容で送る
export function sendShiftScheduleFromMenu(): void {
  const ui = SpreadsheetApp.getUi();
  try {
    const latest = findLatestSentMail();
    const sheet = getSheet(sentSheetName(latest.sentAt));
    if (findShiftColumn(sheet) === null) {
      ui.alert(`シート ${sheet.getName()} に「${SHIFT_HEADER}」の列がないので，送りません。`);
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
