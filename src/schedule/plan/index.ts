// シフトの割り当て：営業時間と各メンバーの提出から，日ごとのシフトを決める．入口は planShifts．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．
// 規則の優先の順と各ファイルの役割は README.md に書いてある．

import { DEFAULT_SHIFT_MARGIN_MINUTES, formatTime, parseTimeRanges } from "../../lib/timeRange";
import { submittedMinutes } from "./ledger";
import { firstPass, fourthPass, secondPass, thirdPass } from "./passes";
import type { Assignment, Member, PlanDay } from "./types";

export type { Member, PlanDay } from "./types";

// 勤務を「9:45-13:00 山田，13:00-15:15 田中」の形にする．
function formatAssignments(assignments: readonly Assignment[], names: Map<number, string>): string {
  return [...assignments]
    .sort((a, b) => a.start - b.start)
    .map((a) => `${formatTime(a.start)}-${formatTime(a.end)} ${names.get(a.memberId) ?? ""}`)
    .join("，");
}

// days を割り当て，日ごとにシフトの列へ書く文字列を返す．
// - 1stパス: firstPass で，日付の順に1日ずつ割り当てる．
// - 2ndパス: secondPass で1日ずつ決め直す．
// - 3rdパス: thirdPass で，1人を外して決め直す改善を見つからなくなるまで繰り返す．
// - 4thパス: fourthPass で，出した時間があるのに勤務が0分の経験者を救う．
// - 営業時間が時間の形でない日（休業など）は，営業時間の文字列をそのまま返す．
// - 経験者が1人も入れない日は「なし」を返す．
// marginMinutes は営業時間の余白（分）で，短縮営業の日を見分けるのに使う．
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
