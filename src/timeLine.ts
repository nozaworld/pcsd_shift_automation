// timeLine シート（送ったメールの記録）の読み書き．
// 列は B: 件名，C: 送信者，D: 宛先，E: 送信日時，F: スレッドID で，1行目は見出しとする

import { formatDate } from "./date";
import { normalizeCellText } from "./format";
import { getSheet } from "./sheet";

const TIME_LINE_SHEET_NAME = "timeLine";

// timeLine シートに記録する1通のメール
export type SentMail = {
  subject: string;
  sender: string;
  recipient: string;
  sentAt: Date;
  threadId: string;
};

// timeLine シートの最終行の次に，送ったメールを1行記録する
export function recordSentMail(mail: SentMail): void {
  const sheet = getSheet(TIME_LINE_SHEET_NAME);
  const row = sheet.getLastRow() + 1;
  sheet
    .getRange(row, 2, 1, 5)
    .setValues([
      [
        mail.subject,
        mail.sender,
        mail.recipient,
        formatDate(mail.sentAt, "yyyy/MM/dd HH:mm:ss"),
        mail.threadId,
      ],
    ]);
  console.log("メールの送信を timeLine シートに記録しました");
}

// timeLine シートから最も新しい送信の日付（yyyy/MM/dd）とスレッドIDを返す
export function findLatestSentMail(): { date: string; threadId: string } {
  const data = getSheet(TIME_LINE_SHEET_NAME).getDataRange().getValues();

  let latestDate: Date | null = null;
  let latestThreadId = "";

  // 1行目は見出しなので2行目から調べる
  for (const row of data.slice(1)) {
    const sentAt: unknown = row[4];
    if (sentAt instanceof Date && (!latestDate || sentAt > latestDate)) {
      latestDate = sentAt;
      latestThreadId = String(row[5]);
    }
  }
  if (!latestDate) {
    throw new Error("timeLine シートに送信日時の記録がありません。");
  }
  return {
    date: normalizeCellText(formatDate(latestDate, "yyyy/MM/dd")),
    threadId: latestThreadId,
  };
}
