import { formatMonthDayWithWeekday } from "../lib/date";
import { buildMailBody } from "../lib/mailBody";
import { ORGANIZATION_NAME } from "../lib/organization";

export type ShiftDay = {
  date: Date;
  shiftInfo: string;
};

const CLOSED = "休業";

function formatDeadline(deadline: Date): string {
  return `${formatMonthDayWithWeekday(deadline)}${deadline.getHours()}:00`;
}

export function hasWorkDay(shiftDays: readonly ShiftDay[]): boolean {
  return shiftDays.some(({ shiftInfo }) => shiftInfo !== CLOSED);
}

export function buildShiftRequestMail(
  shiftDays: readonly ShiftDay[],
  irregularDays: readonly string[],
  deadline: Date,
  training = "",
): { subject: string; body: string } {
  const first = shiftDays[0];
  const last = shiftDays[shiftDays.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const period = `${formatMonthDayWithWeekday(first.date)}~${formatMonthDayWithWeekday(last.date)}`;

  const lines = shiftDays.map(
    ({ date, shiftInfo }) => `${formatMonthDayWithWeekday(date)} ${shiftInfo}`,
  );

  let notes = "";
  if (irregularDays.length > 0) {
    notes += "\nなお，以下の日は通常と授業の予定が異なるのでお気をつけください．\n";
    for (const day of irregularDays) {
      notes += `・${day}\n`;
    }
  }
  if (training !== "") notes += `\n${training}\n`;
  notes += `\n${formatDeadline(deadline)}までにシフトの提出をお願いします．`;

  return {
    subject: `【${ORGANIZATION_NAME}】${period}の予定について`,
    body: buildMailBody(`${period}の営業時間をお送りします．`, lines, notes),
  };
}

export function buildReminderMail(
  days: { label: string; hours: string }[],
  deadline: Date,
): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  return buildMailBody(
    `${first.label}~${last.label}のシフトをまだ提出していない方にお送りしています．`,
    days.map(({ label, hours }) => `${label} ${hours}`),
    `\n\n${formatDeadline(deadline)}までに，このメールに返信してシフトの提出をお願いします．`,
  );
}
