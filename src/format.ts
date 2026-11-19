// シートに書く文字列の整形

// シートに書く日付・営業時間の表記を揃える．
// 全角の記号・数字を半角に，英語の曜日を日本語に置き換え，空白を除く．
// 1回の replace は最初の1か所だけを置き換えるので，結果が変わらなくなるまで繰り返す
export function normalizeCellText(text: string): string {
  let previous = text;
  let current = text;
  while (true) {
    current = current.replace("～", "-").replace("~", "-").replace("ー", "-");
    current = current.replace("：", ":").replace("；", ":").replace(";", ":");
    current = current.replace(" ", "").replace("　", "");
    current = current.replace("（", "(").replace("）", ")");
    current = current
      .replace("０", "0")
      .replace("１", "1")
      .replace("２", "2")
      .replace("３", "3")
      .replace("４", "4")
      .replace("５", "5")
      .replace("６", "6")
      .replace("７", "7")
      .replace("８", "8")
      .replace("９", "9");
    current = current
      .replace(/Mon/g, "月")
      .replace(/Tue/g, "火")
      .replace(/Wed/g, "水")
      .replace(/Thu/g, "木")
      .replace(/Fri/g, "金");
    current = current.replace("✖", "x").replace("×", "x");
    if (previous === current) {
      return current;
    }
    previous = current;
  }
}

// text の最初の「)」より後ろの部分を，前後の空白を除いて返す．「)」がなければ空文字を返す
export function textAfterClosingParen(text: string): string {
  const index = text.indexOf(")");
  return index !== -1 ? text.slice(index + 1).trim() : "";
}
