// スプレッドシートの「PCSD」メニューと，使い方のサイドバー．

import { ORGANIZATION_SHORT_NAME } from "../lib/organization";

// スプレッドシートを開いたときに GAS が呼ぶ（シンプルトリガー）．「PCSD」メニューを足す．
export function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu(ORGANIZATION_SHORT_NAME)
    .addItem("使い方", "showUsage")
    .addItem("シフトを作り直す", "remakeShiftPlanFromMenu")
    .addItem("シフトを送る", "sendShiftScheduleFromMenu")
    .addItem("カレンダーを作る", "createShiftCalendarFromMenu")
    .addItem("トリガーを設定する", "installHourlyTrigger")
    .addToUi();
}

// 使い方（usage.html）をサイドバーに表示する．
export function showUsage(): void {
  const html = HtmlService.createHtmlOutputFromFile("usage").setTitle("使い方");
  SpreadsheetApp.getUi().showSidebar(html);
}
