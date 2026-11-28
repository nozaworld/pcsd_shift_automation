// シフトの返信の集計：シフト提出依頼メールへの返信を読み，日付名のシートに各メンバーのシフトを書く．
// 毎時のトリガーで動かし，返信の受付の間だけ処理する．

import { submissionDeadline } from "../lib/date";
import { dateSheetName, readDayHours, writeMemberShifts } from "../sheets/dateSheet";
import { readMembers } from "../sheets/members";
import { readScheduleSettings, readSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail, recordCollectedAt } from "../sheets/timeLine";
import { parseAddress, parseShiftReply } from "./replyText";

// 返信の差出人のアドレスを返す．Google グループは差出人をグループのアドレスに書き換えることがあるので，
// 差出人がグループ（宛先）のアドレスなら，Reply-To のアドレスを使う．
function senderAddress(message: GoogleAppsScript.Gmail.GmailMessage, listAddress: string): string {
  const from = parseAddress(message.getFrom());
  if (from === listAddress.trim().toLowerCase()) {
    const replyTo = parseAddress(message.getReplyTo() ?? "");
    if (replyTo !== "") return replyTo;
  }
  return from;
}

export function collectShiftReplies(): void {
  const now = new Date();
  const latest = findLatestSentMail();
  const deadline = submissionDeadline(latest.sentAt, readScheduleSettings().deadline);
  if (now < latest.sentAt || now > deadline) {
    console.log("返信の受付の時間外なので，何もしません。");
    return;
  }
  writeRepliesUntil(latest, deadline);
}

// latest の募集のスレッドから，前回より後で until までに届いた返信を読み，日付名のシートに書く．
// 書いた返信の数を返す．締めの2回目は，この数でシフトを作り直すかを決める．
export function writeRepliesUntil(latest: LatestSentMail, until: Date): number {
  if (latest.threadId === "") {
    throw new Error(`timeLine シートの ${latest.row} 行目にスレッドIDがありません。`);
  }
  const thread = GmailApp.getThreadById(latest.threadId);
  if (!thread) {
    throw new Error(`スレッド ${latest.threadId} が見つかりません。`);
  }
  const sheet = getSheet(dateSheetName(latest.sentAt));
  const { recipientEmail } = readSettings();
  const members = readMembers();

  // 1通目はシフト提出依頼メールそのものなので除き，前回より後で until までに届いた返信だけを読む．
  // スクリプトを実行しているアカウント（トリガーを設定した人）から送ったメール（催促・シフトのメール）は，
  // 本文の破線の部分を提出として読まないよう除く．
  const since = (latest.collectedAt ?? latest.sentAt).getTime();
  const self = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  const replies = thread
    .getMessages()
    .slice(1)
    .filter((message) => {
      const time = message.getDate().getTime();
      return time > since && time <= until.getTime() && parseAddress(message.getFrom()) !== self;
    })
    .sort((a, b) => a.getDate().getTime() - b.getDate().getTime());
  if (replies.length === 0) {
    console.log("新しい返信はありません。");
    return 0;
  }

  // 「午前」「13:00以降」などの書き方は，その日の営業時間を使って時間にする．
  const hoursByKey = readDayHours(sheet);
  let written = 0;
  for (const message of replies) {
    const address = senderAddress(message, recipientEmail);
    const shifts = parseShiftReply(message.getPlainBody(), hoursByKey);
    if (!shifts) {
      console.warn(`${address} の返信に破線で囲まれた部分がないので飛ばしました。`);
      continue;
    }
    const name = members.get(address)?.name;
    if (name === undefined) {
      console.warn(`${address} は employeeID シートにないので，苗字なしで登録します。`);
    }
    writeMemberShifts(sheet, address, name, shifts);
    written++;
    console.log(`${address} のシフトを書き込みました。`);
  }

  const lastReply = replies[replies.length - 1];
  if (lastReply) {
    recordCollectedAt(latest.row, new Date(lastReply.getDate().getTime()));
  }
  return written;
}
