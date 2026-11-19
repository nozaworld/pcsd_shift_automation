// スプレッドシートの読み書き

import { errorMessage, timeFormatter } from "./format";

// 名前が sheetName のシートを返す．シートがなければ例外を投げる
export function getSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(`シート ${sheetName} が見つかりません。`);
  }
  return sheet;
}

// 名前が sheetName のシートを新しく作る．同名のシートがあるなどで作れなければ undefined を返す
export function makeNewSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet | undefined {
  try {
    const newSheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet(sheetName);
    Logger.log(`新しいシートを作成しました: ${newSheet.getName()}`);
    return newSheet;
  } catch (e) {
    Logger.log(`新しいシートを作成できませんでした: ${errorMessage(e)}`);
    return undefined;
  }
}

// timeLine シートの最終行の次に，送ったメールの件名・送信者・宛先・日時・スレッドIDを記録する
export function sendMailTimeStamp(
  title: string,
  senderAddress: string,
  recipientAddress: string,
  time: Date,
  threadId: string,
): void {
  const sheet = getSheet("timeLine");
  const nextRow = sheet.getLastRow() + 1;

  const timeStamp = Utilities.formatDate(
    new Date(time),
    Session.getScriptTimeZone(),
    "yyyy/MM/dd HH:mm:ss",
  );

  sheet.getRange(`B${nextRow}`).setValue(title);
  sheet.getRange(`C${nextRow}`).setValue(senderAddress);
  sheet.getRange(`D${nextRow}`).setValue(recipientAddress);
  sheet.getRange(`E${nextRow}`).setValue(timeStamp);
  sheet.getRange(`F${nextRow}`).setValue(threadId);

  console.log("メール送信日時をtimeLineシートに記録しました");
}

// シート sheetName の columnIndex 列目に，2行目から values を縦に並べて書き込む
export function setValuesToColumn(sheetName: string, columnIndex: number, values: string[]): void {
  const range = getSheet(sheetName).getRange(2, columnIndex, values.length, 1);
  range.setValues(values.map((value) => [value]));
}

// shomei シートの A2 セルから，メール末尾の署名を取得する
export function signature(): string {
  return String(getSheet("shomei").getRange("A2").getValue());
}

// シフト作成者の情報（学年・氏名・メールアドレス）
export type ShiftMaker = {
  grade: string;
  name: string;
  address: string;
};

// employeeID シートで G 列にチェックが入っている最初の行を，シフト作成者として返す．
// 列は B: 学年，D: 氏名，F: メールアドレス，G: シフト作成者のチェック．該当がなければ undefined を返す
export function getShiftMakerInfo(): ShiftMaker | undefined {
  const data = getSheet("employeeID").getDataRange().getValues();
  // 1行目は見出しなので2行目から調べる
  for (const row of data.slice(1)) {
    if (row[6] === true) {
      return { grade: String(row[1]), name: String(row[3]), address: String(row[5]) };
    }
  }
  return undefined;
}

// timeLine シートの記録のうち送信日時（E列）が最も新しい行の，日付（yyyy/MM/dd）とスレッドID（F列）を返す
export function getLatestDateAndThreadId(): [string, string] {
  const data = getSheet("timeLine").getDataRange().getValues();

  let latestDate: Date | null = null;
  let latestThreadId = "";

  // 1行目は見出しなので2行目から調べる
  for (const row of data.slice(1)) {
    const date: unknown = row[4];
    if (date instanceof Date && (!latestDate || date > latestDate)) {
      latestDate = date;
      latestThreadId = String(row[5]);
    }
  }
  if (!latestDate) {
    throw new Error("timeLine シートに送信日時の記録がありません。");
  }
  return [
    timeFormatter(Utilities.formatDate(latestDate, Session.getScriptTimeZone(), "yyyy/MM/dd")),
    latestThreadId,
  ];
}
