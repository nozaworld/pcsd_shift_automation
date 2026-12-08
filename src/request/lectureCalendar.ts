import { fiscalYearOf } from "../lib/date";
import { errorMessage } from "../lib/error";
import { buildLectureNotes, type CalendarDay, parseLectureCalendar } from "./lectureCalendarPage";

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

function fetchLectureCalendar(fiscalYear: number): Map<string, CalendarDay> {
  const url = `https://www.math.nagoya-u.ac.jp/ja/education/${fiscalYear}/calendar.html`;
  try {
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
