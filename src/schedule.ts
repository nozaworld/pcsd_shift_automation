// 生協のページから南部購買（ＰＣサポート）の営業予定を取得する

import { errorMessage } from "./format";

const SHOP_SCHEDULE_URL_BASE = "https://www.nucoop.jp/shop/schedule_";

// 営業予定の表から南部購買（ＰＣサポート）の部分だけを取り出す正規表現
const SHOP_TABLE_REGEX =
  /<div class="shop_table">\s*<h3[^>]*>南部購買（ＰＣサポート）<\/h3>[\s\S]*?<\/table>[\s\S]*?<\/div>/;

// 表の各日の「日付の数字」と直後の記号（◎○△×）を取り出す正規表現
const DAY_REGEX = /<span class="num">(\d+)<\/span>(.)/g;

// shiftDates を含む月の営業予定のページを取得し，日付（yyyyMMdd）から記号への対応を返す．
// 取得や解析に失敗した月は，ログを出して飛ばす
export function fetchShopSchedule(shiftDates: Date[]): Record<string, string> {
  const allScheduleData: Record<string, string> = {};

  const monthsToFetch = new Set<string>();
  for (const date of shiftDates) {
    monthsToFetch.add(`${date.getFullYear()}${`0${date.getMonth() + 1}`.slice(-2)}`);
  }

  for (const monthStr of monthsToFetch) {
    const url = `${SHOP_SCHEDULE_URL_BASE}${monthStr}.html`;
    try {
      const response = UrlFetchApp.fetch(url).getContentText();

      const shopTableMatch = response.match(SHOP_TABLE_REGEX);
      if (!shopTableMatch) {
        console.warn(`URL: ${url} から店舗営業予定テーブルが見つかりませんでした。`);
        continue;
      }
      const tableHtml = shopTableMatch[0];

      const year = Number.parseInt(monthStr.substring(0, 4), 10);
      const month = Number.parseInt(monthStr.substring(4, 6), 10);

      for (const match of tableHtml.matchAll(DAY_REGEX)) {
        const [, dayText = "", symbol = ""] = match;
        const day = Number.parseInt(dayText, 10);
        const dateKey = Utilities.formatDate(
          new Date(year, month - 1, day),
          Session.getScriptTimeZone(),
          "yyyyMMdd",
        );
        allScheduleData[dateKey] = symbol;
      }
    } catch (e) {
      console.error(`URL: ${url} の取得または解析に失敗しました: ${errorMessage(e)}`);
    }
  }

  return allScheduleData;
}

// 営業予定の記号を，メールに書く営業時間に変換する．symbol が undefined なら予定がない日として扱う
export function toShiftInfo(symbol: string | undefined): string {
  if (symbol === undefined) {
    return "休業 (スケジュール情報なし)";
  }
  switch (symbol) {
    case "◎":
      return "9:45-15:15";
    case "○":
      return "10:45-15:15";
    case "△":
      return "9:45-15:15";
    case "×":
      return "休業";
    default:
      return "エラー";
  }
}
