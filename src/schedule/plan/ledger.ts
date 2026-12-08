import { intersect, parseTimeRanges } from "../../lib/timeRange";
import type { Assignment, DayPlan, PlanDay } from "./types";

export class Ledger {
  constructor(
    private readonly submitted: Map<number, number>,
    private readonly worked: Map<number, number> = new Map(),
  ) {}

  private submittedOf(id: number): number {
    return this.submitted.get(id) || 1;
  }

  ratio(id: number): number {
    return (this.worked.get(id) ?? 0) / this.submittedOf(id);
  }

  costOf(id: number, length: number): number {
    const worked = this.worked.get(id) ?? 0;
    return ((worked + length) ** 2 - worked ** 2) / this.submittedOf(id);
  }

  cost(): number {
    let cost = 0;
    for (const [id, worked] of this.worked) cost += worked ** 2 / this.submittedOf(id);
    return cost;
  }

  add(assignments: readonly Assignment[]): void {
    for (const a of assignments) {
      this.worked.set(a.memberId, (this.worked.get(a.memberId) ?? 0) + a.end - a.start);
    }
  }

  copy(): Ledger {
    return new Ledger(this.submitted, new Map(this.worked));
  }
}

export function ledgerExcept(
  plans: readonly DayPlan[],
  submitted: Map<number, number>,
  i = -1,
): Ledger {
  const ledger = new Ledger(submitted);
  plans.forEach((plan, k) => {
    if (k !== i) ledger.add([...plan.staff, ...plan.training]);
  });
  return ledger;
}

export function totalCost(plans: readonly DayPlan[], submitted: Map<number, number>): number {
  return ledgerExcept(plans, submitted).cost();
}

export function submittedMinutes(days: readonly PlanDay[]): Map<number, number> {
  const submitted = new Map<number, number>();
  for (const day of days) {
    const ranges = parseTimeRanges(day.hours);
    if (!ranges) continue;
    for (const [id, available] of day.availability) {
      const minutes = intersect(available, ranges).reduce((sum, r) => sum + r.end - r.start, 0);
      submitted.set(id, (submitted.get(id) ?? 0) + minutes);
    }
  }
  return submitted;
}
