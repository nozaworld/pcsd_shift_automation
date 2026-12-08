import { covers, type TimeRange } from "../../lib/timeRange";
import { MIN_SHIFT_MINUTES } from "./rules";
import type { Assignment } from "./types";

export function shortWindows(
  candidates: { id: number; ranges: TimeRange[] }[],
  range: TimeRange,
  within?: readonly TimeRange[],
): Assignment[] {
  return candidates.flatMap((p) =>
    p.ranges
      .filter((r) => r.end - r.start < MIN_SHIFT_MINUTES)
      .filter((r) => !within || covers(within, r.start, r.end))
      .map((r) => ({
        memberId: p.id,
        start: Math.max(r.start, range.start),
        end: Math.min(r.end, range.end),
        filler: true,
      }))
      .filter((w) => w.start < w.end),
  );
}
