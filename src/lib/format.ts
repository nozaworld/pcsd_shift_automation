// シートに書く文字列の整形．

// シートに書く日付・営業時間の表記を揃える．
// 全角の記号・数字を半角に，英語の曜日を日本語に置き換え，空白を除く．
// 1回の replace は最初の1か所だけを置き換えるので，結果が変わらなくなるまで繰り返す．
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

// 全角の数字・ｘ・コロン・スラッシュ・括弧を半角にする．
export function toHalfWidth(text: string): string {
  return text
    .replace(/[０-９ｘＸ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ":")
    .replace(/／/g, "/")
    .replace(/（/g, "(")
    .replace(/）/g, ")");
}
