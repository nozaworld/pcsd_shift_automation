import { DEFAULT_SHIFT_MARGIN_MINUTES } from "../../lib/timeRange";
import { formatPlans } from "./format";
import { submittedMinutes } from "./ledger";
import { firstPass, fourthPass, secondPass, thirdPass } from "./passes";
import type { DayPlan, Member, PlanDay } from "./types";

export type { Member, PlanDay } from "./types";
export { planShiftsWasm } from "./wasm";

export function planDayPlansTs(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): DayPlan[] {
  const trainees = new Set(members.filter((m) => m.isTrainee).map((m) => m.id));
  const firstYears = new Set(members.filter((m) => m.isFirstYear).map((m) => m.id));

  const submitted = submittedMinutes(days);
  const plans = firstPass(days, trainees, firstYears, submitted, marginMinutes);
  secondPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  thirdPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  fourthPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  return plans;
}

export function planShifts(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string[] {
  return formatPlans(members, days, planDayPlansTs(members, days, marginMinutes));
}
