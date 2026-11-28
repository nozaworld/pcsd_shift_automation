// 生協の営業予定と多元数理の学年暦の今のページを通信で読み，指定した期間の平日の
// シフトの時間と学年暦の注記をターミナルに表示して，ページの形が読み取りのコードと合っているかを確かめる．
// CI では動かさない．pnpm test:live で手で動かす．期間は環境変数の FROM と TO（例: 2026-12-07）で指定する．

import { beforeAll, describe, expect, test } from "vitest";
import { addDays, fiscalYearOf, formatMonthDayWithWeekday, isWeekend } from "../../src/lib/date";
import { fetchIrregularLectureDays } from "../../src/request/lectureCalendar";
import { parseLectureCalendar } from "../../src/request/lectureCalendarPage";
import { parseLegend } from "../../src/request/shopHours";
import { fetchShopSchedule, scheduleKey } from "../../src/request/shopSchedule";
import { renderTable } from "../fixture";
import { installGasStub, type Page, prefetchPages } from "./gasStub";

// src/request/shopSchedule.ts と src/request/lectureCalendar.ts が読むページの URL．
const shopUrl = (month: string) => `https://www.nucoop.jp/shop/schedule_${month}.html`;
const calendarUrl = (fiscalYear: number) =>
  `https://www.math.nagoya-u.ac.jp/ja/education/${fiscalYear}/calendar.html`;
// 営業予定の表の目印と，南部購買（ＰＣサポート）の表の見出し．
const SHOP_TABLE_MARK = 'class="shop_table"';
const SHOP_TABLE_REGEX = /<div class="shop_table">\s*<h3[^>]*>南部購買（ＰＣサポート）<\/h3>/;

// 「2026-12-07」の形の値を，その日の0時の Date にする．
function parseDay(name: string, value: string): Date {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error(`${name} は「2026-12-07」の形で指定してください: ${value}`);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

// 期間．指定がなければ，今月の1日から来月の末日までにする．
const today = new Date();
const from = process.env["FROM"]
  ? parseDay("FROM", process.env["FROM"])
  : new Date(today.getFullYear(), today.getMonth(), 1);
const to = process.env["TO"]
  ? parseDay("TO", process.env["TO"])
  : new Date(today.getFullYear(), today.getMonth() + 2, 0);

const weekdays: Date[] = [];
for (let date = new Date(from); date <= to; date = addDays(date, 1)) {
  if (!isWeekend(date)) weekdays.push(new Date(date));
}
const monthOf = (date: Date) =>
  `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}`;
const months = [...new Set(weekdays.map(monthOf))];
const fiscalYears = [...new Set([fiscalYearOf(from), fiscalYearOf(to)])];

let pages = new Map<string, Page>();
const textOf = (url: string, charset?: string) => {
  const page = pages.get(url);
  return page ? new TextDecoder(charset).decode(page.body) : "";
};
// 営業予定の表が1つもないページは，その月の営業予定がまだ公開されていないページである．
const isShopPublished = (month: string) => textOf(shopUrl(month)).includes(SHOP_TABLE_MARK);
// 学年暦は，まだ公開されていない年度のページの URL に 404 を返す．
const isCalendarPublished = (fiscalYear: number) =>
  pages.get(calendarUrl(fiscalYear))?.status !== 404;

beforeAll(async () => {
  pages = await prefetchPages([...months.map(shopUrl), ...fiscalYears.map(calendarUrl)]);
  installGasStub();
});

describe(`${formatMonthDayWithWeekday(from)}〜${formatMonthDayWithWeekday(to)} のページ`, () => {
  test("シフトの時間と学年暦の注記を表示する", () => {
    const schedule = fetchShopSchedule(weekdays);
    const notes = fetchIrregularLectureDays(from, to);
    const rows = weekdays.map((date) => {
      const label = formatMonthDayWithWeekday(date);
      const hours = isShopPublished(monthOf(date)) ? (schedule[scheduleKey(date)] ?? "") : "未公開";
      // その日から始まる注記を載せる．注記の先頭の「12/7(月) 」は日付の列と重なるので除く．
      const note = notes
        .filter((n) => n.startsWith(label))
        .map((n) => n.replace(`${label} `, ""))
        .join("，");
      return [label, hours, note];
    });
    const unpublished = [
      ...months.filter((m) => !isShopPublished(m)).map((m) => `生協 ${m}`),
      ...fiscalYears.filter((y) => !isCalendarPublished(y)).map((y) => `学年暦 ${y}年度`),
    ];
    console.log(
      [
        "",
        renderTable(["日付", "シフトの時間", "学年暦の注記"], [rows]),
        "",
        `学年暦の注記（全${notes.length}件）: ${notes.join(" / ") || "なし"}`,
        `未公開のページ: ${unpublished.join("，") || "なし"}`,
        "",
      ].join("\n"),
    );
    expect(weekdays.length).toBeGreaterThan(0);
  });

  test.each(months)("生協の %s のページから南部購買の営業予定を読める", (month) => {
    if (!isShopPublished(month)) return;
    const html = textOf(shopUrl(month));
    expect(html, "南部購買（ＰＣサポート）の表が見つからない").toMatch(SHOP_TABLE_REGEX);
    const tableHtml = html.slice(html.search(SHOP_TABLE_REGEX));
    expect(Object.keys(parseLegend(tableHtml)).length, "凡例が見つからない").toBeGreaterThan(0);

    const days = weekdays.filter((date) => monthOf(date) === month);
    const schedule = fetchShopSchedule(days);
    const values = days.map((date) => [
      formatMonthDayWithWeekday(date),
      schedule[scheduleKey(date)],
    ]);
    expect(
      values.filter(([, value]) => value === undefined).map(([label]) => label),
      "営業予定の値がない日",
    ).toEqual([]);
    expect(
      values.filter(([, value]) => value === "エラー").map(([label]) => label),
      "凡例にない記号の日",
    ).toEqual([]);
  });

  test.each(fiscalYears)("学年暦の %s 年度のページから月ごとの表を読める", (fiscalYear) => {
    if (!isCalendarPublished(fiscalYear)) return;
    const url = calendarUrl(fiscalYear);
    expect(pages.get(url)?.status, `${url} の応答の状態`).toBe(200);
    // 学年暦のページは EUC-JP で書かれている．
    const days = parseLectureCalendar(textOf(url, "EUC-JP"), fiscalYear);
    expect(days.size, "学年暦の表から日付が見つからない").toBeGreaterThan(0);
  });
});
