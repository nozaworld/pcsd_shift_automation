import { formatTime, parseTimeRanges } from "../../lib/timeRange";
import type { Assignment, DayPlan, Member, PlanDay } from "./types";

function formatAssignments(assignments: readonly Assignment[], names: Map<number, string>): string {
  return [...assignments]
    .sort((a, b) => a.start - b.start)
    .map((a) => `${formatTime(a.start)}-${formatTime(a.end)} ${names.get(a.memberId) ?? ""}`)
    .join("，");
}

export function formatPlans(
  members: readonly Member[],
  days: readonly PlanDay[],
  plans: readonly DayPlan[],
): string[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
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
