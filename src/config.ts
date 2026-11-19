// setting シートから設定値を読む．
// メールアドレスなどの実データはコードに書かず，スプレッドシートに置く．
// setting シートは A 列が項目名，B 列が値の表で，1行目は見出しとする

const SETTING_SHEET_NAME = "setting";

// 送信の処理が使う設定値
export type Settings = {
  // シフト提出依頼メールの宛先
  recipientEmail: string;
  // 自動送信のオン・オフ（チェックボックス）
  autoSend: boolean;
};

// setting シートの表を，項目名から値への対応にして返す
function readSettingTable(): Map<string, unknown> {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SETTING_SHEET_NAME);
  if (!sheet) {
    throw new Error(`シート ${SETTING_SHEET_NAME} が見つかりません。`);
  }
  const table = new Map<string, unknown>();
  // 1行目は見出しなので2行目から読む
  for (const [name, value] of sheet.getDataRange().getValues().slice(1)) {
    const key = String(name ?? "").trim();
    if (key !== "") {
      table.set(key, value);
    }
  }
  return table;
}

// table から項目 name の値を返す．項目がないか値が空なら例外を投げて処理を止める
function requireValue(table: Map<string, unknown>, name: string): unknown {
  const value = table.get(name);
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new Error(`${SETTING_SHEET_NAME} シートの「${name}」が設定されていません。`);
  }
  return value;
}

// setting シートから設定値を読む．足りない項目があれば例外を投げる
export function getSettings(): Settings {
  const table = readSettingTable();
  return {
    recipientEmail: String(requireValue(table, "宛先")).trim(),
    // チェックボックスはチェックが入っていると true になる
    autoSend: requireValue(table, "自動送信") === true,
  };
}
