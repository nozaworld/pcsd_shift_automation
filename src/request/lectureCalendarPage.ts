import { addDays, formatMonthDayWithWeekday, isWeekend, WEEKDAYS_JA } from "../lib/date";

const LECTURE_WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const CALENDAR_TABLE_REGEX = /<table[^>]*class="class-calendar"[^>]*>([\s\S]*?)<\/table>/g;
const MONTH_REGEX = /<th[^>]*>\s*(\d+)月\s*<\/th>/;
const ROW_REGEX = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
const CELL_REGEX = /<td(?:\s+class="([^"]*)")?[^>]*>([\s\S]*?)<\/td>/g;
const REMARK_LIST_REGEX = /<ul[^>]*class="remark"[^>]*>([\s\S]*?)<\/ul>/g;
const REMARK_REGEX =
  /<li[^>]*>\s*<span[^>]*class="datebox"[^>]*>\s*(\d+)月(\d+)日\s*<\/span>([\s\S]*?)<\/li>/g;

export type CalendarDay = {
  date: Date;
  classes: string[];
  remarks: string[];
};

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function dateInFiscalYear(fiscalYear: number, month: number, day: number): Date {
  return new Date(month >= 4 ? fiscalYear : fiscalYear + 1, month - 1, day);
}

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

export function buildLectureNotes(days: Map<string, CalendarDay>, from: Date, to: Date): string[] {
  const notes: string[] = [];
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
