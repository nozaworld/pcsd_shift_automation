import { submissionDeadline } from "../lib/date";
import { errorMessage } from "../lib/error";
import { isSendWeek, periodDates, periodStartFor } from "../lib/period";
import { sendMailAndGetThread } from "../mail/send";
import { createDateSheet, dateSheetName } from "../sheets/dateSheet";
import { readScheduleSettings, readSettings } from "../sheets/settings";
import { hasSentMailOn, recordSentMail } from "../sheets/timeLine";
import { startSection } from "../training/progressText";
import { trainingStartLines } from "../training/training";
import { fetchIrregularLectureDays } from "./lectureCalendar";
import { buildShiftRequestMail, hasWorkDay } from "./requestMailText";
import { fetchShopSchedule, NO_SCHEDULE_INFO, scheduleKey } from "./shopSchedule";

export function sendShiftRequestEmail(): void {
  const { recipientEmail, autoSend } = readSettings();
  const settings = readScheduleSettings();

  const now = new Date();
  const periodStart = periodStartFor(now);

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

  const dates = periodDates(periodStart);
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

  const { subject, body } = buildShiftRequestMail(
    shiftDays,
    irregularDays,
    submissionDeadline(now, settings.deadline),
    firstDate ? startSection(trainingStartLines(firstDate), firstDate) : "",
  );

  try {
    const { threadId, sentAt } = sendMailAndGetThread(recipientEmail, subject, body);
    console.log("シフト提出依頼メールを送信しました。");

    recordSentMail({
      subject,
      sender: Session.getEffectiveUser().getEmail(),
      recipient: recipientEmail,
      sentAt,
      threadId,
    });

    createDateSheet(
      dateSheetName(sentAt),
      shiftDays.map(({ date, shiftInfo }) => ({ date, hours: shiftInfo })),
    );
  } catch (e) {
    console.error(`メールの送信または記録に失敗しました: ${errorMessage(e)}`);
  }
}
