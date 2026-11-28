// 募集の締め：提出期限と確認依頼の2回，返信を書いてからシフトを作り，日付名のシートの「シフト」の列に書く．
// - 1回目（提出期限の時台）: 期限までの返信を書いてシフトを作る．メンバーには送らない．
// - 2回目（確認依頼の時台）: 1回目の後に届いた訂正や遅れた提出を書き，新しい返信があればシフトを作り直す．
//   「シフト自動送信」がオンならメンバーに送り，オフならシフト担当に確認を求める．
// 1回目と2回目は毎時の処理（trigger/hourly.ts）から呼ぶ．「PCSD」メニューの「シフトを作り直す」は，
// 時刻にかかわらずシフトを作り直す．

import { formatDate, nextWeekdayHour, submissionDeadline } from "../lib/date";
import { errorMessage } from "../lib/error";
import { parseTimeRanges, type TimeRange } from "../lib/timeRange";
import { writeRepliesUntil } from "../reply/collector";
import {
  dateSheetName,
  deleteExpiredDateSheets,
  hasShiftPlan,
  readDateSheet,
  writeShiftColumn,
} from "../sheets/dateSheet";
import { readMembers } from "../sheets/members";
import { readScheduleSettings, readShiftAutoSend } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail } from "../sheets/timeLine";
import { type Member, type PlanDay, planShifts } from "./plan";
import { sendConfirmMail, sendShiftSchedule } from "./scheduleMail";

// 日付名のシートから，メンバーと日ごとの営業時間・提出を読み，シフトを作って「シフト」の列に書く．
// 「シフト」の列に値があれば置き換える．
function writeShiftPlan(sheet: GoogleAppsScript.Spreadsheet.Sheet, marginMinutes: number): void {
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

  const column = writeShiftColumn(sheet, planShifts(members, days, marginMinutes));
  console.log(`シート ${sheet.getName()} の ${column} 列目にシフトを書きました。`);
}

// a と b が同じ日の同じ時台なら true を返す．
function isSameHour(a: Date, b: Date): boolean {
  return formatDate(a, "yyyyMMddHH") === formatDate(b, "yyyyMMddHH");
}

// 締めの2回目：1回目の後に届いた返信を書き，新しい返信があったか「シフト」の列が空なら作り直す．
// その後，自動送信がオンでまだ送っていなければ送り，オフならシフト担当に確認を求める．
function confirmShiftPlan(
  latest: LatestSentMail,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  now: Date,
  marginMinutes: number,
): void {
  const written = writeRepliesUntil(latest, now);
  if (written > 0 || !hasShiftPlan(sheet)) {
    writeShiftPlan(sheet, marginMinutes);
  } else {
    console.log("提出期限の後に新しい返信がないので，シフトは作り直しません。");
  }

  if (readShiftAutoSend()) {
    if (latest.shiftSentAt) {
      console.log("この募集のシフトはもう送っているので，送りません。");
    } else {
      sendShiftSchedule(latest);
    }
  } else {
    console.log("シフト自動送信がオフなので，シフトは送らずにシフト担当に確認を求めます。");
    sendConfirmMail(latest);
  }
}

// 毎時の処理から呼ぶ．今が締めの1回目か2回目の時台なら締めて true を返し，どちらでもなければ false を返す．
// 毎時の処理は，true のときに返信の集計とカレンダーの反映を次の実行に回す．
export function closeShiftRequest(): boolean {
  const now = new Date();
  const settings = readScheduleSettings();
  const latest = findLatestSentMail();
  const deadline = submissionDeadline(latest.sentAt, settings.deadline);
  const confirmAt = nextWeekdayHour(deadline, settings.confirm.weekday, settings.confirm.hour);
  const sheet = getSheet(dateSheetName(latest.sentAt));

  if (isSameHour(now, deadline)) {
    // 毎時の集計が最後に動いた後から提出期限までに届いた返信を，シフトを作る前に書く．
    writeRepliesUntil(latest, deadline);
    writeShiftPlan(sheet, settings.marginMinutes);
    // シートが増え続けないよう，「シートを残す期間」より古い日付名のシートを削除する．今の募集のシートは残す．
    deleteExpiredDateSheets(now, sheet.getName(), settings.keepMonths);
    return true;
  }
  if (isSameHour(now, confirmAt)) {
    confirmShiftPlan(latest, sheet, now, settings.marginMinutes);
    return true;
  }
  console.log("今は締めの時台ではないので，シフトを作りません。");
  return false;
}

// 「PCSD」メニューの「シフトを作り直す」から呼ぶ．時刻にかかわらず，最新の募集の，その時点までの返信を
// 書いてからシフトを作り直す．「シフト」の列に値があれば，手で直した内容が消えるので確かめてから書く．
// 送るのは「シフトを送る」で行う．
export function remakeShiftPlanFromMenu(): void {
  const ui = SpreadsheetApp.getUi();
  try {
    const latest = findLatestSentMail();
    const sheet = getSheet(dateSheetName(latest.sentAt));
    if (hasShiftPlan(sheet)) {
      const answer = ui.alert(
        `シート ${sheet.getName()} の「シフト」の列を作り直すと，手で直した内容は消えます。作り直しますか？`,
        ui.ButtonSet.YES_NO,
      );
      if (answer !== ui.Button.YES) return;
    }
    writeRepliesUntil(latest, new Date());
    writeShiftPlan(sheet, readScheduleSettings().marginMinutes);
    ui.alert(
      `シート ${sheet.getName()} のシフトを作り直しました。送るときは「シフトを送る」を押します。`,
    );
  } catch (e) {
    ui.alert(`シフトを作り直せませんでした: ${errorMessage(e)}`);
  }
}
