// setting シートから設定値を読む．
// メールアドレスなどの実データはコードに書かず，スプレッドシートに置く．
// setting シートは A 列が項目名，B 列が値の表で，1行目は見出しとする．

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
  // 1行目は見出しなので2行目から読む．
  for (const [name, value] of getSheet(SETTING_SHEET_NAME).getDataRange().getValues().slice(1)) {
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

// setting シートから設定値を読む．足りない項目があれば例外を投げる．
export function readSettings(): Settings {
  const table = readSettingTable();
  return {
    recipientEmail: String(requireValue(table, "宛先")).trim(),
    // チェックボックスはチェックが入っていると true になる．
    autoSend: requireValue(table, "シフト依頼自動送信") === true,
  };
}
