// 名古屋大学多元数理の学年暦から，曜日と開講授業が一致しない日（イレギュラー日）を取得する

import { fiscalYearOf, isWeekend } from "./date";
import { errorMessage } from "./error";

// 学年暦の1日分のイレギュラー日
type LectureDay = {
  date: Date;
  // メールに書く説明．例: 「11/26(水)秋2期 月曜日開講授業日」
  info: string;
};

// start の0時から end の終わりまでにある平日のイレギュラー日の説明を，日付順に返す．
// 期間が年度をまたぐ場合は，両方の年度の学年暦を読む
export function fetchIrregularLectureDays(start: Date, end: Date): string[] {
  const from = new Date(start);
  from.setHours(0, 0, 0, 0);
  const to = new Date(end);
  to.setHours(23, 59, 59, 999);

  const fiscalYears = new Set([fiscalYearOf(from), fiscalYearOf(to)]);
  const days = [...fiscalYears]
    .flatMap(fetchLectureCalendar)
    .filter(({ date }) => date >= from && date <= to && !isWeekend(date))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const result = days.map(({ info }) => info);
  console.log(`対象期間のイレギュラー日（${result.length}件）: ${JSON.stringify(result)}`);
  return result;
}

// fiscalYear 年度の学年暦のページから，春・秋の1・2期の「○曜日開講授業日」と「全授業の予備日」を返す．
// 取得に失敗したら空の配列を返す
function fetchLectureCalendar(fiscalYear: number): LectureDay[] {
  const url = `https://www.math.nagoya-u.ac.jp/ja/education/${fiscalYear}/calendar.html`;
  console.log(`学年暦を取得します: ${url}`);

  try {
    // 学年暦のページは EUC-JP で書かれている
    const html = UrlFetchApp.fetch(url).getContentText("EUC-JP");
    const days: LectureDay[] = [];

    for (const [, table = ""] of html.matchAll(
      /<table[^>]*class="no-border"[^>]*>([\s\S]*?)<\/table>/gi,
    )) {
      for (const [, row = ""] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
        // 各セルからタグを除いた文字列を取り出す
        const cells = Array.from(row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi), ([, cell = ""]) =>
          cell.replace(/<[^>]*>/g, "").trim(),
        );

        // 日付と説明の2列の行だけを扱う
        const [dateText, infoText] = cells;
        if (cells.length !== 2 || dateText === undefined || infoText === undefined) continue;

        const dateMatch = dateText.match(/(\d+)月(\d+)日\((.)\)/);
        if (!dateMatch) continue;
        const [, month = "", day = "", weekday = ""] = dateMatch;

        if (
          /(春|秋)(1|2)期/.test(infoText) &&
          (/(月|火|水|木|金)曜日開講授業日/.test(infoText) || /全授業の予備日/.test(infoText))
        ) {
          // 学年暦の日付は年を持たないので，4月以降はその年度の年，1〜3月は翌年とする
          const year = Number(month) >= 4 ? fiscalYear : fiscalYear + 1;
          const cleanInfo = infoText.replace(/\s*※予備日ではありません\s*/g, "");
          days.push({
            date: new Date(year, Number(month) - 1, Number(day)),
            info: `${month}/${day}(${weekday})${cleanInfo}`,
          });
        }
      }
    }

    return days;
  } catch (e) {
    console.error(`${fiscalYear}年度の学年暦の取得に失敗しました: ${errorMessage(e)}`);
    return [];
  }
}
