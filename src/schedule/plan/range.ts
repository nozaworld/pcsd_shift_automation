import { covers, overlapLength, type TimeRange } from "../../lib/timeRange";
import type { Ledger } from "./ledger";
import { MAX_CANDIDATES, MIN_SHIFT_MINUTES, SLOT_MINUTES } from "./rules";
import type { Assignment } from "./types";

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

export type Teaching = { learnerRanges: TimeRange[]; firstYears: Set<number> };

function bitCount(n: number): number {
  let count = 0;
  for (let rest = n; rest !== 0; rest &= rest - 1) count++;
  return count;
}

type Entry =
  | { kind: "long"; id: number; ranges: TimeRange[] }
  | { kind: "window"; id: number; start: number; end: number };

export function assignRange(
  range: TimeRange,
  candidates: { id: number; ranges: TimeRange[] }[],
  ledger: Ledger,
  limit: { maxPeople: number; strict: boolean },
  windows: Assignment[] = [],
  required?: number,
  teaching?: Teaching,
): Assignment[] {
  const teachOf = (memberId: number, start: number, end: number): number =>
    !teaching || teaching.firstYears.has(memberId)
      ? 0
      : overlapLength(teaching.learnerRanges, { start, end });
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
  ].slice(0, 31);
  let longMask = 0;
  let requiredMask = 0;
  entries.forEach((e, k) => {
    if (e.kind === "long") longMask |= 1 << k;
    if (e.id === required) requiredMask |= 1 << k;
  });
  if (required !== undefined && requiredMask === 0) return [];

  const memo = new Map<string, Plan>();
  const best = (i: number, used: number): Plan => {
    const empty: Plan = { covered: 0, teach: 0, cost: 0, segments: [] };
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

    const rest = limit.maxPeople - bitCount(used);
    const restLong = limit.maxPeople - bitCount(used & longMask);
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
