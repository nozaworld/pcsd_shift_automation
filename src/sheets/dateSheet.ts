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
const SHIFT_COLUMN = 3;
const OLD_FIRST_MEMBER_COLUMN = 3;
const SHIFT_HEADER = "シフト";

function firstMemberColumn(sheet: Sheet): number {
  const header: unknown = sheet.getRange(NAME_ROW, SHIFT_COLUMN).getValue();
  return String(header ?? "").trim() === SHIFT_HEADER ? SHIFT_COLUMN + 1 : OLD_FIRST_MEMBER_COLUMN;
}

export type MemberColumn = { column: number; name: string; address: string };

export type DateSheetDay = { label: string; hours: string; cell: (column: number) => unknown };

export function dateSheetName(sentAt: Date): string {
  return formatDate(sentAt, "yyyy/MM/dd");
}

export function createDateSheet(name: string, days: { date: Date; hours: string }[]): void {
  createSheet(name);
  const sheet = getSheet(name);
  sheet.getRange(NAME_ROW, DATE_COLUMN, 1, 3).setValues([["日付", "営業時間", SHIFT_HEADER]]);
  sheet
    .getRange(FIRST_DAY_ROW, DATE_COLUMN, days.length, 2)
    .setValues(
      days.map(({ date, hours }) => [
        normalizeCellText(formatMonthDayWithWeekday(date)),
        normalizeCellText(hours),
      ]),
    );
}

function dayCount(sheet: Sheet): number {
  const lastRow = sheet.getLastRow();
  if (lastRow < FIRST_DAY_ROW) {
    throw new Error(`シート ${sheet.getName()} に日付の行がありません。`);
  }
  return lastRow - FIRST_DAY_ROW + 1;
}

export function findShiftColumn(sheet: Sheet): number | null {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < 1) return null;
  const header: unknown[] = sheet.getRange(NAME_ROW, 1, 1, lastColumn).getValues()[0] ?? [];
  const index = header.findIndex((cell) => String(cell).trim() === SHIFT_HEADER);
  return index === -1 ? null : index + 1;
}

export function hasShiftPlan(sheet: Sheet): boolean {
  const column = findShiftColumn(sheet);
  if (column === null || sheet.getLastRow() < FIRST_DAY_ROW) return false;
  const cells: unknown[][] = sheet
    .getRange(FIRST_DAY_ROW, column, sheet.getLastRow() - FIRST_DAY_ROW + 1, 1)
    .getValues();
  return cells.some(([cell]) => String(cell ?? "").trim() !== "");
}

export function writeMemberShifts(
  sheet: Sheet,
  address: string,
  name: string | undefined,
  shifts: Map<string, string>,
): void {
  const count = dayCount(sheet);
  const dateCells: unknown[][] = sheet.getRange(FIRST_DAY_ROW, DATE_COLUMN, count, 1).getValues();
  const dateKeys = dateCells.map(([cell]) => monthDayKeyOf(cell));

  const firstColumn = firstMemberColumn(sheet);
  const shiftColumn = findShiftColumn(sheet);
  const lastColumn = sheet.getLastColumn();
  const addresses: unknown[] =
    lastColumn >= firstColumn
      ? (sheet.getRange(ADDRESS_ROW, firstColumn, 1, lastColumn - firstColumn + 1).getValues()[0] ??
        [])
      : [];
  let index = addresses.findIndex((a) => String(a).trim().toLowerCase() === address);
  if (index === -1) {
    index = addresses.findIndex(
      (a, i) => String(a).trim() === "" && firstColumn + i !== shiftColumn,
    );
    if (index === -1) index = addresses.length;
  }
  const column = firstColumn + index;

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

export function readDateSheet(sheet: Sheet): { members: MemberColumn[]; days: DateSheetDay[] } {
  dayCount(sheet);
  const lastColumn = Math.max(sheet.getLastColumn(), HOURS_COLUMN);
  const values: unknown[][] = sheet.getRange(1, 1, sheet.getLastRow(), lastColumn).getValues();
  const nameRow = values[NAME_ROW - 1] ?? [];
  const addressRow = values[ADDRESS_ROW - 1] ?? [];

  const members: MemberColumn[] = [];
  for (let column = firstMemberColumn(sheet); column <= lastColumn; column++) {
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

function dayLabel(value: unknown): string {
  return value instanceof Date ? formatMonthDayWithWeekday(value) : String(value ?? "").trim();
}

export type DateSheet = { sheet: Sheet; date: Date };

export function listDateSheets(): DateSheet[] {
  return SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .flatMap((sheet) => {
      const date = dateOfDateSheetName(sheet.getName());
      return date ? [{ sheet, date }] : [];
    });
}

export function readDateSheetShifts(sheet: Sheet): {
  members: MemberColumn[];
  days: { label: string; hours: string; shift: string }[];
} {
  const column = findShiftColumn(sheet);
  if (column === null || sheet.getLastRow() < FIRST_DAY_ROW) return { members: [], days: [] };
  const { members, days } = readDateSheet(sheet);
  return {
    members,
    days: days.map(({ label, hours, cell }) => ({
      label,
      hours,
      shift: String(cell(column) ?? "").trim(),
    })),
  };
}

export function writeShiftColumn(sheet: Sheet, shifts: readonly string[]): number {
  let column = findShiftColumn(sheet);
  if (column === null) {
    column = sheet.getLastColumn() + 1;
    sheet.getRange(NAME_ROW, column).setValue(SHIFT_HEADER);
  }
  sheet.getRange(FIRST_DAY_ROW, column, shifts.length, 1).setValues(shifts.map((s) => [s]));
  return column;
}

export function readDayHours(sheet: Sheet): Map<string, string> {
  const rows: unknown[][] = sheet
    .getRange(FIRST_DAY_ROW, DATE_COLUMN, dayCount(sheet), HOURS_COLUMN)
    .getValues();
  const hoursByKey = new Map<string, string>();
  for (const row of rows) {
    const date: unknown = row[DATE_COLUMN - 1];
    const hours: unknown = row[HOURS_COLUMN - 1];
    const key = monthDayKeyOf(date);
    if (key !== null) hoursByKey.set(key, String(hours ?? "").trim());
  }
  return hoursByKey;
}

export function readShiftColumn(
  sheet: Sheet,
): { label: string; hours: string; shift: string }[] | null {
  const column = findShiftColumn(sheet);
  if (column === null) return null;
  const count = dayCount(sheet);
  const rows: unknown[][] = sheet
    .getRange(FIRST_DAY_ROW, DATE_COLUMN, count, HOURS_COLUMN)
    .getValues();
  const shifts: unknown[][] = sheet.getRange(FIRST_DAY_ROW, column, count, 1).getValues();
  return rows.map((row, i) => ({
    label: dayLabel(row[DATE_COLUMN - 1]),
    hours: String(row[HOURS_COLUMN - 1] ?? "").trim(),
    shift: String(shifts[i]?.[0] ?? "").trim(),
  }));
}

const DATE_SHEET_NAME_REGEX = /^(\d{4})\/(\d{2})\/(\d{2})$/;

export function dateOfDateSheetName(name: string): Date | null {
  const match = name.match(DATE_SHEET_NAME_REGEX);
  if (!match) return null;
  const [, year = "", month = "", day = ""] = match;
  return new Date(Number(year), Number(month) - 1, Number(day));
}

export function expiredDateSheetNames(
  names: readonly string[],
  now: Date,
  keepName: string,
  keepMonths: number,
): string[] {
  const cutoff = new Date(now.getFullYear(), now.getMonth() - keepMonths, now.getDate());
  return names.filter((name) => {
    if (name === keepName) return false;
    const date = dateOfDateSheetName(name);
    return date !== null && date < cutoff;
  });
}

export function findExpiredDateSheetNames(
  now: Date,
  keepName: string,
  keepMonths: number,
): string[] {
  const names = listDateSheets().map(({ sheet }) => sheet.getName());
  return expiredDateSheetNames(names, now, keepName, keepMonths);
}

export function deleteDateSheets(names: readonly string[]): void {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  for (const { sheet } of listDateSheets()) {
    const name = sheet.getName();
    if (!names.includes(name)) continue;
    try {
      spreadsheet.deleteSheet(sheet);
      console.log(`古い日付名のシート ${name} を削除しました。`);
    } catch (e) {
      console.error(`日付名のシート ${name} を削除できませんでした: ${errorMessage(e)}`);
    }
  }
}
