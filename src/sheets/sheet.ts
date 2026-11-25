// スプレッドシートの共通処理．

import { errorMessage } from "../lib/error";

// 名前が sheetName のシートを返す．シートがなければ例外を投げる．
export function getSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(`シート ${sheetName} が見つかりません。`);
  }
  return sheet;
}

// 名前が sheetName のシートを新しく作る．同名のシートがあるなどで作れなければ undefined を返す．
export function createSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet | undefined {
  try {
    const newSheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet(sheetName);
    console.log(`新しいシートを作成しました: ${newSheet.getName()}`);
    return newSheet;
  } catch (e) {
    console.log(`新しいシートを作成できませんでした: ${errorMessage(e)}`);
    return undefined;
  }
}
