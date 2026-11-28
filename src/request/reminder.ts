// 未提出の人への催促：employeeID シートの「催促する」にチェックがあり，日付名のシートに列がない人へ，
// 募集のスレッドの1通目への返信として，Bcc で催促のメールを送る．

import { submissionDeadline } from "../lib/date";
import { dateSheetName, readDateSheet } from "../sheets/dateSheet";
import { readReminderAddresses } from "../sheets/members";
import { readScheduleSettings } from "../sheets/settings";
import { getSheet } from "../sheets/sheet";
import { findLatestSentMail } from "../sheets/timeLine";
import { buildReminderMail } from "./requestMailText";

// 毎時の処理が，「催促の曜日」の「催促の時」の時台に呼ぶ．
// 最新の募集の受付の間（依頼を送った後から提出期限まで）でなければ送らない．
// 「催促する」の列がないとき，チェックがある人がいないとき，未提出の人がいないときは，ログに残して送らない．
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

  // 日付名のシートに列がある人（2行目にアドレスがある人）は，提出したものとする．
  const { members, days } = readDateSheet(getSheet(dateSheetName(latest.sentAt)));
  const submitted = new Set(members.map(({ address }) => address));
  const targets = addresses.filter((address) => !submitted.has(address));
  if (targets.length === 0) {
    console.log("「催促する」にチェックがある人は全員提出しているので，催促を送りません。");
    return;
  }

  if (latest.threadId === "") {
    throw new Error(`timeLine シートの ${latest.row} 行目にスレッドIDがありません。`);
  }
  const first = GmailApp.getThreadById(latest.threadId)?.getMessages()[0];
  if (!first) {
    throw new Error(`スレッド ${latest.threadId} が見つかりません。`);
  }
  // 自分が送ったメールへの reply の To は，送ったアカウント自身になる．
  // 相手どうしにアドレスが見えないよう，相手は Bcc に入れる．
  first.reply(buildReminderMail(days, deadline), { bcc: targets.join(",") });
  console.log(`未提出の ${targets.length} 人に催促を送りました。`);
}
