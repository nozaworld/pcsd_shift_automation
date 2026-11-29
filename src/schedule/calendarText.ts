// 「シフト」の列の値を，カレンダーに書く予定の一覧にする．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { toHalfWidth } from "../lib/format";
import { isTimeRangesText } from "../lib/timeRange";

// カレンダーに書く1件の予定．1人の1回の勤務を1件にする．start と end は0:00からの分．
export type ShiftEvent = { title: string; start: number; end: number };

// シフトの列で経験者がいないことを表す値．
const NO_STAFF = "なし";
// 研修生の勤務を括弧で後ろに付けた値．例: 「9:45-13:00 山田（研修：9:45-12:45 佐藤）」．
// 全角と半角のどちらの括弧・コロンでも読む．
const TRAINING_REGEX = /^(.*?)[（(]研修[：:](.*)[）)]$/;
// 1人分の勤務．例: 「9:45-13:00 山田」．
const ASSIGNMENT_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s+(\S.*)$/;
// 研修生の予定の題名に付ける語．
const TRAINEE_SUFFIX = "（研修）";

// 「9:45-13:00 山田，13:00-15:15 田中」の形の文字列を予定にする．題名は名前に suffix を付けたもの．
// 時間として読めない勤務があれば null を返す．
function parseAssignments(text: string, suffix: string): ShiftEvent[] | null {
  const events: ShiftEvent[] = [];
  for (const part of text.split(/[，,]/)) {
    const match = toHalfWidth(part.trim()).match(ASSIGNMENT_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = "", name = ""] = match;
    const start = Number(sh) * 60 + Number(sm);
    const end = Number(eh) * 60 + Number(em);
    if (start >= end) return null;
    events.push({ title: `${name.trim()}${suffix}`, start, end });
  }
  return events;
}

// 1日分の営業時間 hours とシフトの列の値 shift から，カレンダーに書く予定を返す．
// - 「なし」と，営業しない日（シフトの列が営業時間の欄の値「休業」などと同じ）は，予定のない日として空の配列を返す．
// - 時間として読めない値（手で直した「山田 午前のみ」や空欄など）は null を返す．
export function shiftEvents(hours: string, shift: string): ShiftEvent[] | null {
  const text = shift.trim();
  if (text === NO_STAFF) return [];
  if (text !== "" && text === hours.trim() && !isTimeRangesText(text)) return [];

  const training = text.match(TRAINING_REGEX);
  const staff = parseAssignments(training ? (training[1] ?? "") : text, "");
  if (!staff) return null;
  if (!training) return staff;
  const trainees = parseAssignments(training[2] ?? "", TRAINEE_SUFFIX);
  return trainees ? [...staff, ...trainees] : null;
}

// 予定を比べるための文字列．例: 「585-780 山田」．
function eventKey(event: ShiftEvent): string {
  return `${event.start}-${event.end} ${event.title}`;
}

// a と b が，順番を問わず同じ予定の集まりなら true を返す．
export function sameEvents(a: readonly ShiftEvent[], b: readonly ShiftEvent[]): boolean {
  if (a.length !== b.length) return false;
  const keysA = a.map(eventKey).sort();
  const keysB = b.map(eventKey).sort();
  return keysA.every((key, i) => key === keysB[i]);
}
