// 時間帯（例: 「9:45-12:00/13:00-15:15」）の読み書き．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

// 時刻は0:00からの分で表す．
export type TimeRange = { start: number; end: number };

// シフトの時間を，営業時間の開店の何分前から閉店の何分後までにするか（setting シートの
// 「営業時間の余白（分）」）の初めの値．setting シートに項目がないときと，テストで使う．
export const DEFAULT_SHIFT_MARGIN_MINUTES = 15;

// 1つの時間帯．例: 「9:45-15:15」．
const TIME_RANGE = String.raw`\d{1,2}:\d{2}-\d{1,2}:\d{2}`;
// 「/」でつないだ時間帯の並び．
const TIME_RANGES_REGEX = new RegExp(`^${TIME_RANGE}(?:/${TIME_RANGE})*$`);
// 1つの時間帯の時と分を取り出す．
const TIME_RANGE_PARTS_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;

// text が「9:45-12:00/13:00-15:15」の形なら true を返す．時刻の前後は比べない．
export function isTimeRangesText(text: string): boolean {
  return TIME_RANGES_REGEX.test(text);
}

// 「9:45-12:00/13:00-15:15」の形の文字列を，始まりの早い順の時間帯の配列にする．
// この形でないか，始まりが終わりより遅い時間帯があれば null を返す．
export function parseTimeRanges(text: string): TimeRange[] | null {
  const ranges: TimeRange[] = [];
  for (const part of text.trim().split("/")) {
    const match = part.match(TIME_RANGE_PARTS_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = ""] = match;
    const range = { start: Number(sh) * 60 + Number(sm), end: Number(eh) * 60 + Number(em) };
    if (range.start >= range.end) return null;
    ranges.push(range);
  }
  return ranges.length > 0 ? ranges.sort((a, b) => a.start - b.start) : null;
}

// 0:00からの分を「9:45」の形にする．
export function formatTime(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

// ranges のどれかが [start, end] をすべて含めば true を返す．
export function covers(ranges: readonly TimeRange[], start: number, end: number): boolean {
  return ranges.some((r) => r.start <= start && end <= r.end);
}

// a と b の重なる部分を返す．
export function intersect(a: readonly TimeRange[], b: readonly TimeRange[]): TimeRange[] {
  const result: TimeRange[] = [];
  for (const x of a) {
    for (const y of b) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (start < end) result.push({ start, end });
    }
  }
  return result;
}

// ranges が window と重なる長さの和を返す．
export function overlapLength(ranges: readonly TimeRange[], window: TimeRange): number {
  return ranges.reduce(
    (sum, r) => sum + Math.max(0, Math.min(r.end, window.end) - Math.max(r.start, window.start)),
    0,
  );
}

// 時間帯 range のうち，items のどれにも含まれない時間（空き）を返す．
export function gapsOf(range: TimeRange, items: readonly TimeRange[]): TimeRange[] {
  const gaps: TimeRange[] = [];
  let cursor = range.start;
  for (const a of [...items].sort((x, y) => x.start - y.start)) {
    if (cursor < a.start) gaps.push({ start: cursor, end: a.start });
    cursor = Math.max(cursor, a.end);
  }
  if (cursor < range.end) gaps.push({ start: cursor, end: range.end });
  return gaps;
}

// items の時間帯から，window と重なる部分を除く．時間帯のほかの値（担当者など）はそのまま残す．
export function trimAround<T extends TimeRange>(items: readonly T[], window: TimeRange): T[] {
  return items.flatMap((a) => {
    if (a.end <= window.start || window.end <= a.start) return [a];
    const pieces: T[] = [];
    if (a.start < window.start) pieces.push({ ...a, end: window.start });
    if (window.end < a.end) pieces.push({ ...a, start: window.end });
    return pieces;
  });
}

// 隣り合う時間帯をつなげる．
export function mergeRanges(ranges: readonly TimeRange[]): TimeRange[] {
  const merged: TimeRange[] = [];
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}
