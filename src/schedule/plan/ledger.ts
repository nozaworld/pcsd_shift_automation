// 偏りの値：2週間の勤務時間と出した時間から，割り当ての偏りを測る．

import { intersect, parseTimeRanges } from "../../lib/timeRange";
import type { Assignment, DayPlan, PlanDay } from "./types";

// 2週間の勤務時間と出した時間（提出のうち営業時間に重なる部分の合計）．
// 偏りは「勤務時間の2乗 ÷ 出した時間」の和で測る．この値を小さくすると，出した時間に対する勤務時間の割合が揃う．
export class Ledger {
  constructor(
    private readonly submitted: Map<number, number>,
    private readonly worked: Map<number, number> = new Map(),
  ) {}

  // id の人の出した時間．0 で割らないよう，出した時間がなければ1分とする．
  private submittedOf(id: number): number {
    return this.submitted.get(id) || 1;
  }

  // id の人の，出した時間に対する勤務時間の割合を返す．
  ratio(id: number): number {
    return (this.worked.get(id) ?? 0) / this.submittedOf(id);
  }

  // id の人に length 分の勤務を足したときの，偏りの増え方を返す．
  costOf(id: number, length: number): number {
    const worked = this.worked.get(id) ?? 0;
    return ((worked + length) ** 2 - worked ** 2) / this.submittedOf(id);
  }

  // 全員の偏りを返す．
  cost(): number {
    let cost = 0;
    for (const [id, worked] of this.worked) cost += worked ** 2 / this.submittedOf(id);
    return cost;
  }

  // 勤務の時間を足す．
  add(assignments: readonly Assignment[]): void {
    for (const a of assignments) {
      this.worked.set(a.memberId, (this.worked.get(a.memberId) ?? 0) + a.end - a.start);
    }
  }

  // 勤務時間を写した新しい Ledger を返す．出した時間は共有する．
  copy(): Ledger {
    return new Ledger(this.submitted, new Map(this.worked));
  }
}

// plans のうち i 番目以外の日の勤務時間を足した Ledger を返す．i を省くと全部の日を足す．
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

// 割り当て全体の偏り（経験者と研修生の，勤務時間の2乗 ÷ 出した時間の和）を返す．
export function totalCost(plans: readonly DayPlan[], submitted: Map<number, number>): number {
  return ledgerExcept(plans, submitted).cost();
}

// 2週間の提出から，人ごとの出した時間（営業時間に重なる部分の合計）を返す．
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
