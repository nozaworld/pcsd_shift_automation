// 作ったシフトを知らせるメールの本文を組み立てる．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { toHalfWidth } from "../lib/format";
import { buildMailBody } from "../lib/mailBody";
import { ORGANIZATION_NAME, ORGANIZATION_SHORT_NAME } from "../lib/organization";
import { formatTime, parseTimeRanges, type TimeRange } from "../lib/timeRange";

// メールに載せる1日分のシフト．
export type ScheduleDay = {
  // 日付の表記．例: 「12/7(月)」．
  label: string;
  // 営業時間の列の値．例: 「9:45-15:15」「9:45-12:00/13:00-15:15」「休業」．
  hours: string;
  // シフトの列の値．例: 「9:45-13:00 山田，13:00-15:15 田中」「なし」「休業」．
  shift: string;
};

// この長さ（分）以上続けて経験者がいない時間を，メールで知らせる．
const GAP_NOTICE_MINUTES = 90;
// 空きを知らせる文．空きの行の前に置く．
const GAP_NOTICE =
  "店頭に入る人がいない時間が，一定時間以上続くところがあります．" +
  "都合のつく方は，連絡した上でぜひ入っていただけると助かります．";
// シフトの列で経験者がいないことを表す値．
const NO_STAFF = "なし";
// シフトの列の1人分の勤務．例: 「9:45-13:00 山田」．
const STAFF_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s/;

// シフトの列の値から，経験者の勤務の時間帯を返す．「（研修：…）」の研修生は含めない．
// 「なし」なら空の配列を，時間として読めない書き方なら null を返す．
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

// 営業時間 hours のうち，ranges のどれにも含まれない時間（空き）を返す．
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

// days のうち，経験者がいない時間が GAP_NOTICE_MINUTES 以上続くところを
// 「・11/24(火) 10:30-13:00」の形の行にして返す．
// 昼休みで分かれる日は，午前と午後を別の営業として求める．
// 営業時間が時間の形でない日（休業など）は含めない．シフトの列を時間として読めない日は含めず，
// その日の表記を unreadable に入れて返す．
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

// シフト担当に確認を求めるメールの件名と本文を返す．sheetUrl は日付名のシートを開く URL．
// 本文には，案内と URL の後に，今の内容で送ったときにメンバーに届く本文をそのまま載せる．
export function buildConfirmMail(
  days: readonly ScheduleDay[],
  sheetUrl: string,
): { subject: string; body: string } {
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
    `${separator}\n${buildShiftScheduleMail(days)}\n${separator}`;
  return { subject: `【${ORGANIZATION_NAME}】${period}のシフトの確認のお願い`, body };
}

// シフトを知らせるメールの本文を返す．days は対象の日を日付順に並べたもの．
// 経験者がいない時間が GAP_NOTICE_MINUTES 以上続くところがあれば，閉じの破線と結びの文の間に書く．
export function buildShiftScheduleMail(days: readonly ScheduleDay[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const { lines } = findStaffGaps(days);
  const notes = lines.length > 0 ? `\n\n${GAP_NOTICE}\n${lines.join("\n")}` : "";
  return buildMailBody(
    `${first.label}~${last.label}のシフトをお送りします．`,
    days.map(({ label, shift }) => `${label} ${shift}`),
    notes,
  );
}
