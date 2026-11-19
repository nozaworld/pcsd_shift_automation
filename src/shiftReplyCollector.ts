// シフトの返信の集計：シフト提出依頼メールへの返信を読み，日付名のシートに各メンバーのシフトを書く．
// 毎時のトリガーで動かし，返信の受付の間だけ処理する．
// 日付名のシートは，1行目が苗字，2行目がメールアドレス，3行目以降がシフトで，C 列以降が1人1列である

import { readSettings } from "./settings";
import { getSheet } from "./sheet";
import { dateCellKey, parseAddress, parseShiftReply, replyDeadline } from "./shiftReply";
import { findLatestSentMail, recordCollectedAt, sentSheetName } from "./timeLine";

const MEMBER_SHEET_NAME = "employeeID";
const FIRST_MEMBER_COLUMN = 3;
const FIRST_SHIFT_ROW = 3;

// employeeID シートから，小文字にしたメールアドレス（F 列）から苗字（D 列）への対応を返す
function readMemberNames(): Map<string, string> {
  const names = new Map<string, string>();
  // 1行目は見出しなので2行目から読む
  for (const row of getSheet(MEMBER_SHEET_NAME).getDataRange().getValues().slice(1)) {
    const address = String(row[5] ?? "")
      .trim()
      .toLowerCase();
    if (address !== "") {
      names.set(address, String(row[3] ?? ""));
    }
  }
  return names;
}

// 返信の差出人のアドレスを返す．Google グループは差出人をグループのアドレスに書き換えることがあるので，
// 差出人がグループ（宛先）のアドレスなら，Reply-To のアドレスを使う
function senderAddress(message: GoogleAppsScript.Gmail.GmailMessage, listAddress: string): string {
  const from = parseAddress(message.getFrom());
  if (from === listAddress.trim().toLowerCase()) {
    const replyTo = parseAddress(message.getReplyTo() ?? "");
    if (replyTo !== "") return replyTo;
  }
  return from;
}

// 日付名のシートの address の人の列を，shifts で書き直す．
// 列がなければ，空いている列に作る．返信にない日は空欄にする
function writeMemberShifts(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  address: string,
  name: string | undefined,
  shifts: Map<string, string>,
): void {
  const lastRow = sheet.getLastRow();
  if (lastRow < FIRST_SHIFT_ROW) {
    throw new Error(`シート ${sheet.getName()} に日付の行がありません。`);
  }
  const dateKeys = sheet
    .getRange(FIRST_SHIFT_ROW, 1, lastRow - FIRST_SHIFT_ROW + 1, 1)
    .getValues()
    .map(([cell]) => dateCellKey(cell));

  const lastColumn = sheet.getLastColumn();
  const addresses =
    lastColumn >= FIRST_MEMBER_COLUMN
      ? (sheet
          .getRange(2, FIRST_MEMBER_COLUMN, 1, lastColumn - FIRST_MEMBER_COLUMN + 1)
          .getValues()[0] ?? [])
      : [];
  let index = addresses.findIndex((a) => String(a).trim().toLowerCase() === address);
  if (index === -1) {
    index = addresses.findIndex((a) => String(a).trim() === "");
    if (index === -1) index = addresses.length;
  }
  const column = FIRST_MEMBER_COLUMN + index;

  // 苗字が分からない人は，1行目を書き換えずに残す
  if (name !== undefined) {
    sheet.getRange(1, column).setValue(name);
  }
  sheet.getRange(2, column).setValue(address);
  sheet
    .getRange(FIRST_SHIFT_ROW, column, dateKeys.length, 1)
    .setValues(dateKeys.map((key) => [key === null ? "" : (shifts.get(key) ?? "")]));

  const unknownDates = [...shifts.keys()].filter((key) => !dateKeys.includes(key));
  if (unknownDates.length > 0) {
    console.warn(`${address} の返信の次の日付はシートにないので書きませんでした: ${unknownDates}`);
  }
}

export function collectShiftReplies(): void {
  const now = new Date();
  const latest = findLatestSentMail();
  const deadline = replyDeadline(latest.sentAt);
  if (now < latest.sentAt || now > deadline) {
    console.log("返信の受付の時間外なので，何もしません。");
    return;
  }

  if (latest.threadId === "") {
    throw new Error(`timeLine シートの ${latest.row} 行目にスレッドIDがありません。`);
  }
  const thread = GmailApp.getThreadById(latest.threadId);
  if (!thread) {
    throw new Error(`スレッド ${latest.threadId} が見つかりません。`);
  }
  const sheet = getSheet(sentSheetName(latest.sentAt));
  const { recipientEmail } = readSettings();
  const names = readMemberNames();

  // 1通目はシフト提出依頼メールそのものなので除き，前回より後に届いた返信だけを読む
  const since = (latest.collectedAt ?? latest.sentAt).getTime();
  const replies = thread
    .getMessages()
    .slice(1)
    .filter((message) => message.getDate().getTime() > since)
    .sort((a, b) => a.getDate().getTime() - b.getDate().getTime());
  if (replies.length === 0) {
    console.log("新しい返信はありません。");
    return;
  }

  for (const message of replies) {
    const address = senderAddress(message, recipientEmail);
    const shifts = parseShiftReply(message.getPlainBody());
    if (!shifts) {
      console.warn(`${address} の返信に破線で囲まれた部分がないので飛ばしました。`);
      continue;
    }
    const name = names.get(address);
    if (name === undefined) {
      console.warn(`${address} は employeeID シートにないので，苗字なしで登録します。`);
    }
    writeMemberShifts(sheet, address, name, shifts);
    console.log(`${address} のシフトを書き込みました。`);
  }

  const lastReply = replies[replies.length - 1];
  if (lastReply) {
    recordCollectedAt(latest.row, new Date(lastReply.getDate().getTime()));
  }
}
