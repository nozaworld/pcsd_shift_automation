import { toHalfWidth } from "../lib/format";
import { getSheet } from "./sheet";

const MEMBER_SHEET_NAME = "employeeID";
const GRADE_COLUMN = 2;
const NAME_COLUMN = 4;
const ADDRESS_COLUMN = 6;
const TRAINEE_HEADER = "研修生";
const PRIOR_TRAINING_HEADER = "以前の研修時間";
const TRAINING_HEADER = "研修時間";
const SHIFT_MANAGER_HEADER = "シフト担当";
const REMINDER_HEADER = "催促する";

function isChecked(value: unknown): boolean {
  return (
    value === true ||
    String(value ?? "")
      .trim()
      .toUpperCase() === "TRUE"
  );
}

function readCheckedAddresses(headerName: string): string[] | null {
  const [header = [], ...rows]: unknown[][] = getSheet(MEMBER_SHEET_NAME)
    .getDataRange()
    .getValues();
  const index = header.findIndex((cell) => String(cell).trim() === headerName);
  if (index === -1) return null;
  return rows
    .filter((row) => isChecked(row[index]))
    .map((row) =>
      String(row[ADDRESS_COLUMN - 1] ?? "")
        .trim()
        .toLowerCase(),
    )
    .filter((address) => address !== "");
}

export function readShiftManagerAddresses(): string[] | null {
  return readCheckedAddresses(SHIFT_MANAGER_HEADER);
}

export function readReminderAddresses(): string[] | null {
  return readCheckedAddresses(REMINDER_HEADER);
}

export type MemberInfo = { name: string; isTrainee: boolean; isFirstYear: boolean };

export function readMembers({ warnWithoutTraineeColumn = false } = {}): Map<string, MemberInfo> {
  const [header = [], ...rows]: unknown[][] = getSheet(MEMBER_SHEET_NAME)
    .getDataRange()
    .getValues();
  const traineeIndex = header.findIndex((cell) => String(cell).trim() === TRAINEE_HEADER);
  if (traineeIndex === -1 && warnWithoutTraineeColumn) {
    console.warn(
      `${MEMBER_SHEET_NAME} シートに「${TRAINEE_HEADER}」の列がないので，全員を経験者とします。`,
    );
  }

  const members = new Map<string, MemberInfo>();
  for (const row of rows) {
    const address = String(row[ADDRESS_COLUMN - 1] ?? "")
      .trim()
      .toLowerCase();
    if (address === "") continue;
    const trainee = traineeIndex === -1 ? false : row[traineeIndex];
    members.set(address, {
      name: String(row[NAME_COLUMN - 1] ?? ""),
      isTrainee: isChecked(trainee),
      isFirstYear: String(row[GRADE_COLUMN - 1] ?? "").trim() === "1",
    });
  }
  return members;
}

export type Trainee = { row: number; address: string; name: string; priorMinutes: number };

type RowMinutes = { row: number; minutes: number };

function findHeaderColumn(headerName: string): number | null {
  const sheet = getSheet(MEMBER_SHEET_NAME);
  const header: unknown[] =
    sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0] ?? [];
  const index = header.findIndex((cell) => String(cell).trim() === headerName);
  return index === -1 ? null : index + 1;
}

function parseHours(value: unknown, name: string): number {
  const text = toHalfWidth(String(value ?? "")).trim();
  if (text === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error(
      `${MEMBER_SHEET_NAME} シートの ${name} の「${PRIOR_TRAINING_HEADER}」の値「${text}」は，時間の数字（例: 5.5）で書いてください。`,
    );
  }
  return Math.round(Number(text) * 60);
}

export function readTrainees(): Trainee[] | null {
  const missing = [TRAINEE_HEADER, PRIOR_TRAINING_HEADER, TRAINING_HEADER].filter(
    (name) => findHeaderColumn(name) === null,
  );
  if (missing.length > 0) {
    console.warn(
      `${MEMBER_SHEET_NAME} シートに「${missing.join("」「")}」の列がないので，研修時間を計算しません。`,
    );
    return null;
  }
  const [header = [], ...rows]: unknown[][] = getSheet(MEMBER_SHEET_NAME)
    .getDataRange()
    .getValues();
  const indexOf = (name: string) => header.findIndex((cell) => String(cell).trim() === name);
  const traineeIndex = indexOf(TRAINEE_HEADER);
  const priorIndex = indexOf(PRIOR_TRAINING_HEADER);
  return rows.flatMap((row, i) => {
    if (!isChecked(row[traineeIndex])) return [];
    const address = String(row[ADDRESS_COLUMN - 1] ?? "")
      .trim()
      .toLowerCase();
    if (address === "") return [];
    const surname = String(row[NAME_COLUMN - 1] ?? "").trim();
    const name = surname === "" ? address : surname;
    return [{ row: i + 2, address, name, priorMinutes: parseHours(row[priorIndex], name) }];
  });
}

function writeHours(headerName: string, values: readonly RowMinutes[]): void {
  const column = findHeaderColumn(headerName);
  if (column === null) {
    throw new Error(`${MEMBER_SHEET_NAME} シートに「${headerName}」の列がありません。`);
  }
  const sheet = getSheet(MEMBER_SHEET_NAME);
  for (const { row, minutes } of values) {
    sheet.getRange(row, column).setValue(Number((minutes / 60).toFixed(2)));
  }
}

export function writeTrainingMinutes(values: readonly RowMinutes[]): void {
  writeHours(TRAINING_HEADER, values);
}

export function writePriorTrainingMinutes(values: readonly RowMinutes[]): void {
  writeHours(PRIOR_TRAINING_HEADER, values);
}

export function uncheckTrainees(rows: readonly number[]): void {
  const column = findHeaderColumn(TRAINEE_HEADER);
  if (column === null) return;
  for (const row of rows) {
    getSheet(MEMBER_SHEET_NAME).getRange(row, column).setValue(false);
  }
}
