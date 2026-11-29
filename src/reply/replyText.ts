// シフトの返信メールの解析．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { monthDayKey } from "../lib/date";
import { toHalfWidth } from "../lib/format";
import { formatTime, isTimeRangesText, parseTimeRanges, type TimeRange } from "../lib/timeRange";

// 返信の本文で，シフトを書く部分を囲む破線．
const BLOCK_REGEX = /-{3,}([\s\S]*?)-{3,}/;
// 1行のシフト．例: 「12/7(月) 10:00-12:00」「12/7 x」．
const LINE_REGEX = /^(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?(.*)$/;

// 再送の返信で，変更前と変更後の値を区切る矢印．例: 「9:45-15:15 → 「×」に変更」．
const CHANGE_ARROW_REGEX = /→|⇒|➡|[-－ー]+[>＞]|[=＝]+[>＞]/;
// 変更後の値を囲む括弧．
const QUOTE_REGEX = /[「」『』"“”]/g;
// 変更後の値の後ろに書かれる語．例: 「に変更」「へ変更します。」．
const CHANGE_SUFFIX_REGEX =
  /[にへ]?変更(?:します|しました|でお願いします|をお願いします)?[。．.]?$/;

// 午前・午後の境目（12:00）．昼休みのない日の「午前」「午後」に使う．
const NOON = 12 * 60;
// 時刻の書き方．「13:00」と，分を省いた「13時」を読む．
const CLOCK = String.raw`(\d{1,2})(?::(\d{2})|時)`;
// 午前だけ出られることを表す書き方．
const MORNING_REGEX = /^(?:午前|AM|午前のみ|午前中)$/i;
// 午後だけ出られることを表す書き方．
const AFTERNOON_REGEX = /^(?:午後|PM|午後のみ)$/i;
// 営業時間の全体に出られることを表す書き方．
const ALL_DAY_REGEX = /^(?:終日|全日|[○◯]|OK|可)$/i;
// ある時刻から閉店まで出られることを表す書き方．例: 「13:00以降」「13時から」「13:00-」．
const FROM_REGEX = new RegExp(`^${CLOCK}(?:以降|から|-)$`);
// 開店からある時刻まで出られることを表す書き方．例: 「-13:00」「13時まで」．
const UNTIL_REGEX = new RegExp(`^(?:-${CLOCK}|${CLOCK}まで)$`);

// 時間帯どうしの間の区切り（，・、・,・空白）を「/」に揃え，空白を除き，区切りの文字（~・～・〜など）を
// 「-」に揃える．例: 「9:45-12:00，14:00-15:15」「9:45-12:00 14:00-15:15」→「9:45-12:00/14:00-15:15」．
// 時間帯どうしの区切りは，空白を除く前に揃える．先に空白を除くと，空白で区切った2つの時間帯がつながるためである．
function compactText(text: string): string {
  return toHalfWidth(text)
    .replace(/(\d)\s*[，、,\s]\s*(?=\d)/g, "$1/")
    .replace(/\s+/g, "")
    .replace(/[~～〜ｰー−–—－]/g, "-");
}

// 時刻の書き方の時と分（分は省略可）を，0:00からの分にする．
function clockMinutes(hour: string, minute: string | undefined): number {
  return Number(hour) * 60 + Number(minute ?? "0");
}

// 時間帯の並びを「9:45-12:00/13:00-15:15」の形にする．始まりが終わりより遅い時間帯があれば null を返す．
function formatRanges(ranges: readonly TimeRange[]): string | null {
  if (ranges.some(({ start, end }) => start >= end)) return null;
  return ranges.map(({ start, end }) => `${formatTime(start)}-${formatTime(end)}`).join("/");
}

// 「午前」「13:00以降」「終日」などの書き方を，その日の営業時間 hours（日付名のシートの B 列）を使って
// 時間にする．「開店」と「閉店」は，営業時間の最初の始まりと最後の終わり（余白を含む）である．
// 営業時間が時間の形でない日（休業など），変換した時間の始まりが終わりより遅くなるとき，
// 一覧にない書き方のときは null を返す．
function resolveTimeWords(compact: string, hours: string): string | null {
  const ranges = parseTimeRanges(hours);
  const first = ranges?.[0];
  const last = ranges?.[ranges.length - 1];
  if (!ranges || !first || !last) return null;

  if (ALL_DAY_REGEX.test(compact)) {
    return formatRanges(ranges);
  }
  // 昼休みのない日は 12:00 で分け，昼休みで分かれる日は前半・後半の時間帯を使う．
  // 3つ以上の時間帯に分かれる日は起きない前提なので，前半・後半を決めずに null を返す．
  if (MORNING_REGEX.test(compact)) {
    if (ranges.length === 1) return formatRanges([{ start: first.start, end: NOON }]);
    return ranges.length === 2 ? formatRanges([first]) : null;
  }
  if (AFTERNOON_REGEX.test(compact)) {
    if (ranges.length === 1) return formatRanges([{ start: NOON, end: last.end }]);
    return ranges.length === 2 ? formatRanges([last]) : null;
  }
  // 時刻が営業時間の外でもそのまま使う．昼休みをまたいでも1つの時間帯にする．
  // シフトの作成は，提出のうち営業時間に重なる部分だけを使う．
  const from = compact.match(FROM_REGEX);
  if (from) {
    const [, hour = "", minute] = from;
    return formatRanges([{ start: clockMinutes(hour, minute), end: last.end }]);
  }
  const until = compact.match(UNTIL_REGEX);
  if (until) {
    const [, dashHour, dashMinute, madeHour, madeMinute] = until;
    const end =
      dashHour !== undefined
        ? clockMinutes(dashHour, dashMinute)
        : clockMinutes(madeHour ?? "", madeMinute);
    return formatRanges([{ start: first.start, end }]);
  }
  return null;
}

// 値を x か時間の形に揃える．「午前」などの書き方は，その日の営業時間 hours を使って時間にする．
// どの形にもできなければ null を返す．
function toShiftValue(text: string, hours: string): string | null {
  const compact = compactText(text);
  if (/^[x×✖✕✗✘]$/i.test(compact)) {
    return "x";
  }
  if (isTimeRangesText(compact)) {
    return compact;
  }
  return resolveTimeWords(compact, hours);
}

// 返信に書かれたシフトの欄を，シートに書く値にする．hours はその日の営業時間（日付名のシートの B 列）．
// - 時間（「/」区切りを含む）は，空白を除き，区切りを「-」に揃える．
// - ×・✖・✕・✗・✘・x は「x」にする．
// - 「午前」「13:00以降」「終日」などは，hours を使って時間にする．
// - 空欄は空欄にする．
// - 「元の値 → 新しい値」の形の変更は，最後の矢印より後ろの値を使う．
// - それ以外（一覧にない書き方，営業時間が時間の形でない日の「午前」など）は，
//   シフト作成者が読んで判断できるよう，書かれたまま返す．
export function normalizeShiftValue(raw: string, hours = ""): string {
  const text = raw.trim();
  if (text === "") {
    return "";
  }
  const value = toShiftValue(text, hours);
  if (value !== null) {
    return value;
  }
  if (CHANGE_ARROW_REGEX.test(text)) {
    const changed = (text.split(CHANGE_ARROW_REGEX).pop() ?? "")
      .replace(QUOTE_REGEX, "")
      .trim()
      .replace(CHANGE_SUFFIX_REGEX, "");
    const changedValue = toShiftValue(changed, hours);
    if (changedValue !== null) {
      return changedValue;
    }
  }
  return text;
}

// 返信の本文から，日付のキーからシフトの値への対応を返す．
// 先頭が「>」の引用の行を除いてから，破線で囲まれた部分を読む．破線の部分がなければ null を返す．
// 日付で始まらない行は無視する．hoursByKey は，日付のキーからその日の営業時間への対応で，
// 「午前」などの書き方を時間にするときに使う．
export function parseShiftReply(
  body: string,
  hoursByKey: ReadonlyMap<string, string> = new Map(),
): Map<string, string> | null {
  const ownText = body
    .split(/\r?\n/)
    .filter((line) => !/^\s*>/.test(line))
    .join("\n");
  const block = ownText.match(BLOCK_REGEX)?.[1];
  if (block === undefined) {
    return null;
  }

  const shifts = new Map<string, string>();
  for (const line of block.split("\n")) {
    const match = toHalfWidth(line)
      .trim()
      .replace(/\s*\/\s*/, "/")
      .match(LINE_REGEX);
    if (!match) continue;
    const [, month = "", day = "", rest = ""] = match;
    const key = monthDayKey(Number(month), Number(day));
    shifts.set(key, normalizeShiftValue(rest, hoursByKey.get(key) ?? ""));
  }
  return shifts;
}

// 「名前 <address>」の形の差出人から，小文字にしたメールアドレスを取り出す．
export function parseAddress(from: string): string {
  return (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
}
