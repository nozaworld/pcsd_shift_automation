import { addDays } from "../lib/date";

export type TrainingDay = { date: Date; minutes: number };

export type TrainingRule = { goalMinutes: number; testMinutes: number | null };

export type TraineeRecord = {
  name: string;
  priorMinutes: number;
  days: readonly TrainingDay[];
};

type Progress = {
  totalMinutes: number;
  reached: boolean;
  testDates: Date[];
  testedMinutes: number;
  finishedOn: Date | null;
};

export type ProgressLine = { text: string; finishes: boolean };

const HEADING = "研修生の研修時間";

export function formatHours(minutes: number): string {
  return `${Number((minutes / 60).toFixed(2))}時間`;
}

function monthDay(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function minutesByDate(days: readonly TrainingDay[]): TrainingDay[] {
  const byTime = new Map<number, number>();
  for (const { date, minutes } of days) {
    byTime.set(date.getTime(), (byTime.get(date.getTime()) ?? 0) + minutes);
  }
  return [...byTime]
    .sort(([a], [b]) => a - b)
    .map(([time, minutes]) => ({ date: new Date(time), minutes }));
}

export function progressBefore(record: TraineeRecord, rule: TrainingRule, before: Date): Progress {
  const progress: Progress = {
    totalMinutes: record.priorMinutes,
    reached: record.priorMinutes >= rule.goalMinutes,
    testDates: [],
    testedMinutes: 0,
    finishedOn: null,
  };
  for (const { date, minutes } of minutesByDate(record.days)) {
    if (date >= before) break;
    progress.totalMinutes += minutes;
    if (!progress.reached) {
      progress.reached = progress.totalMinutes >= rule.goalMinutes;
      continue;
    }
    if (rule.testMinutes === null || progress.finishedOn) continue;
    progress.testDates.push(date);
    progress.testedMinutes += minutes;
    if (progress.testedMinutes >= rule.testMinutes) progress.finishedOn = date;
  }
  return progress;
}

function nextTestNote(progress: Progress, rule: TrainingRule): string {
  if (!progress.reached || rule.testMinutes === null || progress.finishedOn) return "";
  if (progress.testedMinutes === 0) return "，次の勤務が研修終了テスト";
  const rest = formatHours(rule.testMinutes - progress.testedMinutes);
  return `，次の勤務も研修終了テスト（残り${rest}）`;
}

export function startLines(
  records: readonly TraineeRecord[],
  rule: TrainingRule,
  first: Date,
): ProgressLine[] {
  return records.map((record) => {
    const progress = progressBefore(record, rule, first);
    const total = `・${record.name} ${formatHours(progress.totalMinutes)}`;
    if (progress.finishedOn) {
      return { text: `${total}，テスト終了の見込み，今回から経験者`, finishes: true };
    }
    const rest = progress.reached
      ? ""
      : `（残り${formatHours(rule.goalMinutes - progress.totalMinutes)}）`;
    return { text: `${total}${rest}${nextTestNote(progress, rule)}`, finishes: false };
  });
}

export function periodLines(
  records: readonly TraineeRecord[],
  rule: TrainingRule,
  first: Date,
  last: Date,
): ProgressLine[] {
  return records.map((record) => {
    const start = progressBefore(record, rule, first);
    const end = progressBefore(record, rule, addDays(last, 1));
    const tests = end.testDates.filter((date) => date >= first).map(monthDay);
    const text =
      `・${record.name} 開始時（${monthDay(first)}）${formatHours(start.totalMinutes)}` +
      ` → 終了時（${monthDay(last)}）${formatHours(end.totalMinutes)}` +
      (tests.length > 0 ? `，テスト ${tests.join("・")}` : "") +
      (end.finishedOn ? "，次の募集から経験者" : nextTestNote(end, rule));
    return { text, finishes: end.finishedOn !== null };
  });
}

export function startSection(lines: readonly ProgressLine[], first: Date): string {
  if (lines.length === 0) return "";
  return `${HEADING}（${monthDay(first)}の開始時の見込み）\n${lines.map((l) => l.text).join("\n")}`;
}

export function periodSection(lines: readonly ProgressLine[]): string {
  if (lines.length === 0) return "";
  return `${HEADING}（見込み）\n${lines.map((l) => l.text).join("\n")}`;
}
