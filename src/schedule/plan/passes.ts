import { mergeRanges, parseTimeRanges, type TimeRange } from "../../lib/timeRange";
import { planDay, wholeDayCandidates } from "./day";
import { Ledger, ledgerExcept, totalCost } from "./ledger";
import { MAX_PEOPLE_PER_RANGE } from "./rules";
import type { Assignment, DayPlan, PlanDay } from "./types";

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
      const required = rescued.get(i);
      const replanned = planDay(
        day,
        trainees,
        firstYears,
        ledgerExcept(plans, submitted, i),
        marginMinutes,
        undefined,
        required,
      );
      if (required !== undefined && !replanned.staff.some((a) => a.memberId === required)) return;
      const next = plans.map((plan, k) => (k === i ? replanned : plan));
      if (totalCost(next, submitted) < totalCost(plans, submitted)) {
        plans[i] = replanned;
        changed = true;
      }
    });
  }
}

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

export function thirdPass(
  plans: DayPlan[],
  days: readonly PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  while (improveByExclusion(plans, days, trainees, firstYears, submitted, marginMinutes)) {}
}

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
