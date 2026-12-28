import { errorMessage } from "../lib/error";
import { sendMail } from "../mail/send";
import { replyToFirstMessage } from "../mail/thread";
import { dateSheetName, hasShiftPlan, readShiftColumn } from "../sheets/dateSheet";
import { readShiftManagerAddresses } from "../sheets/members";
import { readSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail, recordShiftSentAt } from "../sheets/timeLine";
import { trainingPeriodLines } from "../training/training";
import { buildConfirmMail, buildShiftScheduleMail, findStaffGaps } from "./scheduleMailText";
import { registerShiftCalendar } from "./shiftCalendar";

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
  const url = `${SpreadsheetApp.getActiveSpreadsheet().getUrl()}#gid=${sheet.getSheetId()}`;
  const training = trainingPeriodLines(
    latest.sentAt,
    days.map((day) => day.label),
  );
  const { subject, body, ...options } = buildConfirmMail(days, url, training);
  sendMail(addresses.join(","), subject, body, options);
  console.log(`シフト担当（${addresses.length} 人）に確認のメールを送りました。`);
}

export function sendShiftSchedule(latest: LatestSentMail): void {
  const sheet = getSheet(dateSheetName(latest.sentAt));
  const days = readShiftColumn(sheet);
  if (days === null || !hasShiftPlan(sheet)) {
    throw new Error(`シート ${sheet.getName()} の「シフト」の列にシフトがありません。`);
  }
  const { unreadable } = findStaffGaps(days);
  if (unreadable.length > 0) {
    console.warn(
      `次の日はシフトを時間として読めないので，人のいない時間の記述に含めません: ${unreadable}`,
    );
  }
  const { recipientEmail } = readSettings();
  const training = trainingPeriodLines(
    latest.sentAt,
    days.map((day) => day.label),
  );
  const { body, ...options } = buildShiftScheduleMail(days, training);
  replyToFirstMessage(latest, body, { cc: recipientEmail, ...options });
  console.log("シフトを送信しました。");
  recordShiftSentAt(latest.row, new Date());
  registerShiftCalendar(latest.sentAt);
}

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
