// 日付名のシート（例: 「2026/11/19」）の形と読み書き．
// 送信のたびに1枚作り，返信の集計とシフトの作成・送信がこのシートを使う．
// - 1行目（見出し）: A 列「日付」，B 列「営業時間」，メンバーの列は苗字，シフトの列は「シフト」．
// - 2行目: メンバーの列はメールアドレス．A 列・B 列・シフトの列は空．
// - 3行目以降: A 列が日付（例: 「12/7(月)」），B 列が営業時間，メンバーの列が各人の提出，シフトの列がシフト．

import { formatDate, formatMonthDayWithWeekday, monthDayKeyOf } from "../lib/date";
import { errorMessage } from "../lib/error";
import { normalizeCellText } from "../lib/format";
import { createSheet, getSheet } from "./sheet";

type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const NAME_ROW = 1;
const ADDRESS_ROW = 2;
const FIRST_DAY_ROW = 3;
const DATE_COLUMN = 1;
const HOURS_COLUMN = 2;
const FIRST_MEMBER_COLUMN = 3;
// シフトの列の1行目の見出し．
const SHIFT_HEADER = "シフト";

// 返信を出したメンバーの列．
export type MemberColumn = { column: number; name: string; address: string };

// 1日分の行．cell は，列番号からその日の値を返す．
export type DateSheetDay = { label: string; hours: string; cell: (column: number) => unknown };

// 送信日時から，日付名のシートの名前を返す．
export function dateSheetName(sentAt: Date): string {
  return formatDate(sentAt, "yyyy/MM/dd");
}

// 日付名のシートを作り，1行目に見出しを，3行目から A 列に日付，B 列に営業時間を書く．
export function createDateSheet(name: string, days: { date: Date; hours: string }[]): void {
  createSheet(name);
  const sheet = getSheet(name);
  // 見出しは，メンバーの苗字と「シフト」と同じ1行目に書く．
  sheet.getRange(NAME_ROW, DATE_COLUMN, 1, 2).setValues([["日付", "営業時間"]]);
  sheet
    .getRange(FIRST_DAY_ROW, DATE_COLUMN, days.length, 2)
    .setValues(
      days.map(({ date, hours }) => [
        normalizeCellText(formatMonthDayWithWeekday(date)),
        normalizeCellText(hours),
      ]),
    );
}

// 日付の行がなければ例外を投げ，日付の行の数を返す．
function dayCount(sheet: Sheet): number {
  const lastRow = sheet.getLastRow();
  if (lastRow < FIRST_DAY_ROW) {
    throw new Error(`シート ${sheet.getName()} に日付の行がありません。`);
  }
  return lastRow - FIRST_DAY_ROW + 1;
}

// 1行目が「シフト」の列番号を返す．なければ null を返す．
export function findShiftColumn(sheet: Sheet): number | null {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) return null;
  const header = sheet.getRange(NAME_ROW, 1, 1, lastColumn).getValues()[0] ?? [];
  const index = header.findIndex((cell) => String(cell).trim() === SHIFT_HEADER);
  return index === -1 ? null : index + 1;
}

// address の人の列を，shifts（日付のキーからシフトの値への対応）で書き直す．
// 列がなければ，空いている列に作る．shifts にない日は空欄にする．苗字が分からなければ1行目を書き換えない．
export function writeMemberShifts(
  sheet: Sheet,
  address: string,
  name: string | undefined,
  shifts: Map<string, string>,
): void {
  const count = dayCount(sheet);
  const dateKeys = sheet
    .getRange(FIRST_DAY_ROW, DATE_COLUMN, count, 1)
    .getValues()
    .map(([cell]) => monthDayKeyOf(cell));

  const lastColumn = sheet.getLastColumn();
  const addresses =
    lastColumn >= FIRST_MEMBER_COLUMN
      ? (sheet
          .getRange(ADDRESS_ROW, FIRST_MEMBER_COLUMN, 1, lastColumn - FIRST_MEMBER_COLUMN + 1)
          .getValues()[0] ?? [])
      : [];
  let index = addresses.findIndex((a) => String(a).trim().toLowerCase() === address);
  if (index === -1) {
    index = addresses.findIndex((a) => String(a).trim() === "");
    if (index === -1) index = addresses.length;
  }
  const column = FIRST_MEMBER_COLUMN + index;

  if (name !== undefined) {
    sheet.getRange(NAME_ROW, column).setValue(name);
  }
  sheet.getRange(ADDRESS_ROW, column).setValue(address);
  sheet
    .getRange(FIRST_DAY_ROW, column, count, 1)
    .setValues(dateKeys.map((key) => [key === null ? "" : (shifts.get(key) ?? "")]));

  const unknownDates = [...shifts.keys()].filter((key) => !dateKeys.includes(key));
  if (unknownDates.length > 0) {
    console.warn(`${address} の返信の次の日付はシートにないので書きませんでした: ${unknownDates}`);
  }
}

// 2行目にアドレスがある列（返信を出したメンバー）と，日ごとの行を読む．
export function readDateSheet(sheet: Sheet): { members: MemberColumn[]; days: DateSheetDay[] } {
  dayCount(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), HOURS_COLUMN);
  const values = sheet.getRange(1, 1, sheet.getLastRow(), lastColumn).getValues();
  const nameRow = values[NAME_ROW - 1] ?? [];
  const addressRow = values[ADDRESS_ROW - 1] ?? [];

  const members: MemberColumn[] = [];
  for (let column = FIRST_MEMBER_COLUMN; column <= lastColumn; column++) {
    const address = String(addressRow[column - 1] ?? "")
      .trim()
      .toLowerCase();
    if (address === "") continue;
    members.push({ column, name: String(nameRow[column - 1] ?? "").trim(), address });
  }

  const days = values.slice(FIRST_DAY_ROW - 1).map((row) => ({
    label: dayLabel(row[DATE_COLUMN - 1]),
    hours: String(row[HOURS_COLUMN - 1] ?? "").trim(),
    cell: (column: number) => row[column - 1],
  }));
  return { members, days };
}

// シートが日付として扱った値（Date）も「12/7(月)」の形にする．
function dayLabel(value: unknown): string {
  return value instanceof Date ? formatMonthDayWithWeekday(value) : String(value ?? "").trim();
}

// 右端に「シフト」の列を足し，3行目から shifts を書く．書いた列番号を返す．
export function writeShiftColumn(sheet: Sheet, shifts: string[]): number {
  const column = sheet.getLastColumn() + 1;
  sheet.getRange(NAME_ROW, column).setValue(SHIFT_HEADER);
  sheet.getRange(FIRST_DAY_ROW, column, shifts.length, 1).setValues(shifts.map((s) => [s]));
  return column;
}

// 「シフト」の列を，日ごとの日付の表記・営業時間・シフトにして読む．「シフト」の列がなければ null を返す．
export function readShiftColumn(
  sheet: Sheet,
): { label: string; hours: string; shift: string }[] | null {
  const column = findShiftColumn(sheet);
  if (column === null) return null;
  const count = dayCount(sheet);
  const rows = sheet.getRange(FIRST_DAY_ROW, DATE_COLUMN, count, HOURS_COLUMN).getValues();
  const shifts = sheet.getRange(FIRST_DAY_ROW, column, count, 1).getValues();
  return rows.map((row, i) => ({
    label: dayLabel(row[DATE_COLUMN - 1]),
    hours: String(row[HOURS_COLUMN - 1] ?? "").trim(),
    shift: String(shifts[i]?.[0] ?? "").trim(),
  }));
}

// 日付名のシートを残す期間（月）．これより古い日付名のシートは削除する．
const RETENTION_MONTHS = 4;
// 日付名のシートの名前．例: 「2026/11/19」．
const DATE_SHEET_NAME_REGEX = /^(\d{4})\/(\d{2})\/(\d{2})$/;

// 日付名のシートの名前から，その日の0:00を返す．日付名のシートの名前でなければ null を返す．
export function dateOfDateSheetName(name: string): Date | null {
  const match = name.match(DATE_SHEET_NAME_REGEX);
  if (!match) return null;
  const [, year = "", month = "", day = ""] = match;
  return new Date(Number(year), Number(month) - 1, Number(day));
}

// names のうち，日付が now の4か月前の日より前の日付名のシートの名前を返す．
// keepName（最新の募集のシート）は，古くても返さない．
export function expiredDateSheetNames(names: string[], now: Date, keepName: string): string[] {
  const cutoff = new Date(now.getFullYear(), now.getMonth() - RETENTION_MONTHS, now.getDate());
  return names.filter((name) => {
    if (name === keepName) return false;
    const date = dateOfDateSheetName(name);
    return date !== null && date < cutoff;
  });
}

// 4か月より古い日付名のシートを削除する．keepName（最新の募集のシート）は削除しない．
// 削除に失敗したシートはログに残して飛ばす．
export function deleteExpiredDateSheets(now: Date, keepName: string): void {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = spreadsheet.getSheets();
  const expired = new Set(
    expiredDateSheetNames(
      sheets.map((sheet) => sheet.getName()),
      now,
      keepName,
    ),
  );
  for (const sheet of sheets) {
    const name = sheet.getName();
    if (!expired.has(name)) continue;
    try {
      spreadsheet.deleteSheet(sheet);
      console.log(`古い日付名のシート ${name} を削除しました。`);
    } catch (e) {
      console.error(`日付名のシート ${name} を削除できませんでした: ${errorMessage(e)}`);
    }
  }
}
