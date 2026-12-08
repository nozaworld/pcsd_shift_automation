export type TimeRange = { start: number; end: number };

export const DEFAULT_SHIFT_MARGIN_MINUTES = 15;

const TIME_RANGE = String.raw`\d{1,2}:\d{2}-\d{1,2}:\d{2}`;
const TIME_RANGES_REGEX = new RegExp(`^${TIME_RANGE}(?:/${TIME_RANGE})*$`);
const TIME_RANGE_PARTS_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;

export function isTimeRangesText(text: string): boolean {
  return TIME_RANGES_REGEX.test(text);
}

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

export function formatTime(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function covers(ranges: readonly TimeRange[], start: number, end: number): boolean {
  return ranges.some((r) => r.start <= start && end <= r.end);
}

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

export function overlapLength(ranges: readonly TimeRange[], window: TimeRange): number {
  return ranges.reduce(
    (sum, r) => sum + Math.max(0, Math.min(r.end, window.end) - Math.max(r.start, window.start)),
    0,
  );
}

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

export function trimAround<T extends TimeRange>(items: readonly T[], window: TimeRange): T[] {
  return items.flatMap((a) => {
    if (a.end <= window.start || window.end <= a.start) return [a];
    const pieces: T[] = [];
    if (a.start < window.start) pieces.push({ ...a, end: window.start });
    if (window.end < a.end) pieces.push({ ...a, start: window.end });
    return pieces;
  });
}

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
