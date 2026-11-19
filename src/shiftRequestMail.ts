// シフト提出依頼メール：翌週月曜日から平日10日分の営業時間を送り，シフトの提出を依頼する

import { getIrregularScheduleForWeek } from "./calendar";
import { getRecipientEmail, getSenderEmail } from "./config";
import { isPassedTwoWeekCycle, offsetDate } from "./date";
import { errorMessage, timeFormatter } from "./format";
import { fetchShopSchedule, toShiftInfo } from "./schedule";
import {
  getSheet,
  getShiftMakerInfo,
  makeNewSheet,
  sendMailTimeStamp,
  setValuesToColumn,
  signature,
} from "./sheet";

// メールに載せる営業日の数
const SHIFT_DAY_COUNT = 10;

// 日付を「M/d(E)」で書式化する．曜日（E）は英語の略称（Mon など）になる
function formatShiftDate(date: Date): string {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), "M/d(E)");
}

// start から土日を飛ばして平日を count 日分並べる
function listWeekdays(start: Date, count: number): Date[] {
  const dates: Date[] = [];
  const currentDate = new Date(start);
  for (let i = 0; i < count; i++) {
    while (currentDate.getDay() === 0 || currentDate.getDay() === 6) {
      currentDate.setDate(currentDate.getDate() + 1);
    }
    dates.push(new Date(currentDate));
    currentDate.setDate(currentDate.getDate() + 1);
  }
  return dates;
}

export function sendShiftRequestEmail(): void {
  const recipientEmail = getRecipientEmail();
  const shiftMaker = getShiftMakerInfo();
  if (!shiftMaker) {
    throw new Error("employeeID シートにシフト作成者のチェックが入った行がありません。");
  }

  // 実際の日付の7日後を基準日にする
  const baseDate = offsetDate(new Date(), 7);
  // 提出期限は基準日の5日前（実際の日付の2日後）
  const deadline = offsetDate(baseDate, -5);

  if (!isPassedTwoWeekCycle(baseDate)) {
    console.log("今週はシフト提出依頼メール送信の週ではありません。スキップします。");
    return;
  }

  // setting シートの C4 セルが自動送信のオン・オフを表す
  const flag = getSheet("setting").getRange("C4").getValue();
  if (!flag) {
    console.log("自動送信がオフになっています。");
    return;
  }

  // 基準日の次の月曜日（基準日が月曜日ならその日）から平日を並べる
  const firstMonday = new Date(baseDate);
  firstMonday.setDate(firstMonday.getDate() + ((1 + 7 - baseDate.getDay()) % 7));
  const shiftDates = listWeekdays(firstMonday, SHIFT_DAY_COUNT);

  const allScheduleData = fetchShopSchedule(shiftDates);

  const firstDate = shiftDates[0];
  const lastDate = shiftDates[shiftDates.length - 1];
  if (!firstDate || !lastDate) {
    throw new Error("シフトの対象日を作れませんでした。");
  }
  const periodDisplayStart = formatShiftDate(firstDate);
  const periodDisplayEnd = formatShiftDate(lastDate);

  // 日付シートの1列目・2列目に書く値（先頭は見出し）
  const dayList = ["日付"];
  const timeList = ["営業時間"];

  const header = `PCサポートデスクの皆様\n\nいつもお世話になっております．\n${shiftMaker.grade}年の${shiftMaker.name}です．\n\n${periodDisplayStart}~${periodDisplayEnd}の営業時間をお送りします．\n-----------------\n`;

  // フッターには，曜日と開講授業が一致しない日の注記と，シフトの提出期限を載せる
  let footer = "------------------";
  const irregularEventList = getIrregularScheduleForWeek(baseDate);
  if (irregularEventList.length > 0) {
    footer += "\nなお，以下のように曜日と開講授業が一致しない日があるのでお気をつけください．\n";
    for (const event of irregularEventList) {
      footer += `・${event}\n`;
    }
  }
  footer += "\n";
  footer += `${Utilities.formatDate(deadline, Session.getScriptTimeZone(), "M/d(E)")}10:00までにシフトの提出をお願いします．`;
  footer += "\n\nよろしくお願いいたします．\n\n";
  footer += signature();
  footer = footer.replace("Sat", "土");

  let bodyContent = "";
  shiftDates.forEach((date, index) => {
    const dateStrFormatted = formatShiftDate(date);
    const dateKey = Utilities.formatDate(date, Session.getScriptTimeZone(), "yyyyMMdd");
    const shiftInfo = toShiftInfo(allScheduleData[dateKey]);

    bodyContent += `${dateStrFormatted} ${shiftInfo}\n`;
    dayList.push(dateStrFormatted);
    timeList.push(shiftInfo);
    // 1週目の5日分のあとに空行を入れる
    if (index === 4) {
      bodyContent += "\n";
    }
  });

  // 英語の曜日を日本語に置き換える
  const subject = `【PCサポートデスク】${periodDisplayStart}~${periodDisplayEnd}の予定について`
    .replace("Mon", "月")
    .replace("Fri", "金");
  const emailBody = (header + bodyContent + footer)
    .replace(/Mon/g, "月")
    .replace(/Tue/g, "火")
    .replace(/Wed/g, "水")
    .replace(/Thu/g, "木")
    .replace(/Fri/g, "金");

  try {
    GmailApp.sendEmail(recipientEmail, subject, emailBody);
    console.log("シフト提出依頼メールを送信しました。");

    // 送ったメールのスレッドを検索して threadId を取得する
    const threads = GmailApp.search(`subject:"${subject}" to:${recipientEmail}`, 0, 1);
    const threadId = threads[0]?.getId() ?? "";

    sendMailTimeStamp(
      subject,
      getSenderEmail(),
      recipientEmail,
      offsetDate(new Date(), 7),
      threadId,
    );

    // 実際の日付（基準日の7日前）を「2005/01/17」の形の名前にしてシートを作り，日付と営業時間を書く
    const sheetName = Utilities.formatDate(
      offsetDate(baseDate, -7),
      Session.getScriptTimeZone(),
      "yyyy/MM/dd",
    );
    makeNewSheet(sheetName);
    setValuesToColumn(sheetName, 1, dayList.map(timeFormatter));
    setValuesToColumn(sheetName, 2, timeList.map(timeFormatter));
  } catch (e) {
    console.error(`メール送信に失敗しました: ${errorMessage(e)}`);
  }
}
