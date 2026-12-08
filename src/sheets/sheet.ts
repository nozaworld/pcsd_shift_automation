import { errorMessage } from "../lib/error";

export function findSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet | null {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
}

export function getSheet(sheetName: string): GoogleAppsScript.Spreadsheet.Sheet {
  const sheet = findSheet(sheetName);
  if (!sheet) {
    throw new Error(`シート ${sheetName} が見つかりません。`);
  }
  return sheet;
}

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
