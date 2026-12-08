import { formatDate } from "../lib/date";
import { getSheet } from "./sheet";

const TIME_LINE_SHEET_NAME = "timeLine";
const SENT_AT_COLUMN = 5;
const THREAD_ID_COLUMN = 6;
const COLLECTED_AT_COLUMN = 7;
const SHIFT_SENT_AT_COLUMN = 8;

export type SentMail = {
  subject: string;
  sender: string;
  recipient: string;
  sentAt: Date;
  threadId: string;
};

export type LatestSentMail = {
  row: number;
  sentAt: Date;
  threadId: string;
  collectedAt: Date | null;
  shiftSentAt: Date | null;
};

export function recordSentMail(mail: SentMail): void {
  const sheet = getSheet(TIME_LINE_SHEET_NAME);
  const row = sheet.getLastRow() + 1;
  sheet
    .getRange(row, 2, 1, 5)
    .setValues([[mail.subject, mail.sender, mail.recipient, mail.sentAt, mail.threadId]]);
  console.log("メールの送信を timeLine シートに記録しました");
}

export function findLatestSentMail(): LatestSentMail {
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();

  let latest: LatestSentMail | null = null;
  data.forEach((row, index) => {
    if (index === 0) return;
    const sentAt: unknown = row[SENT_AT_COLUMN - 1];
    if (sentAt instanceof Date && (!latest || sentAt > latest.sentAt)) {
      const collectedAt: unknown = row[COLLECTED_AT_COLUMN - 1];
      const shiftSentAt: unknown = row[SHIFT_SENT_AT_COLUMN - 1];
      latest = {
        row: index + 1,
        sentAt,
        threadId: String(row[THREAD_ID_COLUMN - 1] ?? ""),
        collectedAt: collectedAt instanceof Date ? collectedAt : null,
        shiftSentAt: shiftSentAt instanceof Date ? shiftSentAt : null,
      };
    }
  });
  if (!latest) {
    throw new Error("timeLine シートに送信日時の記録がありません。");
  }
  return latest;
}

export function hasSentMailOn(date: Date): boolean {
  const day = formatDate(date, "yyyyMMdd");
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();
  return data.slice(1).some((row) => {
    const sentAt: unknown = row[SENT_AT_COLUMN - 1];
    return sentAt instanceof Date && formatDate(sentAt, "yyyyMMdd") === day;
  });
}

export function findShiftSentMailDates(): Date[] {
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();
  const dates: Date[] = [];
  for (const row of data.slice(1)) {
    const sentAt: unknown = row[SENT_AT_COLUMN - 1];
    const shiftSentAt: unknown = row[SHIFT_SENT_AT_COLUMN - 1];
    if (sentAt instanceof Date && shiftSentAt instanceof Date) dates.push(sentAt);
  }
  return dates;
}

export function recordCollectedAt(row: number, collectedAt: Date): void {
  getSheet(TIME_LINE_SHEET_NAME).getRange(row, COLLECTED_AT_COLUMN).setValue(collectedAt);
}

export function recordShiftSentAt(row: number, sentAt: Date): void {
  getSheet(TIME_LINE_SHEET_NAME).getRange(row, SHIFT_SENT_AT_COLUMN).setValue(sentAt);
}
