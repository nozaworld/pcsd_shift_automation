// setting シートから設定値を読む．
// メールアドレスなどの実データはコードに書かず，スプレッドシートに置く．
// setting シートは A 列が項目名，B 列が値の表で，1行目は見出しとする．

import { parseWeekday } from "../lib/date";
import { toHalfWidth } from "../lib/format";
import { DEFAULT_SHIFT_MARGIN_MINUTES } from "../lib/timeRange";
import { getSheet } from "./sheet";

const SETTING_SHEET_NAME = "setting";

// 送信の処理が使う設定値．
export type Settings = {
  // シフト提出依頼メールの宛先．
  recipientEmail: string;
  // シフト提出依頼メールの自動送信のオン・オフ（「シフト依頼自動送信」のチェックボックス）．
  autoSend: boolean;
};

// setting シートの表を，項目名から値への対応にして返す．
function readSettingTable(): Map<string, unknown> {
  const table = new Map<string, unknown>();
  const rows: unknown[][] = getSheet(SETTING_SHEET_NAME).getDataRange().getValues();
  // 1行目は見出しなので2行目から読む．
  for (const [name, value] of rows.slice(1)) {
    const key = String(name ?? "").trim();
    if (key !== "") {
      table.set(key, value);
    }
  }
  return table;
}

// table から項目 name の値を返す．項目がないか値が空なら例外を投げて処理を止める．
function requireValue(table: Map<string, unknown>, name: string): unknown {
  const value = table.get(name);
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new Error(`${SETTING_SHEET_NAME} シートの「${name}」が設定されていません。`);
  }
  return value;
}

// setting シートの「シフト自動送信」を読む．作ったシフトを自動で送るなら true を返す．
// 項目がないか値が空なら，シフトを送らないよう false を返してログに残す．
// シフト提出依頼メールの送信を止めないよう，readSettings とは別に読む．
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

// シフトを書くカレンダーの ID の項目名．
const CALENDAR_ID_NAME = "カレンダーID";

// setting シートの「カレンダーID」を読む．項目がないか値が空なら空の文字列を返す．
// シフトの送信を止めないよう，readSettings とは別に読む．
export function readCalendarId(): string {
  return String(readSettingTable().get(CALENDAR_ID_NAME) ?? "").trim();
}

// setting シートの「カレンダーID」の行の B 列に id を書く．行がなければ最終行の次に足す．
export function writeCalendarId(id: string): void {
  const sheet = getSheet(SETTING_SHEET_NAME);
  const names: unknown[][] = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues();
  // 1行目は見出しなので2行目から探す．
  const index = names.findIndex(
    ([name], i) => i > 0 && String(name ?? "").trim() === CALENDAR_ID_NAME,
  );
  const row = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  sheet.getRange(row, 1, 1, 2).setValues([[CALENDAR_ID_NAME, id]]);
}

// 曜日と時刻（時）の組．weekday は日曜日が0．
export type WeekdayHour = { weekday: number; hour: number };

// 毎時の処理が，いつ何を動かすかと，日付名のシートの扱いを決める設定値．
export type ScheduleSettings = {
  // シフト提出依頼メールを送る曜日と時．
  request: WeekdayHour;
  // 提出期限（返信の受付の終わり）の曜日と時．締めの1回目がシフトを作る．
  deadline: WeekdayHour;
  // シフト担当に確認を求める曜日と時．締めの2回目が，期限の後の返信を入れてシフトを作り直す．
  confirm: WeekdayHour;
  // 未提出の人への催促を送る曜日と時．
  reminder: WeekdayHour;
  // シフトの時間を，営業時間の開店の何分前から閉店の何分後までにするか．
  marginMinutes: number;
  // 日付名のシートを残す期間（か月）．
  keepMonths: number;
};

// table から項目 name の値を返す．項目がないか値が空なら undefined を返す．
function optionalValue(table: Map<string, unknown>, name: string): unknown {
  const value = table.get(name);
  return value === undefined || value === null || String(value).trim() === "" ? undefined : value;
}

// 項目 name の値を曜日として読む．項目がないか空なら fallback を返し，読めなければ例外を投げる．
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

// 項目 name の値を min 以上 max 以下の整数として読む．項目がないか空なら fallback を返し，
// 読めなければ例外を投げる．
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

// setting シートから，毎時の処理が使う曜日・時刻と，日付名のシートの扱いを読む．
// 項目がないか値が空なら初めの値を使い，読めない値があれば例外を投げて処理を止める．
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

// setting シートから設定値を読む．足りない項目があれば例外を投げる．
export function readSettings(): Settings {
  const table = readSettingTable();
  return {
    recipientEmail: String(requireValue(table, "宛先")).trim(),
    // チェックボックスはチェックが入っていると true になる．
    autoSend: requireValue(table, "シフト依頼自動送信") === true,
  };
}
