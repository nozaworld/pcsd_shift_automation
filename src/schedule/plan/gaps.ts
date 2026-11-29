// 細切れOKの人の時間帯：出した時間帯が90分より短い人を，その時間帯のとおりに入れる候補にする．
// 候補を組み合わせるのは range.ts の assignRange である．

import { covers, type TimeRange } from "../../lib/timeRange";
import { MIN_SHIFT_MINUTES } from "./rules";
import type { Assignment } from "./types";

// 細切れOKの人の時間帯（出した時間帯のうち90分より短いもの）を返す．
// - 経験者（within が undefined）は，range の外を除いた部分を時間帯とする．
// - 研修生は，時間帯の全体が within（研修できる時間）に収まるものだけを，申請したとおりの時間で返す．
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
