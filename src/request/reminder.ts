import { submissionDeadline } from "../lib/date";
import { replyToFirstMessage } from "../mail/thread";
import { dateSheetName, readDateSheet } from "../sheets/dateSheet";
import { readReminderAddresses } from "../sheets/members";
import { readScheduleSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail } from "../sheets/timeLine";
import { buildReminderMail } from "./requestMailText";

export function sendReminderMail(): void {
  const now = new Date();
  const latest = findLatestSentMail();
  const deadline = submissionDeadline(latest.sentAt, readScheduleSettings().deadline);
  if (now < latest.sentAt || now > deadline) {
    console.log("返信の受付の時間外なので，催促を送りません。");
    return;
  }

  const addresses = readReminderAddresses();
  if (addresses === null) {
    console.warn("employeeID シートに「催促する」の列がないので，催促を送りません。");
    return;
  }
  if (addresses.length === 0) {
    console.warn("「催促する」にチェックがある人がいないので，催促を送りません。");
    return;
  }

  const { members, days } = readDateSheet(getSheet(dateSheetName(latest.sentAt)));
  const submitted = new Set(members.map(({ address }) => address));
  const targets = addresses.filter((address) => !submitted.has(address));
  if (targets.length === 0) {
    console.log("「催促する」にチェックがある人は全員提出しているので，催促を送りません。");
    return;
  }

  replyToFirstMessage(latest, buildReminderMail(days, deadline), { bcc: targets.join(",") });
  console.log(`未提出の ${targets.length} 人に催促を送りました。`);
}
