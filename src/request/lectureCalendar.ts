// 名古屋大学多元数理の学年暦から，授業の予定が通常と異なる平日の注記を取得する．
// 注記はメールの補足なので，取得や解析に失敗してもログに残すだけにし，メールは注記なしで送る．

import { fiscalYearOf } from "../lib/date";
import { errorMessage } from "../lib/error";
import { buildLectureNotes, type CalendarDay, parseLectureCalendar } from "./lectureCalendarPage";

// start の0時から end の終わりまでの平日について，注記を日付順に返す．
// 期間が年度をまたぐ場合は，両方の年度の学年暦を読む．失敗した年度の分は注記に含めない．
export function fetchIrregularLectureDays(start: Date, end: Date): string[] {
  try {
    const from = new Date(start);
    from.setHours(0, 0, 0, 0);
    const to = new Date(end);
    to.setHours(23, 59, 59, 999);

    const days = new Map<string, CalendarDay>();
    for (const fiscalYear of new Set([fiscalYearOf(from), fiscalYearOf(to)])) {
      for (const [key, day] of fetchLectureCalendar(fiscalYear)) {
        days.set(key, day);
      }
    }

    const notes = buildLectureNotes(days, from, to);
    console.log(`対象期間の学年暦の注記（${notes.length}件）: ${JSON.stringify(notes)}`);
    return notes;
  } catch (e) {
    console.error(`学年暦の注記を作れませんでした: ${errorMessage(e)}`);
    return [];
  }
}

// fiscalYear 年度の学年暦のページを取得して読む．取得に失敗したらログに残し，空の結果を返す．
function fetchLectureCalendar(fiscalYear: number): Map<string, CalendarDay> {
  const url = `https://www.math.nagoya-u.ac.jp/ja/education/${fiscalYear}/calendar.html`;
  try {
    // 学年暦のページは EUC-JP で書かれている．
    const html = UrlFetchApp.fetch(url).getContentText("EUC-JP");
    const days = parseLectureCalendar(html, fiscalYear);
    if (days.size === 0) {
      console.warn(`${url} から学年暦の表が見つかりませんでした。`);
    }
    return days;
  } catch (e) {
    console.error(`${fiscalYear}年度の学年暦の取得に失敗しました: ${errorMessage(e)}`);
    return new Map();
  }
}
