import { monthDayKeyOf } from "../src/lib/date";
import { parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import { parseShiftReply } from "../src/reply/replyText";
import { type Member, type PlanDay, planShifts } from "../src/schedule/plan";
import { parseShiftCell } from "./shiftRules";

export type Column = {
  member: Member;
  grade: string;
  values: Map<string, string>;
};

export type Row = {
  label: string;
  key: string;
  hours: string;
  shift: string;
};

export type Result = { columns: Column[]; rows: Row[] };

const REPLY_HEADING_REGEX = /^\[返信 (\S+) (\S+) (経験者|研修生)\]$/;

function sections(text: string): { heading: string; body: string }[] {
  const result: { heading: string; body: string[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      result.push({ heading: line.trim(), body: [] });
    } else {
      result[result.length - 1]?.body.push(line);
    }
  }
  return result.map(({ heading, body }) => ({ heading, body: body.join("\n") }));
}

export type Planner = (members: readonly Member[], days: readonly PlanDay[]) => string[];

export function parseFixture(text: string): {
  days: { label: string; key: string; hours: string }[];
  columns: Column[];
  planDays: PlanDay[];
} {
  const parts = sections(text);
  const hoursPart = parts.find((p) => p.heading === "[営業時間]");
  if (!hoursPart) throw new Error("[営業時間] の節がありません。");
  const days = hoursPart.body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const [label = "", hours = ""] = line.split(/\s+/);
      const key = monthDayKeyOf(label);
      if (key === null) throw new Error(`営業時間の行の日付を読めません: ${line}`);
      return { label, key, hours };
    });

  const hoursByKey = new Map(days.map(({ key, hours }) => [key, hours]));
  const columns = new Map<string, Column>();
  for (const part of parts) {
    const match = part.heading.match(REPLY_HEADING_REGEX);
    if (!match) continue;
    const [, name = "", grade = "", kind = ""] = match;
    const values = parseShiftReply(part.body, hoursByKey);
    if (!values) throw new Error(`${name} の返信に破線で囲まれた部分がありません。`);
    const previous = columns.get(name);
    columns.set(name, {
      member: {
        id: previous?.member.id ?? columns.size + 3,
        name,
        isTrainee: kind === "研修生",
        isFirstYear: grade === "1年",
      },
      grade,
      values,
    });
  }

  const columnList = [...columns.values()];
  const planDays: PlanDay[] = days.map(({ key, hours }) => {
    const availability = new Map<number, TimeRange[]>();
    for (const { member, values } of columnList) {
      const ranges = parseTimeRanges(values.get(key) ?? "");
      if (ranges) availability.set(member.id, ranges);
    }
    return { hours, availability };
  });
  return { days, columns: columnList, planDays };
}

export function runFixture(text: string, plan: Planner = planShifts): Result {
  const { days, columns, planDays } = parseFixture(text);
  const shifts = plan(
    columns.map((c) => c.member),
    planDays,
  );
  return {
    columns,
    rows: days.map((day, i) => ({ ...day, shift: shifts[i] ?? "" })),
  };
}

function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ -~]/.test(char) ? 1 : 2;
  return width;
}

function overlapMinutes(a: TimeRange[], b: TimeRange[]): number {
  let minutes = 0;
  for (const x of a) {
    for (const y of b) minutes += Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start));
  }
  return minutes;
}

function memberMinutes(result: Result): Map<string, { submitted: number; worked: number }> {
  const minutes = new Map(result.columns.map((c) => [c.member.name, { submitted: 0, worked: 0 }]));
  for (const row of result.rows) {
    const hours = parseTimeRanges(row.hours);
    if (!hours) continue;
    for (const c of result.columns) {
      const ranges = parseTimeRanges(c.values.get(row.key) ?? "");
      const entry = minutes.get(c.member.name);
      if (ranges && entry) entry.submitted += overlapMinutes(ranges, hours);
    }
    const cell = parseShiftCell(row.shift);
    for (const s of [...(cell?.staff ?? []), ...(cell?.training ?? [])]) {
      const entry = minutes.get(s.name);
      if (entry) entry.worked += s.end - s.start;
    }
  }
  return minutes;
}

export function renderTable(header: string[], groups: string[][][]): string {
  const rows = [header, ...groups.flat()];
  const widths = header.map((_, i) => Math.max(...rows.map((r) => displayWidth(r[i] ?? ""))));
  const line = (cells: string[]): string =>
    cells
      .map((cell, i) =>
        i === cells.length - 1 ? cell : cell + " ".repeat((widths[i] ?? 0) - displayWidth(cell)),
      )
      .join(" | ");
  const separator = widths.map((w) => "-".repeat(w)).join("-+-");
  return [line(header), ...groups.flatMap((group) => [separator, ...group.map(line)])].join("\n");
}

export function formatTable(result: Result): string {
  const header = [
    "日付",
    "営業時間",
    ...result.columns.map(
      (c) => `${c.member.name}(${c.grade}${c.member.isTrainee ? "・研修生" : ""})`,
    ),
  ];
  const body = result.rows.map((row) => [
    row.label,
    row.hours,
    ...result.columns.map((c) => c.values.get(row.key) ?? ""),
  ]);
  const minutes = memberMinutes(result);
  const totals = result.columns.map(
    (c) => minutes.get(c.member.name) ?? { submitted: 0, worked: 0 },
  );
  const footer = [
    ["出した時間", "", ...totals.map((t) => `${t.submitted}分`)],
    ["勤務時間", "", ...totals.map((t) => `${t.worked}分`)],
    [
      "採用率",
      "",
      ...totals.map((t) =>
        t.submitted === 0 ? "-" : `${Math.round((t.worked / t.submitted) * 100)}%`,
      ),
    ],
  ];
  const submissions = renderTable(header, [body, footer]);
  const shifts = renderTable(
    ["日付", "シフト"],
    [result.rows.map((row) => [row.label, row.shift])],
  );
  return `${submissions}\n\n${shifts}`;
}
