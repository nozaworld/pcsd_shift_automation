import { monthDayKey } from "../lib/date";
import { toHalfWidth } from "../lib/format";
import { formatTime, isTimeRangesText, parseTimeRanges, type TimeRange } from "../lib/timeRange";

const BLOCK_REGEX = /-{3,}([\s\S]*?)-{3,}/;
const LINE_REGEX = /^(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?(.*)$/;

const CHANGE_ARROW_REGEX = /→|⇒|➡|[-－ー]+[>＞]|[=＝]+[>＞]/;
const QUOTE_REGEX = /[「」『』"“”]/g;
const CHANGE_SUFFIX_REGEX =
  /[にへ]?変更(?:します|しました|でお願いします|をお願いします)?[。．.]?$/;

const NOON = 12 * 60;
const CLOCK = String.raw`(\d{1,2})(?::(\d{2})|時)`;
const MORNING_REGEX = /^(?:午前|AM|午前のみ|午前中)$/i;
const AFTERNOON_REGEX = /^(?:午後|PM|午後のみ)$/i;
const ALL_DAY_REGEX = /^(?:終日|全日|[○◯]|OK|可)$/i;
const FROM_REGEX = new RegExp(`^${CLOCK}(?:以降|から|-)$`);
const UNTIL_REGEX = new RegExp(`^(?:-${CLOCK}|${CLOCK}まで)$`);

function compactText(text: string): string {
  return toHalfWidth(text)
    .replace(/(\d)\s*[，、,\s]\s*(?=\d)/g, "$1/")
    .replace(/\s+/g, "")
    .replace(/[~～〜ｰー−–—－]/g, "-");
}

function clockMinutes(hour: string, minute: string | undefined): number {
  return Number(hour) * 60 + Number(minute ?? "0");
}

function formatRanges(ranges: readonly TimeRange[]): string | null {
  if (ranges.some(({ start, end }) => start >= end)) return null;
  return ranges.map(({ start, end }) => `${formatTime(start)}-${formatTime(end)}`).join("/");
}

function resolveTimeWords(compact: string, hours: string): string | null {
  const ranges = parseTimeRanges(hours);
  const first = ranges?.[0];
  const last = ranges?.[ranges.length - 1];
  if (!ranges || !first || !last) return null;

  if (ALL_DAY_REGEX.test(compact)) {
    return formatRanges(ranges);
  }
  if (MORNING_REGEX.test(compact)) {
    if (ranges.length === 1) return formatRanges([{ start: first.start, end: NOON }]);
    return ranges.length === 2 ? formatRanges([first]) : null;
  }
  if (AFTERNOON_REGEX.test(compact)) {
    if (ranges.length === 1) return formatRanges([{ start: NOON, end: last.end }]);
    return ranges.length === 2 ? formatRanges([last]) : null;
  }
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

export function parseAddress(from: string): string {
  return (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
}
