import { formatDate } from "../lib/date";
import { errorMessage } from "../lib/error";
import { DEFAULT_SHIFT_MARGIN_MINUTES } from "../lib/timeRange";
import { hoursToShiftInfo, parseLegend } from "./shopHours";

const SHOP_SCHEDULE_URL_BASE = "https://www.nucoop.jp/shop/schedule_";

const SHOP_TABLE_REGEX =
  /<div class="shop_table">\s*<h3[^>]*>南部購買（ＰＣサポート）<\/h3>[\s\S]*?<\/table>[\s\S]*?<\/div>/;

const DAY_REGEX = /<span class="num">(\d+)<\/span>(.)/g;

export const NO_SCHEDULE_INFO = "休業 (スケジュール情報なし)";

export function scheduleKey(date: Date): string {
  return formatDate(date, "yyyyMMdd");
}

export function fetchShopSchedule(
  dates: readonly Date[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): Record<string, string> {
  const schedule: Record<string, string> = {};

  const months = new Set(dates.map((date) => formatDate(date, "yyyyMM")));
  for (const month of months) {
    const url = `${SHOP_SCHEDULE_URL_BASE}${month}.html`;
    try {
      const tableHtml = UrlFetchApp.fetch(url).getContentText().match(SHOP_TABLE_REGEX)?.[0];
      if (!tableHtml) {
        console.warn(`URL: ${url} から店舗営業予定テーブルが見つかりませんでした。`);
        continue;
      }
      const legend = parseLegend(tableHtml);
      const year = Number(month.slice(0, 4));
      const monthIndex = Number(month.slice(4, 6)) - 1;

      for (const [, day = "", symbol = ""] of tableHtml.matchAll(DAY_REGEX)) {
        const hours = legend[symbol];
        schedule[scheduleKey(new Date(year, monthIndex, Number(day)))] =
          hours === undefined ? "エラー" : hoursToShiftInfo(hours, marginMinutes);
      }
    } catch (e) {
      console.error(`URL: ${url} の取得または解析に失敗しました: ${errorMessage(e)}`);
    }
  }

  return schedule;
}
