// 1つの営業の割り当て：長い勤務と細切れOKの人の勤務で営業時間を埋める．

import { covers, overlapLength, type TimeRange } from "../../lib/timeRange";
import type { Ledger } from "./ledger";
import { MAX_CANDIDATES, MIN_SHIFT_MINUTES, SLOT_MINUTES } from "./rules";
import type { Assignment } from "./types";

// 割り当ての評価．次の順に比べる．
// 1. covered（埋まる時間）が長いほどよい．
// 2. 勤務の数（1人1回なので人数．細切れOKの人も数える）が limit 以下のほうがよい．
// 3. teach（研修できる時間．1年生でない経験者の勤務と研修生の出した時間が重なる時間）が長いほどよい．
//    経験者の割り当てのときだけ使い，研修生の割り当てでは0のままである．
// 4. cost（勤務時間の偏り）が小さいほどよい．
// 5. 勤務の数が少ないほどよい．
type Plan = { covered: number; teach: number; cost: number; segments: Assignment[] };

function isBetter(a: Plan, b: Plan, limit: number): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  const aOver = a.segments.length > limit;
  const bOver = b.segments.length > limit;
  if (aOver !== bOver) return bOver;
  if (a.teach !== b.teach) return a.teach > b.teach;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return a.segments.length < b.segments.length;
}

// 研修生に研修できる時間を比べるための情報．learnerRanges は研修生が出した時間帯，
// firstYears は1年生の id（研修生と組めない経験者）である．
export type Teaching = { learnerRanges: TimeRange[]; firstYears: Set<number> };

// n の2進数で1の桁の数を返す．
function bitCount(n: number): number {
  let count = 0;
  for (let rest = n; rest !== 0; rest &= rest - 1) count++;
  return count;
}

// 候補の1人分．long は長い勤務の候補で，ranges の中で90分以上の勤務に入る．
// window は細切れOKの人の時間帯で，その時間帯のとおりにだけ入り，縮めない．
type Entry =
  | { kind: "long"; id: number; ranges: TimeRange[] }
  | { kind: "window"; id: number; start: number; end: number };

// 1つの時間帯 range に，同じ時刻に1人ずつ勤務を割り当てる．
// - 長い勤務の候補 candidates は，1つが本人の出した時間帯1つに当たる．候補ごとに ranges の中で1回だけ
//   続けて勤務し，1回の勤務は90分以上（時間帯が90分より短ければ時間帯の全体）にする．
//   出した時間帯を2つに分けて出した人は，同じ営業に2回入れる．1つの時間帯として出した人は1回だけ入る．
// - 細切れOKの人の時間帯 windows は，時間帯の全体を1回の勤務にし，縮めない．空きの有無にかかわらず候補にする．
//   前後の長い勤務は，90分以上の制約を守る長さでだけ組み合わせる．
// 埋まる時間をできるだけ長くし，そのうえで人数（細切れOKの人を含む）を limit.maxPeople 以下にし，
// そのうえで2週間の勤務時間の偏り（Ledger）を小さくする．
// limit.strict が true なら，埋まらない時間が残っても長い勤務の人数は limit.maxPeople を超えない．
// 細切れOKの人が limit.maxPeople を超えて入るのは，埋まる時間が長くなるときだけである．
// required を渡すと，その人が入る割り当てだけを選ぶ．その人が入れなければ空の配列を返す（4thパスで使う）．
export function assignRange(
  range: TimeRange,
  candidates: { id: number; ranges: TimeRange[] }[],
  ledger: Ledger,
  limit: { maxPeople: number; strict: boolean },
  windows: Assignment[] = [],
  required?: number,
  teaching?: Teaching,
): Assignment[] {
  // 勤務 [start, end] の memberId の人が，研修生に研修できる時間．
  const teachOf = (memberId: number, start: number, end: number): number =>
    !teaching || teaching.firstYears.has(memberId)
      ? 0
      : overlapLength(teaching.learnerRanges, { start, end });
  // 勤務の区切りは，15分刻みの時刻と，細切れOKの人の時間帯の端．
  const pointSet = new Set<number>();
  for (let t = range.start; t < range.end; t += SLOT_MINUTES) pointSet.add(t);
  pointSet.add(range.end);
  for (const w of windows) {
    pointSet.add(w.start);
    pointSet.add(w.end);
  }
  const points = [...pointSet]
    .filter((t) => range.start <= t && t <= range.end)
    .sort((a, b) => a - b);
  const indexOf = new Map(points.map((t, i) => [t, i]));
  const minLength = Math.min(MIN_SHIFT_MINUTES, range.end - range.start);
  // 比べる人は，割合が小さい順に MAX_CANDIDATES 人まで．1人が出した時間帯の候補は，すべて残す．
  const people = new Set(
    [...new Set(candidates.map((c) => c.id))]
      .sort((a, b) => ledger.ratio(a) - ledger.ratio(b) || a - b)
      .slice(0, MAX_CANDIDATES),
  );
  const entries: Entry[] = [
    ...[...candidates]
      .filter((c) => people.has(c.id))
      .sort((a, b) => ledger.ratio(a.id) - ledger.ratio(b.id) || a.id - b.id)
      .map((c): Entry => ({ kind: "long", ...c })),
    ...windows.map((w): Entry => ({ kind: "window", id: w.memberId, start: w.start, end: w.end })),
    // 候補をビットで表すので，31個を超える分は除く（長い勤務の候補を先に残す）．
  ].slice(0, 31);
  // 長い勤務の候補のビット．limit.strict のときは，このビットの数だけを上限と比べる．
  let longMask = 0;
  // required の人の候補のビット．
  let requiredMask = 0;
  entries.forEach((e, k) => {
    if (e.kind === "long") longMask |= 1 << k;
    if (e.id === required) requiredMask |= 1 << k;
  });
  if (required !== undefined && requiredMask === 0) return [];

  // memo の鍵は「時刻の位置:もう勤務を割り当てた候補のビット」．
  const memo = new Map<string, Plan>();
  const best = (i: number, used: number): Plan => {
    const empty: Plan = { covered: 0, teach: 0, cost: 0, segments: [] };
    // required の人が入らないまま終わる割り当ては，どの割り当てよりも悪いものとする．
    const missing: Plan = {
      covered: Number.NEGATIVE_INFINITY,
      teach: 0,
      cost: 0,
      segments: [],
    };
    if (i >= points.length - 1) return requiredMask && !(used & requiredMask) ? missing : empty;
    const key = `${i}:${used}`;
    const cached = memo.get(key);
    if (cached) return cached;

    // この時刻から後に割り当ててよい人数．used の候補はもう割り当てている．
    // 候補を比べる状態ごとに同じ値なので，この比べ方でも時刻の位置ごとの最善を組み合わせられる．
    const rest = limit.maxPeople - bitCount(used);
    const restLong = limit.maxPeople - bitCount(used & longMask);
    // この時刻から次の区切りまでを空けたままにする．
    let result = best(i + 1, used);
    const start = points[i] ?? 0;
    const consider = (k: number, j: number, filler: boolean, memberId: number) => {
      const end = points[j] ?? 0;
      const after = best(j, used | (1 << k));
      const length = end - start;
      const segment: Assignment = filler
        ? { memberId, start, end, filler: true }
        : { memberId, start, end };
      const candidate: Plan = {
        covered: after.covered + length,
        teach: after.teach + teachOf(memberId, start, end),
        cost: after.cost + ledger.costOf(memberId, length),
        segments: [segment, ...after.segments],
      };
      if (isBetter(candidate, result, rest)) result = candidate;
    };
    entries.forEach((entry, k) => {
      if (used & (1 << k)) return;
      if (entry.kind === "window") {
        const j = indexOf.get(entry.end);
        if (entry.start === start && j !== undefined) consider(k, j, true, entry.id);
        return;
      }
      if (limit.strict && restLong <= 0) return;
      for (let j = i + 1; j < points.length; j++) {
        const end = points[j] ?? 0;
        if (!covers(entry.ranges, start, end)) break;
        if (end - start < minLength) continue;
        consider(k, j, false, entry.id);
      }
    });
    memo.set(key, result);
    return result;
  };
  const plan = best(0, 0);
  return plan.covered === Number.NEGATIVE_INFINITY ? [] : plan.segments;
}
