// timeLine シート（送ったメールの記録）の読み書き．
// 列は B: 件名，C: 送信者，D: 宛先，E: 送信日時，F: スレッドID，
// G: 返信の集計で最後に書き込んだ返信の受信日時，H: 作ったシフトを送った日時 で，1行目は見出しとする．

import { formatDate } from "../lib/date";
import { getSheet } from "./sheet";

const TIME_LINE_SHEET_NAME = "timeLine";
const SENT_AT_COLUMN = 5;
const THREAD_ID_COLUMN = 6;
const COLLECTED_AT_COLUMN = 7;
const SHIFT_SENT_AT_COLUMN = 8;

// timeLine シートに記録する1通のメール．
export type SentMail = {
  subject: string;
  sender: string;
  recipient: string;
  sentAt: Date;
  threadId: string;
};

// timeLine シートに記録された最新の送信．
export type LatestSentMail = {
  // timeLine シートの行番号．
  row: number;
  sentAt: Date;
  threadId: string;
  // 最後に書き込んだ返信の受信日時．まだ書き込んでいなければ null．
  collectedAt: Date | null;
  // 作ったシフトを送った日時．まだ送っていなければ null．
  shiftSentAt: Date | null;
};

// timeLine シートの最終行の次に，送ったメールを1行記録する．
// 送信日時は Date のまま書き，シートでも日時として扱えるようにする．
export function recordSentMail(mail: SentMail): void {
  const sheet = getSheet(TIME_LINE_SHEET_NAME);
  const row = sheet.getLastRow() + 1;
  sheet
    .getRange(row, 2, 1, 5)
    .setValues([[mail.subject, mail.sender, mail.recipient, mail.sentAt, mail.threadId]]);
  console.log("メールの送信を timeLine シートに記録しました");
}

// timeLine シートから送信日時が最も新しい送信を返す．記録がなければ例外を投げる．
export function findLatestSentMail(): LatestSentMail {
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();

  let latest: LatestSentMail | null = null;
  // 1行目は見出しなので2行目から調べる．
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

// timeLine シートに，date と同じ日に送ったシフト提出依頼メールの記録があれば true を返す．
// 別のアカウントのトリガーが残っていても，同じ日に依頼メールを2通送らないために使う．
export function hasSentMailOn(date: Date): boolean {
  const day = formatDate(date, "yyyyMMdd");
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();
  // 1行目は見出しなので2行目から調べる．
  return data.slice(1).some((row) => {
    const sentAt: unknown = row[SENT_AT_COLUMN - 1];
    return sentAt instanceof Date && formatDate(sentAt, "yyyyMMdd") === day;
  });
}

// timeLine シートから，作ったシフトを送った（H 列に記録がある）募集の送信日時をすべて返す．
export function findShiftSentMailDates(): Date[] {
  const data: unknown[][] = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();
  const dates: Date[] = [];
  // 1行目は見出しなので2行目から調べる．
  for (const row of data.slice(1)) {
    const sentAt: unknown = row[SENT_AT_COLUMN - 1];
    const shiftSentAt: unknown = row[SHIFT_SENT_AT_COLUMN - 1];
    if (sentAt instanceof Date && shiftSentAt instanceof Date) dates.push(sentAt);
  }
  return dates;
}

// timeLine シートの row 行目に，最後に書き込んだ返信の受信日時を記録する．
export function recordCollectedAt(row: number, collectedAt: Date): void {
  getSheet(TIME_LINE_SHEET_NAME).getRange(row, COLLECTED_AT_COLUMN).setValue(collectedAt);
}

// timeLine シートの row 行目に，作ったシフトを送った日時を記録する．
export function recordShiftSentAt(row: number, sentAt: Date): void {
  getSheet(TIME_LINE_SHEET_NAME).getRange(row, SHIFT_SENT_AT_COLUMN).setValue(sentAt);
}
