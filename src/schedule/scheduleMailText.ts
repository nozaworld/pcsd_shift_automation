import { toHalfWidth } from "../lib/format";
import { buildHtmlBody, buildMailBody } from "../lib/mailBody";
import { ORGANIZATION_NAME, ORGANIZATION_SHORT_NAME } from "../lib/organization";
import { formatTime, parseTimeRanges, type TimeRange } from "../lib/timeRange";
import { type ProgressLine, periodSection } from "../training/progressText";

export type ScheduleDay = {
  label: string;
  hours: string;
  shift: string;
};

const GAP_NOTICE_MINUTES = 90;
const GAP_NOTICE =
  "店頭に入る人がいない時間が，一定時間以上続くところがあります．" +
  "都合のつく方は，連絡した上でぜひ入っていただけると助かります．";
const NO_STAFF = "なし";
const STAFF_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s/;

function staffRanges(shift: string): TimeRange[] | null {
  const text = toHalfWidth(shift)
    .replace(/（研修：.*）$/, "")
    .trim();
  if (text === NO_STAFF) return [];
  const ranges: TimeRange[] = [];
  for (const part of text.split("，")) {
    const match = part.trim().match(STAFF_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = ""] = match;
    ranges.push({ start: Number(sh) * 60 + Number(sm), end: Number(eh) * 60 + Number(em) });
  }
  return ranges;
}

function uncovered(hours: readonly TimeRange[], ranges: readonly TimeRange[]): TimeRange[] {
  const gaps: TimeRange[] = [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  for (const range of hours) {
    let cursor = range.start;
    for (const r of sorted) {
      if (r.end <= cursor || r.start >= range.end) continue;
      if (cursor < r.start) gaps.push({ start: cursor, end: r.start });
      cursor = Math.max(cursor, r.end);
    }
    if (cursor < range.end) gaps.push({ start: cursor, end: range.end });
  }
  return gaps;
}

export function findStaffGaps(days: readonly ScheduleDay[]): {
  lines: string[];
  unreadable: string[];
} {
  const lines: string[] = [];
  const unreadable: string[] = [];
  for (const day of days) {
    const hours = parseTimeRanges(day.hours);
    if (!hours) continue;
    const ranges = staffRanges(day.shift);
    if (!ranges) {
      unreadable.push(day.label);
      continue;
    }
    for (const gap of uncovered(hours, ranges)) {
      if (gap.end - gap.start < GAP_NOTICE_MINUTES) continue;
      lines.push(`・${day.label} ${formatTime(gap.start)}-${formatTime(gap.end)}`);
    }
  }
  return { lines, unreadable };
}

export type MailBody = { body: string; htmlBody?: string };

function withHtml(body: string, training: readonly ProgressLine[]): MailBody {
  const highlighted = training.filter((l) => l.finishes).map((l) => l.text);
  return highlighted.length > 0 ? { body, htmlBody: buildHtmlBody(body, highlighted) } : { body };
}

export function buildConfirmMail(
  days: readonly ScheduleDay[],
  sheetUrl: string,
  training: readonly ProgressLine[],
): { subject: string } & MailBody {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const period = `${first.label}~${last.label}`;
  const separator = "＝＝＝＝＝＝＝＝＝＝";
  const body =
    `シフト担当の皆様\n\n${period}のシフトを作りました．\n` +
    "シートで内容を確かめ，必要なら直してから，\n" +
    `「${ORGANIZATION_SHORT_NAME}」メニューの「シフトを送る」で送ってください．\n` +
    `シート: ${sheetUrl}\n\n` +
    "今の内容で送ると，次の本文が届きます．\n\n" +
    `${separator}\n${buildShiftScheduleMail(days, training).body}\n${separator}`;
  return {
    subject: `【${ORGANIZATION_NAME}】${period}のシフトの確認のお願い`,
    ...withHtml(body, training),
  };
}

export function buildShiftScheduleMail(
  days: readonly ScheduleDay[],
  training: readonly ProgressLine[],
): MailBody {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const { lines } = findStaffGaps(days);
  const section = periodSection(training);
  const notes =
    (lines.length > 0 ? `\n\n${GAP_NOTICE}\n${lines.join("\n")}` : "") +
    (section === "" ? "" : `\n\n${section}`);
  const body = buildMailBody(
    `${first.label}~${last.label}のシフトをお送りします．`,
    days.map(({ label, shift }) => `${label} ${shift}`),
    notes,
  );
  return withHtml(body, training);
}
