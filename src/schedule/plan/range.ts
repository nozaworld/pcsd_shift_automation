// 1つの営業の長い勤務の割り当て：90分以上の勤務で営業時間を埋める．

import { covers, type TimeRange } from "../../lib/timeRange";
import type { Ledger } from "./ledger";
import { MAX_CANDIDATES, MIN_SHIFT_MINUTES, SLOT_MINUTES } from "./rules";
import type { Assignment } from "./types";

// 割り当ての評価．次の順に比べる．
// 1. covered（埋まる時間）が長いほどよい．
// 2. 勤務の数（1人1回なので人数）が limit 以下のほうがよい．
// 3. cost（勤務時間の偏り）が小さいほどよい．
// 4. 勤務の数が少ないほどよい．
type Plan = { covered: number; cost: number; segments: Assignment[] };

function isBetter(a: Plan, b: Plan, limit: number): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  const aOver = a.segments.length > limit;
  const bOver = b.segments.length > limit;
  if (aOver !== bOver) return bOver;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return a.segments.length < b.segments.length;
}

// n の2進数で1の桁の数を返す．
function bitCount(n: number): number {
  let count = 0;
  for (let rest = n; rest !== 0; rest &= rest - 1) count++;
  return count;
}

// 1つの時間帯 range に，同じ時刻に1人ずつ勤務を割り当てる．
// 各候補は range の中で1回だけ続けて勤務し，1回の勤務は90分以上（時間帯が90分より短ければ時間帯の全体）にする．
// 埋まる時間をできるだけ長くし，そのうえで人数を limit.maxPeople 以下にし，
// そのうえで2週間の勤務時間の偏り（Ledger）を小さくする．
// limit.strict が true なら，埋まらない時間が残っても limit.maxPeople を超えない．
export function assignRange(
  range: TimeRange,
  candidates: { id: number; ranges: TimeRange[] }[],
  ledger: Ledger,
  limit: { maxPeople: number; strict: boolean },
): Assignment[] {
  const points: number[] = [];
  for (let t = range.start; t < range.end; t += SLOT_MINUTES) points.push(t);
  points.push(range.end);
  const minLength = Math.min(MIN_SHIFT_MINUTES, range.end - range.start);
  const people = [...candidates]
    .sort((a, b) => ledger.ratio(a.id) - ledger.ratio(b.id) || a.id - b.id)
    .slice(0, MAX_CANDIDATES);

  // memo の鍵は「時刻の位置:もう勤務を割り当てた候補のビット」．
  const memo = new Map<string, Plan>();
  const best = (i: number, used: number): Plan => {
    const empty: Plan = { covered: 0, cost: 0, segments: [] };
    if (i >= points.length - 1) return empty;
    const key = `${i}:${used}`;
    const cached = memo.get(key);
    if (cached) return cached;

    // この時刻から後に割り当ててよい人数．used の候補はもう割り当てている．
    // 候補を比べる状態ごとに同じ値なので，この比べ方でも時刻の位置ごとの最善を組み合わせられる．
    const rest = limit.maxPeople - bitCount(used);
    // この時刻からの15分を空けたままにする．
    let result = best(i + 1, used);
    const start = points[i] ?? 0;
    people.forEach((person, k) => {
      if (used & (1 << k)) return;
      if (limit.strict && rest <= 0) return;
      for (let j = i + 1; j < points.length; j++) {
        const end = points[j] ?? 0;
        if (!covers(person.ranges, start, end)) break;
        if (end - start < minLength) continue;
        const after = best(j, used | (1 << k));
        const length = end - start;
        const candidate: Plan = {
          covered: after.covered + length,
          cost: after.cost + ledger.costOf(person.id, length),
          segments: [{ memberId: person.id, start, end }, ...after.segments],
        };
        if (isBetter(candidate, result, rest)) result = candidate;
      }
    });
    memo.set(key, result);
    return result;
  };
  return best(0, 0).segments;
}
