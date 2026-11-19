// 募集の締め：返信の受付が終わった月曜日に，残りの返信を書き終えてから，シフトを作って日付名のシートに書く．
// 月曜日9時台の毎週のトリガーで動かす．作ったシフトは送らない

import { formatDate } from "./date";
import { readMembers } from "./members";
import { getSheet } from "./sheet";
import {
  type Member,
  type PlanDay,
  parseTimeRanges,
  planShifts,
  type TimeRange,
} from "./shiftPlan";
import { replyDeadline } from "./shiftReply";
import { FIRST_MEMBER_COLUMN, FIRST_SHIFT_ROW, writeRepliesUntil } from "./shiftReplyCollector";
import { findLatestSentMail, sentSheetName } from "./timeLine";

// シフトの列の1行目の見出し
const SHIFT_HEADER = "シフト";
const HOURS_COLUMN = 2;

// シートの1行目が「シフト」の列番号を返す．なければ null を返す
function findShiftColumn(sheet: GoogleAppsScript.Spreadsheet.Sheet): number | null {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) return null;
  const header = sheet.getRange(1, 1, 1, lastColumn).getValues()[0] ?? [];
  const index = header.findIndex((cell) => String(cell).trim() === SHIFT_HEADER);
  return index === -1 ? null : index + 1;
}

// 日付名のシートから，メンバーと日ごとの営業時間・提出を読み，シフトを作って右端の列に書く
function writeShiftPlan(sheet: GoogleAppsScript.Spreadsheet.Sheet): void {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < FIRST_SHIFT_ROW) {
    throw new Error(`シート ${sheet.getName()} に日付の行がありません。`);
  }
  const values = sheet.getRange(1, 1, lastRow, Math.max(lastColumn, HOURS_COLUMN)).getValues();
  const [nameRow = [], addressRow = []] = values;
  const dayRows = values.slice(FIRST_SHIFT_ROW - 1);

  // 2行目にアドレスがある列を，返信を出したメンバーとする
  const roster = readMembers();
  const members: Member[] = [];
  for (let column = FIRST_MEMBER_COLUMN; column <= lastColumn; column++) {
    const address = String(addressRow[column - 1] ?? "")
      .trim()
      .toLowerCase();
    if (address === "") continue;
    const name = String(nameRow[column - 1] ?? "").trim();
    members.push({
      id: column,
      name: name !== "" ? name : address,
      isTrainee: roster.get(address)?.isTrainee ?? false,
    });
  }

  const days: PlanDay[] = dayRows.map((row) => {
    const availability = new Map<number, TimeRange[]>();
    for (const member of members) {
      // x・空欄・時間の形でない書き方は，出勤できない日として扱う
      const ranges = parseTimeRanges(String(row[member.id - 1] ?? ""));
      if (ranges) availability.set(member.id, ranges);
    }
    return { hours: String(row[HOURS_COLUMN - 1] ?? "").trim(), availability };
  });

  const shifts = planShifts(members, days);
  const column = lastColumn + 1;
  sheet.getRange(1, column).setValue(SHIFT_HEADER);
  sheet
    .getRange(FIRST_SHIFT_ROW, column, shifts.length, 1)
    .setValues(shifts.map((shift) => [shift]));
  console.log(`シート ${sheet.getName()} の ${column} 列目にシフトを書きました。`);
}

export function closeShiftRequest(): void {
  const now = new Date();
  const latest = findLatestSentMail();
  const deadline = replyDeadline(latest.sentAt);
  // 毎週動くが，シフトを作るのは最新の募集の受付が今日終わった週だけにする
  if (now < deadline || formatDate(now, "yyyyMMdd") !== formatDate(deadline, "yyyyMMdd")) {
    console.log("今日は返信の受付が終わる日ではないので，何もしません。");
    return;
  }
  const sheet = getSheet(sentSheetName(latest.sentAt));
  if (findShiftColumn(sheet) !== null) {
    console.log(`シート ${sheet.getName()} にはシフトの列がもうあるので，何もしません。`);
    return;
  }

  // 毎時の集計が最後に動いた後から受付の終わりまでに届いた返信を，シフトを作る前に書く
  writeRepliesUntil(latest, deadline);
  writeShiftPlan(sheet);
}
