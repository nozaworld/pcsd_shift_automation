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

export function toHalfWidth(text: string): string {
  return text
    .replace(/[０-９ｘＸ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ":")
    .replace(/／/g, "/")
    .replace(/（/g, "(")
    .replace(/）/g, ")");
}
