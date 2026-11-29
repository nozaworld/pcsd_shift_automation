// 2週間のパス：1stパスで1日ずつ割り当て，2ndパスと3rdパスで偏りの値を小さくする．

import { mergeRanges, parseTimeRanges, type TimeRange } from "../../lib/timeRange";
import { planDay, wholeDayCandidates } from "./day";
import { Ledger, ledgerExcept, totalCost } from "./ledger";
import { MAX_PEOPLE_PER_RANGE } from "./rules";
import type { Assignment, DayPlan, PlanDay } from "./types";

// 1stパス: 日付の順に，それまでの日の勤務時間をもとに1日ずつ割り当てる．
export function firstPass(
  days: readonly PlanDay[],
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
// rescued は4thパスが救った日（日の位置から救った人の id への対応）で，その日はその人を必ず入れて決め直す．
export function secondPass(
  plans: DayPlan[],
  days: readonly PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
  rescued: Map<number, number> = new Map(),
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
        undefined,
        rescued.get(i),
      );
      const next = plans.map((plan, k) => (k === i ? replanned : plan));
      if (totalCost(next, submitted) < totalCost(plans, submitted)) {
        plans[i] = replanned;
        changed = true;
      }
    });
  }
}

// 時間帯 range の中の勤務について，埋まる時間と人数（細切れOKの人を含む）を返す．
function rangeSummary(
  assignments: readonly Assignment[],
  range: TimeRange,
): { covered: number; people: number } {
  const inside = assignments.filter((a) => a.start >= range.start && a.end <= range.end);
  const merged = mergeRanges(inside.map(({ start, end }) => ({ start, end })));
  return {
    covered: merged.reduce((sum, r) => sum + r.end - r.start, 0),
    people: new Set(inside.map((a) => a.memberId)).size,
  };
}

// 1人を外して決め直した日 candidate を採ってよいかを返す．外さずに決め直した日 normal と比べる．
// - 短縮日に全時間入れる人がいる日は，candidate でも全時間入れる人の誰かが全時間入っていなければ採らない．
//   全時間入れる人どうしの入れ替えだけを認める．
// - 営業ごとに，埋まる時間が減らず，人数が上限（normal が上限を超えていれば normal の人数）を超えなければ
//   採ってよい．経験者も研修生も比べる．1日の割り当てと同じく，研修生の埋まる時間を偏りの値より優先する．
//   偏りの値は誰の勤務を減らしても小さくなるので，研修生を比べないと研修生を外すだけの割り当てを採ってしまう．
function keepsPriorities(
  day: PlanDay,
  candidate: DayPlan,
  normal: DayPlan,
  wholeDay: readonly number[],
): boolean {
  const ranges = parseTimeRanges(day.hours) ?? [];
  if (wholeDay.length > 0) {
    const person = candidate.staff[0]?.memberId;
    const isWholeDay =
      person !== undefined &&
      wholeDay.includes(person) &&
      candidate.staff.length === ranges.length &&
      ranges.every((r) =>
        candidate.staff.some(
          (a) => a.memberId === person && a.start === r.start && a.end === r.end,
        ),
      );
    if (!isWholeDay) return false;
  }
  const kinds = ["staff", "training"] as const;
  return ranges.every((range) =>
    kinds.every((kind) => {
      const c = rangeSummary(candidate[kind], range);
      const n = rangeSummary(normal[kind], range);
      return c.covered >= n.covered && c.people <= Math.max(MAX_PEOPLE_PER_RANGE, n.people);
    }),
  );
}

// 1人を外して決め直す改善を1回試す．日付の順，同じ日の中では id（先に返信した人）の順に，
// その日に入った1人を外してその日を決め直し，続けて2ndパスを回す．偏りが小さくなれば plans を置き換えて
// true を返す．どの外し方でも小さくならなければ plans を変えずに false を返す．
function improveByExclusion(
  plans: DayPlan[],
  days: readonly PlanDay[],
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
    const wholeDay = wholeDayCandidates(day, trainees, marginMinutes);
    for (const id of ids) {
      const ledger = ledgerExcept(plans, submitted, i);
      const normal = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes);
      const candidate = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes, id);
      if (!keepsPriorities(day, candidate, normal, wholeDay)) continue;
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
  days: readonly PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  while (improveByExclusion(plans, days, trainees, firstYears, submitted, marginMinutes)) {
    // improveByExclusion が plans を置き換える．
  }
}

// 4thパスで，日 i に id の人を必ず入れた割り当てを返す．入れられないか，入れると埋まる時間が減るか，
// 人数が上限（入れない割り当てが上限を超えていればその人数）を超えるなら null を返す．
// 短縮日に全時間入れる人の規則は使わない．
function rescueDay(
  plans: readonly DayPlan[],
  days: readonly PlanDay[],
  i: number,
  id: number,
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): DayPlan | null {
  const day = days[i];
  if (!day?.availability.has(id)) return null;
  const ledger = ledgerExcept(plans, submitted, i);
  const normal = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes);
  const candidate = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes, undefined, id);
  if (!candidate.staff.some((a) => a.memberId === id)) return null;
  const ranges = parseTimeRanges(day.hours) ?? [];
  const keeps = ranges.every((range) => {
    const c = rangeSummary(candidate.staff, range);
    const n = rangeSummary(normal.staff, range);
    return c.covered >= n.covered && c.people <= Math.max(MAX_PEOPLE_PER_RANGE, n.people);
  });
  return keeps ? candidate : null;
}

// 4thパス: 出した時間があるのに勤務が0分の経験者を救う．救うときに破ってよいのは，短縮日に全時間入れる人の
// 規則だけである．救える日（rescueDay が null でない日）が少ない人から，同じなら先に返信した人から順に，
// 救える日のうち2週間の偏りの値が最も小さくなる日に入れる．救った日は2人になるので，同じ日には1人しか救わない．
// 救った日はその人を必ず入れる日として固定し，続けて2ndパスを回してほかの日を整える．
export function fourthPass(
  plans: DayPlan[],
  days: readonly PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  const workedIds = () =>
    new Set(plans.flatMap((p) => [...p.staff, ...p.training].map((a) => a.memberId)));
  const rescueDays = (id: number, rescued: Map<number, number>) =>
    days
      .map((_, i) => i)
      .filter((i) => !rescued.has(i))
      .filter(
        (i) =>
          rescueDay(plans, days, i, id, trainees, firstYears, submitted, marginMinutes) !== null,
      );

  const worked = workedIds();
  const targets = [...submitted]
    .filter(([id, minutes]) => minutes > 0 && !trainees.has(id) && !worked.has(id))
    .map(([id]) => id);
  if (targets.length === 0) return;

  const rescued = new Map<number, number>();
  const order = targets
    .map((id) => ({ id, count: rescueDays(id, rescued).length }))
    .sort((a, b) => a.count - b.count || a.id - b.id);
  for (const { id } of order) {
    if (workedIds().has(id)) continue;
    let best: { i: number; plan: DayPlan; cost: number } | undefined;
    for (const i of rescueDays(id, rescued)) {
      const plan = rescueDay(plans, days, i, id, trainees, firstYears, submitted, marginMinutes);
      if (!plan) continue;
      const cost = totalCost(
        plans.map((p, k) => (k === i ? plan : p)),
        submitted,
      );
      if (!best || cost < best.cost) best = { i, plan, cost };
    }
    if (!best) continue;
    plans[best.i] = best.plan;
    rescued.set(best.i, id);
    secondPass(plans, days, trainees, firstYears, submitted, marginMinutes, rescued);
  }
}
