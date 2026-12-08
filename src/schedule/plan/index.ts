import { DEFAULT_SHIFT_MARGIN_MINUTES, formatTime, parseTimeRanges } from "../../lib/timeRange";
import { submittedMinutes } from "./ledger";
import { firstPass, fourthPass, secondPass, thirdPass } from "./passes";
import type { Assignment, Member, PlanDay } from "./types";

export type { Member, PlanDay } from "./types";

function formatAssignments(assignments: readonly Assignment[], names: Map<number, string>): string {
  return [...assignments]
    .sort((a, b) => a.start - b.start)
    .map((a) => `${formatTime(a.start)}-${formatTime(a.end)} ${names.get(a.memberId) ?? ""}`)
    .join("，");
}

export function planShifts(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
  const trainees = new Set(members.filter((m) => m.isTrainee).map((m) => m.id));
  const firstYears = new Set(members.filter((m) => m.isFirstYear).map((m) => m.id));

  const submitted = submittedMinutes(days);
  const plans = firstPass(days, trainees, firstYears, submitted, marginMinutes);
  secondPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  thirdPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  fourthPass(plans, days, trainees, firstYears, submitted, marginMinutes);

  return days.map((day, i) => {
    const plan = plans[i];
    if (!parseTimeRanges(day.hours)) return day.hours;
    if (!plan || plan.staff.length === 0) return "なし";
    const text = formatAssignments(plan.staff, names);
    return plan.training.length > 0
      ? `${text}（研修：${formatAssignments(plan.training, names)}）`
      : text;
  });
}
