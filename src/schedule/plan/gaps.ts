// 細切れOKの人の割り当て：長い勤務で埋まらなかった空きを，出した時間帯が90分より短い人で埋める．

import {
  covers,
  gapsOf,
  mergeRanges,
  overlapLength,
  type TimeRange,
  trimAround,
} from "../../lib/timeRange";
import type { Ledger } from "./ledger";
import { MIN_SHIFT_MINUTES } from "./rules";
import type { Assignment } from "./types";

// 細切れOKの人どうしの勤務が重なる部分を，片方を縮めてなくす．
// 縮めた後の2人の勤務のうち短い方が長くなるほうを縮める．同じなら出した時間に対する勤務時間の割合が
// 大きい人を縮め，それも同じなら id が大きい人（後に返信した人）を縮める．
function resolveOverlaps(windows: Assignment[], ledger: Ledger): Assignment[] {
  const result: Assignment[] = [];
  for (const w of [...windows].sort((a, b) => a.start - b.start || a.end - b.end)) {
    let next = { ...w };
    const prev = result[result.length - 1];
    if (prev && next.start < prev.end) {
      // 後の人を前の人の終わりから始めるか，前の人を後の人の始まりで終えるか．
      const laterTrimmed = { ...next, start: prev.end };
      const earlierTrimmed = { ...prev, end: next.start };
      const shorterIfLaterTrimmed = Math.min(
        prev.end - prev.start,
        laterTrimmed.end - laterTrimmed.start,
      );
      const shorterIfEarlierTrimmed = Math.min(
        earlierTrimmed.end - earlierTrimmed.start,
        next.end - next.start,
      );
      const prevTotal = ledger.ratio(prev.memberId);
      const nextTotal = ledger.ratio(next.memberId);
      const trimLater =
        shorterIfLaterTrimmed !== shorterIfEarlierTrimmed
          ? shorterIfLaterTrimmed > shorterIfEarlierTrimmed
          : prevTotal !== nextTotal
            ? nextTotal > prevTotal
            : next.memberId > prev.memberId;
      if (trimLater) {
        next = laterTrimmed;
      } else {
        result[result.length - 1] = earlierTrimmed;
      }
    }
    result.push(next);
  }
  return result.filter((a) => a.start < a.end);
}

// 2段目の割り当ての評価．次の順に比べる．
// 1. covered（空きのうち埋まる時間）が長いほどよい．
// 2. people（細切れOKの人の人数）が少ないほどよい．
// 3. cost（勤務時間の偏り）が小さいほどよい．
// 4. ids（細切れOKの人の id を小さい順に並べたもの）を前から比べ，小さい id（先に返信した人）を含むほどよい．
type GapPlan = { covered: number; people: number; cost: number; ids: number[] };

function isBetterGapPlan(a: GapPlan, b: GapPlan): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  if (a.people !== b.people) return a.people < b.people;
  if (a.cost !== b.cost) return a.cost < b.cost;
  for (let i = 0; i < Math.min(a.ids.length, b.ids.length); i++) {
    const x = a.ids[i] ?? 0;
    const y = b.ids[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

// 細切れOKの人の時間帯（出した時間帯のうち90分より短いもの）を返す．
// - 経験者（within が undefined）は，range の外を除いた部分を時間帯とする．
// - 研修生は，時間帯の全体が within（研修できる時間）に収まるものだけを，申請したとおりの時間で返す．
export function shortWindows(
  candidates: { id: number; ranges: TimeRange[] }[],
  range: TimeRange,
  within?: TimeRange[],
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

// 1段目（assignRange）で埋まらなかった空きを，細切れOKの人の時間帯 windows で埋める．
// - 細切れOKの人は，空きを含む時間帯の全体を1回の勤務にする．
//   1段目で勤務がある人も，別の短い時間帯が空きを含めば入れる．
// - 1段目の勤務と重なる部分は，1段目の勤務を縮める．
// - 細切れOKの人どうしが重なるとき，overlap が "trim"（経験者）なら resolveOverlaps で片方を縮めて
//   両方を入れ，"exclusive"（研修生）なら縮めずに片方だけを入れる．
// - 細切れOKの人の組み合わせは，すべて試して isBetterGapPlan で選ぶ．
export function fillGaps(
  range: TimeRange,
  longShifts: Assignment[],
  candidates: Assignment[],
  ledger: Ledger,
  overlap: "trim" | "exclusive",
): Assignment[] {
  const gaps = gapsOf(range, longShifts);
  const windows = candidates.filter((w) => overlapLength(gaps, w) > 0);
  if (windows.length === 0) return longShifts;

  let best: { plan: GapPlan; assignments: Assignment[] } | undefined;
  for (let mask = 0; mask < 1 << windows.length; mask++) {
    const chosen = windows.filter((_, k) => mask & (1 << k));
    if (
      overlap === "exclusive" &&
      chosen.some((w, k) => overlapLength(chosen.slice(k + 1), w) > 0)
    ) {
      continue;
    }
    const merged = mergeRanges(chosen.map(({ start, end }) => ({ start, end })));
    const layout = overlap === "trim" ? resolveOverlaps(chosen, ledger) : chosen;
    const assignments = [...layout.reduce(trimAround, longShifts), ...layout];

    const lengths = new Map<number, number>();
    for (const a of assignments) {
      lengths.set(a.memberId, (lengths.get(a.memberId) ?? 0) + a.end - a.start);
    }
    let cost = 0;
    for (const [id, length] of lengths) cost += ledger.costOf(id, length);
    const ids = [...new Set(chosen.map((w) => w.memberId))].sort((a, b) => a - b);
    const plan: GapPlan = {
      covered: gaps.reduce((sum, gap) => sum + overlapLength(merged, gap), 0),
      people: ids.length,
      cost,
      ids,
    };
    if (!best || isBetterGapPlan(plan, best.plan)) best = { plan, assignments };
  }
  return best?.assignments ?? longShifts;
}
