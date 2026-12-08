import { submissionDeadline } from "../lib/date";
import { readThreadMessages, type ThreadMessage } from "../mail/thread";
import { dateSheetName, readDayHours, writeMemberShifts } from "../sheets/dateSheet";
import { readMembers } from "../sheets/members";
import { readScheduleSettings, readSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail, type LatestSentMail, recordCollectedAt } from "../sheets/timeLine";
import { parseAddress, parseShiftReply } from "./replyText";

function senderAddress(message: ThreadMessage, listAddress: string): string {
  const from = parseAddress(message.from);
  if (from === listAddress.trim().toLowerCase()) {
    const replyTo = parseAddress(message.replyTo);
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

export function writeRepliesUntil(latest: LatestSentMail, until: Date): number {
  const messages = readThreadMessages(latest);
  const sheet = getSheet(dateSheetName(latest.sentAt));
  const { recipientEmail } = readSettings();
  const members = readMembers();

  const since = (latest.collectedAt ?? latest.sentAt).getTime();
  const self = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  const replies = messages
    .slice(1)
    .filter((message) => {
      const time = message.date.getTime();
      return time > since && time <= until.getTime() && parseAddress(message.from) !== self;
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (replies.length === 0) {
    console.log("新しい返信はありません。");
    return 0;
  }

  const hoursByKey = readDayHours(sheet);
  let written = 0;
  for (const message of replies) {
    const address = senderAddress(message, recipientEmail);
    const shifts = parseShiftReply(message.body, hoursByKey);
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
    recordCollectedAt(latest.row, lastReply.date);
  }
  return written;
}
