// 生協のページから南部購買（ＰＣサポート）の営業予定を取得する．

import { formatDate } from "../lib/date";
import { errorMessage } from "../lib/error";
import { DEFAULT_SHIFT_MARGIN_MINUTES } from "../lib/timeRange";
import { hoursToShiftInfo, parseLegend } from "./shopHours";

const SHOP_SCHEDULE_URL_BASE = "https://www.nucoop.jp/shop/schedule_";

// 営業予定の表から南部購買（ＰＣサポート）の部分だけを取り出す正規表現．
const SHOP_TABLE_REGEX =
  /<div class="shop_table">\s*<h3[^>]*>南部購買（ＰＣサポート）<\/h3>[\s\S]*?<\/table>[\s\S]*?<\/div>/;

// 表の各日の「日付の数字」と直後の記号（◎○△×）を取り出す正規表現．
const DAY_REGEX = /<span class="num">(\d+)<\/span>(.)/g;

// ページに営業予定がない日に書く文字列．
export const NO_SCHEDULE_INFO = "休業 (スケジュール情報なし)";

// 日付から営業予定を引くときのキー（yyyyMMdd）．
export function scheduleKey(date: Date): string {
  return formatDate(date, "yyyyMMdd");
}

// dates を含む月の営業予定のページを取得し，scheduleKey からシフトの時間への対応を返す．
// シフトの時間は，その月のページの凡例に書かれた営業時間から求める．凡例にない記号の日は「エラー」にする．
// marginMinutes は営業時間の余白（分）．取得や解析に失敗した月は，ログを出して飛ばす．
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
      // 凡例は月ごとに変わりうるので，月ごとに読む．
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
