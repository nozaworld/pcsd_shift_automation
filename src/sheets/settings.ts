import { parseWeekday } from "../lib/date";
import { toHalfWidth } from "../lib/format";
import { DEFAULT_SHIFT_MARGIN_MINUTES } from "../lib/timeRange";
import { getSheet } from "./sheet";

const SETTING_SHEET_NAME = "setting";

export type Settings = {
  recipientEmail: string;
  autoSend: boolean;
};

function readSettingTable(): Map<string, unknown> {
  const table = new Map<string, unknown>();
  const rows: unknown[][] = getSheet(SETTING_SHEET_NAME).getDataRange().getValues();
  for (const [name, value] of rows.slice(1)) {
    const key = String(name ?? "").trim();
    if (key !== "") {
      table.set(key, value);
    }
  }
  return table;
}

function requireValue(table: Map<string, unknown>, name: string): unknown {
  const value = table.get(name);
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new Error(`${SETTING_SHEET_NAME} シートの「${name}」が設定されていません。`);
  }
  return value;
}

export function readShiftAutoSend(): boolean {
  const value = readSettingTable().get("シフト自動送信");
  if (value === undefined || value === null || String(value).trim() === "") {
    console.warn(
      `${SETTING_SHEET_NAME} シートの「シフト自動送信」が設定されていないので，シフトを送りません。`,
    );
    return false;
  }
  return value === true;
}

const CALENDAR_ID_NAME = "カレンダーID";

export function readCalendarId(): string {
  return String(readSettingTable().get(CALENDAR_ID_NAME) ?? "").trim();
}

function writeSetting(name: string, value: string | Date): void {
  const sheet = getSheet(SETTING_SHEET_NAME);
  const names: unknown[][] = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues();
  const index = names.findIndex(([cell], i) => i > 0 && String(cell ?? "").trim() === name);
  const row = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  sheet.getRange(row, 1, 1, 2).setValues([[name, value]]);
}

export function writeCalendarId(id: string): void {
  writeSetting(CALENDAR_ID_NAME, id);
}

export type WeekdayHour = { weekday: number; hour: number };

export type ScheduleSettings = {
  request: WeekdayHour;
  deadline: WeekdayHour;
  confirm: WeekdayHour;
  reminder: WeekdayHour;
  marginMinutes: number;
  keepMonths: number;
};

function optionalValue(table: Map<string, unknown>, name: string): unknown {
  const value = table.get(name);
  return value === undefined || value === null || String(value).trim() === "" ? undefined : value;
}

function readWeekday(table: Map<string, unknown>, name: string, fallback: number): number {
  const value = optionalValue(table, name);
  if (value === undefined) return fallback;
  const weekday = parseWeekday(String(value));
  if (weekday === null) {
    throw new Error(
      `${SETTING_SHEET_NAME} シートの「${name}」の値「${String(value)}」を曜日として読めません。「月」のように書いてください。`,
    );
  }
  return weekday;
}

function readInteger(
  table: Map<string, unknown>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = optionalValue(table, name);
  if (value === undefined) return fallback;
  const text = toHalfWidth(String(value)).trim();
  const number = Number(text);
  if (!/^\d+$/.test(text) || number < min || number > max) {
    throw new Error(
      `${SETTING_SHEET_NAME} シートの「${name}」の値「${String(value)}」は，${min}から${max}までの整数で書いてください。`,
    );
  }
  return number;
}

export function readScheduleSettings(): ScheduleSettings {
  const table = readSettingTable();
  return {
    request: {
      weekday: readWeekday(table, "依頼の曜日", 4),
      hour: readInteger(table, "依頼の時", 12, 0, 23),
    },
    deadline: {
      weekday: readWeekday(table, "提出期限の曜日", 0),
      hour: readInteger(table, "提出期限の時", 22, 0, 23),
    },
    confirm: {
      weekday: readWeekday(table, "確認依頼の曜日", 1),
      hour: readInteger(table, "確認依頼の時", 9, 0, 23),
    },
    reminder: {
      weekday: readWeekday(table, "催促の曜日", 0),
      hour: readInteger(table, "催促の時", 9, 0, 23),
    },
    marginMinutes: readInteger(table, "営業時間の余白（分）", DEFAULT_SHIFT_MARGIN_MINUTES, 0, 60),
    keepMonths: readInteger(table, "シートを残す期間（か月）", 4, 1, 120),
  };
}

export type TrainingSettings = {
  countFrom: Date;
  goalMinutes: number;
  testMinutes: number | null;
};

const TRAINING_COUNT_FROM_NAME = "研修時間を数え始める日";
const DEFAULT_TRAINING_HOURS = 18;

function readHours(table: Map<string, unknown>, name: string): number | null {
  const value = optionalValue(table, name);
  if (value === undefined) return null;
  const text = toHalfWidth(String(value)).trim();
  if (!/^\d+(\.\d+)?$/.test(text) || Number(text) === 0) {
    throw new Error(
      `${SETTING_SHEET_NAME} シートの「${name}」の値「${String(value)}」は，時間の数字（例: 1.5）で書いてください。`,
    );
  }
  return Math.round(Number(text) * 60);
}

function parseDay(value: unknown): Date | null {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const match = toHalfWidth(String(value))
    .trim()
    .match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return null;
  const [, year = "", month = "", day = ""] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.getMonth() === Number(month) - 1 ? date : null;
}

export function readTrainingSettings(): TrainingSettings | null {
  const table = readSettingTable();
  const value = optionalValue(table, TRAINING_COUNT_FROM_NAME);
  if (value === undefined) return null;
  const countFrom = parseDay(value);
  if (!countFrom) {
    throw new Error(
      `${SETTING_SHEET_NAME} シートの「${TRAINING_COUNT_FROM_NAME}」の値「${String(value)}」は，日付（例: 2026/12/7）で書いてください。`,
    );
  }
  return {
    countFrom,
    goalMinutes: readHours(table, "研修を終える時間") ?? DEFAULT_TRAINING_HOURS * 60,
    testMinutes: readHours(table, "研修終了テストの時間"),
  };
}

export function writeTrainingCountFrom(date: Date): void {
  writeSetting(TRAINING_COUNT_FROM_NAME, date);
}

export function readSettings(): Settings {
  const table = readSettingTable();
  return {
    recipientEmail: String(requireValue(table, "宛先")).trim(),
    autoSend: requireValue(table, "シフト依頼自動送信") === true,
  };
}
