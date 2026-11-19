// 学年暦のページ（月ごとのカレンダーの表）から，授業の予定が通常と異なる平日の注記を作る．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { addDays, formatMonthDayWithWeekday, isWeekend } from "../lib/date";

// セルの class に書かれる，その日に開講する曜日の授業．
const LECTURE_WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAYS_JA = ["日", "月", "火", "水", "木", "金", "土"];

// 月ごとのカレンダーの表．
const CALENDAR_TABLE_REGEX = /<table[^>]*class="class-calendar"[^>]*>([\s\S]*?)<\/table>/g;
// 表の見出しの月（例: <th rowspan="6">4月</th>）．
const MONTH_REGEX = /<th[^>]*>\s*(\d+)月\s*<\/th>/;
const ROW_REGEX = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
// 日付のセル．class は省略されることがある．
const CELL_REGEX = /<td(?:\s+class="([^"]*)")?[^>]*>([\s\S]*?)<\/td>/g;
// 各学期の表の下の注記（例: <li><span class="datebox">6月11日</span>　午後から休講</li>）．
const REMARK_LIST_REGEX = /<ul[^>]*class="remark"[^>]*>([\s\S]*?)<\/ul>/g;
const REMARK_REGEX =
  /<li[^>]*>\s*<span[^>]*class="datebox"[^>]*>\s*(\d+)月(\d+)日\s*<\/span>([\s\S]*?)<\/li>/g;

// 学年暦の1日分の情報．
export type CalendarDay = {
  date: Date;
  // セルの class（例: ["hol", "mon"]）．
  classes: string[];
  // ページの注記（例: 「午後から休講」）．
  remarks: string[];
};

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

// 学年暦の日付は年を持たないので，4月以降はその年度の年，1〜3月は翌年とする．
function dateInFiscalYear(fiscalYear: number, month: number, day: number): Date {
  return new Date(month >= 4 ? fiscalYear : fiscalYear + 1, month - 1, day);
}

// fiscalYear 年度の学年暦のページから，日付ごとのセルの class と注記を読む．
export function parseLectureCalendar(html: string, fiscalYear: number): Map<string, CalendarDay> {
  const days = new Map<string, CalendarDay>();
  const dayOf = (date: Date): CalendarDay => {
    const key = dayKey(date);
    const existing = days.get(key);
    if (existing) return existing;
    const created: CalendarDay = { date, classes: [], remarks: [] };
    days.set(key, created);
    return created;
  };

  for (const [, table = ""] of html.matchAll(CALENDAR_TABLE_REGEX)) {
    const month = Number(table.match(MONTH_REGEX)?.[1]);
    if (!month) continue;
    for (const [, row = ""] of table.matchAll(ROW_REGEX)) {
      // 1行は日曜日から土曜日までの7つのセルで，空のセルにも td がある．
      for (const [, classText = "", text = ""] of row.matchAll(CELL_REGEX)) {
        const day = Number(text.replace(/<[^>]*>/g, "").trim());
        if (!day) continue;
        dayOf(dateInFiscalYear(fiscalYear, month, day)).classes = classText
          .split(/\s+/)
          .filter((c) => c !== "");
      }
    }
  }

  for (const [, list = ""] of html.matchAll(REMARK_LIST_REGEX)) {
    for (const [, month = "", day = "", text = ""] of list.matchAll(REMARK_REGEX)) {
      const remark = text.replace(/<[^>]*>/g, "").trim();
      if (remark !== "") {
        dayOf(dateInFiscalYear(fiscalYear, Number(month), Number(day))).remarks.push(remark);
      }
    }
  }

  return days;
}

// 1日分の注記の内容を返す．通常どおりの日は空の配列を返す．
function describeDay({ date, classes, remarks }: CalendarDay): string[] {
  const items: string[] = [];
  const lectureWeekday = LECTURE_WEEKDAYS.findIndex((w) => classes.includes(w));
  const isHoliday = classes.includes("hol") || classes.includes("shol");

  if (lectureWeekday !== -1) {
    if (isHoliday) {
      items.push("祝日授業日");
    }
    if (lectureWeekday !== date.getDay()) {
      items.push(`${WEEKDAYS_JA[lectureWeekday]}曜日開講授業日`);
    }
  } else if (classes.includes("none") || isHoliday) {
    items.push("授業なし");
  }
  return [...items, ...remarks];
}

// from から to までの平日について，授業の予定が通常と異なる日の注記を日付順に返す．
// 休業期間（vacation）は，続いた日をまとめて1行にする．
export function buildLectureNotes(days: Map<string, CalendarDay>, from: Date, to: Date): string[] {
  const notes: string[] = [];
  // 今まとめている休業期間の最初と最後の平日．
  let vacation: { first: Date; last: Date } | null = null;
  const closeVacation = () => {
    if (vacation) {
      notes.push(
        `${formatMonthDayWithWeekday(vacation.first)}〜${formatMonthDayWithWeekday(vacation.last)} 休業期間（授業なし）`,
      );
      vacation = null;
    }
  };

  for (let date = new Date(from); date <= to; date = addDays(date, 1)) {
    const day = days.get(dayKey(date));
    if (day?.classes.includes("vacation")) {
      // 土日も休業期間に含まれるので，土日を挟んでも同じ期間として続ける．
      if (!isWeekend(date)) {
        vacation = vacation ? { first: vacation.first, last: date } : { first: date, last: date };
      }
      if (day.remarks.length > 0 && !isWeekend(date)) {
        notes.push(`${formatMonthDayWithWeekday(date)} ${day.remarks.join("，")}`);
      }
      continue;
    }
    closeVacation();
    if (!day || isWeekend(date)) continue;
    const items = describeDay(day);
    if (items.length > 0) {
      notes.push(`${formatMonthDayWithWeekday(date)} ${items.join("，")}`);
    }
  }
  closeVacation();
  return notes;
}
