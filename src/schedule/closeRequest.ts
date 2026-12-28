import { dateOnOrAfter, formatDate, nextWeekdayHour, submissionDeadline } from "../lib/date";
import { errorMessage } from "../lib/error";
import { parseTimeRanges, type TimeRange } from "../lib/timeRange";
import { writeRepliesUntil } from "../reply/collector";
import {
  dateSheetName,
  deleteDateSheets,
  findExpiredDateSheetNames,
  hasShiftPlan,
  readDateSheet,
  writeShiftColumn,
} from "../sheets/dateSheet";
import { readMembers } from "../sheets/members";
import { readScheduleSettings, readShiftAutoSend } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail } from "../sheets/timeLine";
import { carryOverTraining, finishTraining } from "../training/training";
import { type Member, type PlanDay, planShifts } from "./plan";
import { sendConfirmMail, sendShiftSchedule } from "./scheduleMail";

function writeShiftPlan(sheet: GoogleAppsScript.Spreadsheet.Sheet, marginMinutes: number): void {
  const { members: columns, days: rows } = readDateSheet(sheet);

  const roster = readMembers({ warnWithoutTraineeColumn: true });
  const members: Member[] = columns.map(({ column, name, address }) => ({
    id: column,
    name: name !== "" ? name : address,
    isTrainee: roster.get(address)?.isTrainee ?? false,
    isFirstYear: roster.get(address)?.isFirstYear ?? false,
  }));

  const days: PlanDay[] = rows.map((row) => {
    const availability = new Map<number, TimeRange[]>();
    for (const member of members) {
      const ranges = parseTimeRanges(String(row.cell(member.id) ?? ""));
      if (ranges) availability.set(member.id, ranges);
    }
    return { hours: row.hours, availability };
  });

  const column = writeShiftColumn(sheet, planShifts(members, days, marginMinutes));
  console.log(`シート ${sheet.getName()} の ${column} 列目にシフトを書きました。`);
}

function isSameHour(a: Date, b: Date): boolean {
  return formatDate(a, "yyyyMMddHH") === formatDate(b, "yyyyMMddHH");
}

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

export function closeShiftRequest(): boolean {
  const now = new Date();
  const settings = readScheduleSettings();
  const latest = findLatestSentMail();
  const deadline = submissionDeadline(latest.sentAt, settings.deadline);
  const confirmAt = nextWeekdayHour(deadline, settings.confirm.weekday, settings.confirm.hour);
  const sheet = getSheet(dateSheetName(latest.sentAt));

  if (isSameHour(now, deadline)) {
    writeRepliesUntil(latest, deadline);
    const first = dateOnOrAfter(latest.sentAt, readDateSheet(sheet).days[0]?.label);
    if (first) finishTraining(first);
    writeShiftPlan(sheet, settings.marginMinutes);
    const expired = findExpiredDateSheetNames(now, sheet.getName(), settings.keepMonths);
    if (expired.length > 0) {
      carryOverTraining(expired);
      deleteDateSheets(expired);
    }
    return true;
  }
  if (isSameHour(now, confirmAt)) {
    confirmShiftPlan(latest, sheet, now, settings.marginMinutes);
    return true;
  }
  console.log("今は締めの時台ではないので，シフトを作りません。");
  return false;
}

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
