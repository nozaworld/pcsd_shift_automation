// 2週間のパス：1stパスで1日ずつ割り当て，2ndパスと3rdパスで偏りの値を小さくする．

import { mergeRanges, parseTimeRanges, type TimeRange } from "../../lib/timeRange";
import { planDay } from "./day";
import { Ledger, ledgerExcept, totalCost } from "./ledger";
import { MAX_PEOPLE_PER_RANGE } from "./rules";
import type { Assignment, DayPlan, PlanDay } from "./types";

// 1stパス: 日付の順に，それまでの日の勤務時間をもとに1日ずつ割り当てる．
export function firstPass(
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): DayPlan[] {
  const ledger = new Ledger(submitted);
  return days.map((day) => planDay(day, trainees, firstYears, ledger, marginMinutes));
}

// 2ndパス: 日付の順に1日ずつ，ほかの日の勤務時間をもとにその日を割り当て直し，偏りが小さくなれば置き換える．
// 1日も置き換わらなくなるまで繰り返す．置き換えるのは偏りが小さくなるときだけなので，繰り返しは必ず止まる．
export function secondPass(
  plans: DayPlan[],
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    days.forEach((day, i) => {
      const replanned = planDay(
        day,
        trainees,
        firstYears,
        ledgerExcept(plans, submitted, i),
        marginMinutes,
      );
      const next = plans.map((plan, k) => (k === i ? replanned : plan));
      if (totalCost(next, submitted) < totalCost(plans, submitted)) {
        plans[i] = replanned;
        changed = true;
      }
    });
  }
}

// 時間帯 range の中の勤務について，埋まる時間と，細切れOKの人を除いた人数を返す．
function rangeSummary(
  assignments: Assignment[],
  range: TimeRange,
): { covered: number; people: number } {
  const inside = assignments.filter((a) => a.start >= range.start && a.end <= range.end);
  const merged = mergeRanges(inside.map(({ start, end }) => ({ start, end })));
  return {
    covered: merged.reduce((sum, r) => sum + r.end - r.start, 0),
    people: new Set(inside.filter((a) => !a.filler).map((a) => a.memberId)).size,
  };
}

// 1人を外して決め直した日 candidate を採ってよいかを返す．外さずに決め直した日 normal と比べ，
// 営業ごとに経験者・研修生のどちらも，埋まる時間が減らず，人数が上限を超えなければ採ってよい．
function keepsPriorities(day: PlanDay, candidate: DayPlan, normal: DayPlan): boolean {
  const ranges = parseTimeRanges(day.hours) ?? [];
  return ranges.every((range) =>
    (["staff", "training"] as const).every((kind) => {
      const c = rangeSummary(candidate[kind], range);
      const n = rangeSummary(normal[kind], range);
      return c.covered >= n.covered && c.people <= MAX_PEOPLE_PER_RANGE;
    }),
  );
}

// 1人を外して決め直す改善を1回試す．日付の順，同じ日の中では id（先に返信した人）の順に，
// その日に入った1人を外してその日を決め直し，続けて2ndパスを回す．偏りが小さくなれば plans を置き換えて
// true を返す．どの外し方でも小さくならなければ plans を変えずに false を返す．
function improveByExclusion(
  plans: DayPlan[],
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): boolean {
  const cost = totalCost(plans, submitted);
  for (const [i, day] of days.entries()) {
    const plan = plans[i];
    if (!plan) continue;
    const ids = [...new Set([...plan.staff, ...plan.training].map((a) => a.memberId))].sort(
      (a, b) => a - b,
    );
    for (const id of ids) {
      const ledger = ledgerExcept(plans, submitted, i);
      const normal = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes);
      const candidate = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes, id);
      if (!keepsPriorities(day, candidate, normal)) continue;
      const next = plans.map((p, k) => (k === i ? candidate : p));
      secondPass(next, days, trainees, firstYears, submitted, marginMinutes);
      if (totalCost(next, submitted) < cost) {
        next.forEach((p, k) => {
          plans[k] = p;
        });
        return true;
      }
    }
  }
  return false;
}

// 3rdパス: 1人を外して決め直す改善（improveByExclusion）を，見つからなくなるまで繰り返す．
// 採るのは偏りが小さくなるときだけなので，繰り返しは必ず止まる．
export function thirdPass(
  plans: DayPlan[],
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  while (improveByExclusion(plans, days, trainees, firstYears, submitted, marginMinutes)) {
    // improveByExclusion が plans を置き換える．
  }
}
