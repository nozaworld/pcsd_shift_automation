// 募集の締め：返信の受付が終わった月曜日に，残りの返信を書き終えてから，シフトを作って日付名のシートに書く．
// 月曜日9時台の毎週のトリガーで動かす．setting シートの「シフト自動送信」がオンなら，作ったシフトを送る．

import { formatDate } from "../lib/date";
import { parseTimeRanges, type TimeRange } from "../lib/timeRange";
import { writeRepliesUntil } from "../reply/collector";
import { replyDeadline } from "../reply/replyText";
import {
  dateSheetName,
  deleteExpiredDateSheets,
  findShiftColumn,
  readDateSheet,
  writeShiftColumn,
} from "../sheets/dateSheet";
import { readMembers } from "../sheets/members";
import { readShiftAutoSend } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail } from "../sheets/timeLine";
import { type Member, type PlanDay, planShifts } from "./plan";
import { sendShiftSchedule } from "./scheduleMail";

// 日付名のシートから，メンバーと日ごとの営業時間・提出を読み，シフトを作って右端の列に書く．
function writeShiftPlan(sheet: GoogleAppsScript.Spreadsheet.Sheet): void {
  const { members: columns, days: rows } = readDateSheet(sheet);

  const roster = readMembers({ warnWithoutTraineeColumn: true });
  const members: Member[] = columns.map(({ column, name, address }) => ({
    id: column,
    // 苗字が分からない人は，アドレスで書く．
    name: name !== "" ? name : address,
    isTrainee: roster.get(address)?.isTrainee ?? false,
    isFirstYear: roster.get(address)?.isFirstYear ?? false,
  }));

  const days: PlanDay[] = rows.map((row) => {
    const availability = new Map<number, TimeRange[]>();
    for (const member of members) {
      // x・空欄・時間の形でない書き方は，出勤できない日として扱う．
      const ranges = parseTimeRanges(String(row.cell(member.id) ?? ""));
      if (ranges) availability.set(member.id, ranges);
    }
    return { hours: row.hours, availability };
  });

  const column = writeShiftColumn(sheet, planShifts(members, days));
  console.log(`シート ${sheet.getName()} の ${column} 列目にシフトを書きました。`);
}

export function closeShiftRequest(): void {
  const now = new Date();
  const latest = findLatestSentMail();
  const deadline = replyDeadline(latest.sentAt);
  // 毎週動くが，シフトを作るのは最新の募集の受付が今日終わった週だけにする．
  if (now < deadline || formatDate(now, "yyyyMMdd") !== formatDate(deadline, "yyyyMMdd")) {
    console.log("今日は返信の受付が終わる日ではないので，何もしません。");
    return;
  }
  const sheet = getSheet(dateSheetName(latest.sentAt));
  if (findShiftColumn(sheet) !== null) {
    console.log(`シート ${sheet.getName()} にはシフトの列がもうあるので，何もしません。`);
    return;
  }

  // 毎時の集計が最後に動いた後から受付の終わりまでに届いた返信を，シフトを作る前に書く．
  writeRepliesUntil(latest, deadline);
  writeShiftPlan(sheet);

  // 「シフト自動送信」にチェックがあり，まだ送っていなければ，作ったシフトをそのまま送る．
  if (!readShiftAutoSend()) {
    console.log("シフト自動送信がオフなので，シフトは送りません。");
  } else if (latest.shiftSentAt) {
    console.log("この募集のシフトはもう送っているので，送りません。");
  } else {
    sendShiftSchedule(latest);
  }

  // シートが増え続けないよう，4か月より古い日付名のシートを削除する．今の募集のシートは残す．
  deleteExpiredDateSheets(now, sheet.getName());
}
