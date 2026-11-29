// スプレッドシートの共通処理．

import { errorMessage } from "../lib/error";

// 名前が sheetName のシートを返す．シートがなければ null を返す．
export function findSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet | null {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
}

// 名前が sheetName のシートを返す．シートがなければ例外を投げる．
export function getSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet {
  const sheet = findSheet(sheetName);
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
