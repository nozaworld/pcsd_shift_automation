// 1日の割り当て：短縮日に全時間入れる人，経験者，研修生の順に割り当てる．

import {
  covers,
  intersect,
  mergeRanges,
  parseTimeRanges,
  type TimeRange,
} from "../../lib/timeRange";
import { shortWindows } from "./gaps";
import type { Ledger } from "./ledger";
import { assignRange } from "./range";
import { MAX_PEOPLE_PER_RANGE, NORMAL_CLOSE, NORMAL_OPEN } from "./rules";
import type { Assignment, DayPlan, PlanDay } from "./types";

// day が短縮日なら，営業時間の全体（昼休みで分かれる日は午前と午後の両方の全体）を出した経験者の id を返す．
// 短縮日でないか，該当者がいなければ空の配列を返す．excluded の人は含めない．
export function wholeDayCandidates(
  day: PlanDay,
  trainees: Set<number>,
  marginMinutes: number,
  excluded?: number,
): number[] {
  const ranges = parseTimeRanges(day.hours);
  const first = ranges?.[0];
  const last = ranges?.[ranges.length - 1];
  if (!ranges || !first || !last) return [];
  const isShortDay =
    first.start > NORMAL_OPEN - marginMinutes || last.end < NORMAL_CLOSE + marginMinutes;
  if (!isShortDay) return [];
  return [...day.availability]
    .filter(([id]) => id !== excluded && !trainees.has(id))
    .filter(([, available]) => ranges.every((r) => covers(available, r.start, r.end)))
    .map(([id]) => id);
}

// 経験者を営業ごとに割り当て，ledger に足して返す．forced を渡すと，forced.rangeIndex 番目の営業に
// forced.id の人を必ず入れる．その人が入れなければ null を返す．
// 経験者の選び方は，埋まる時間と人数の次に，研修できる時間（1年生でない経験者の勤務と研修生の出した時間が
// 重なる時間）が長いものを選び，その次に偏りの値で選ぶ．learners は研修生の出した時間帯である．
function assignStaff(
  ranges: readonly TimeRange[],
  experienced: { id: number; ranges: TimeRange[] }[],
  learners: { id: number; ranges: TimeRange[] }[],
  firstYears: Set<number>,
  ledger: Ledger,
  forced?: { id: number; rangeIndex: number },
): Assignment[] | null {
  const staff: Assignment[] = [];
  // 研修生の出した時間帯をつなげる．2人の研修生が同じ時間を出しても，研修できる時間は1回だけ数える．
  const teaching = {
    learnerRanges: mergeRanges(learners.flatMap((p) => p.ranges)),
    firstYears,
  };
  for (const [k, range] of ranges.entries()) {
    // 90分以上の勤務と，細切れOKの経験者の時間帯のとおりの勤務を組み合わせて割り当てる．
    const required = forced?.rangeIndex === k ? forced.id : undefined;
    // 長い勤務の候補は，出した時間帯1つにつき1つ作る．時間帯を分けて出した人だけが，同じ営業に2回入れる．
    const assignments = assignRange(
      range,
      experienced.flatMap((p) => p.ranges.map((r) => ({ id: p.id, ranges: [r] }))),
      ledger,
      { maxPeople: MAX_PEOPLE_PER_RANGE, strict: false },
      shortWindows(experienced, range),
      required,
      teaching,
    );
    if (required !== undefined && !assignments.some((a) => a.memberId === required)) return null;
    ledger.add(assignments);
    staff.push(...assignments);
  }
  return staff;
}

// ledger のもとで1日分を割り当てる．ledger には，この日の勤務時間を足していく．
// excluded の人は，この日の候補から外す．
// required を渡すと，その経験者を必ず入れる（4thパスで使う）．このときは短縮日に全時間入れる人の規則を使わず，
// その人がどれかの営業に入る割り当てのうち，埋まる時間が長く，偏りの増え方が小さいものを選ぶ．
// その人が入れなければ，staff が空の割り当てを返す．
export function planDay(
  day: PlanDay,
  trainees: Set<number>,
  firstYears: Set<number>,
  ledger: Ledger,
  marginMinutes: number,
  excluded?: number,
  required?: number,
): DayPlan {
  const ranges = parseTimeRanges(day.hours);
  if (!ranges) return { staff: [], training: [] };

  const experienced: { id: number; ranges: TimeRange[] }[] = [];
  const learners: { id: number; ranges: TimeRange[] }[] = [];
  for (const [id, available] of day.availability) {
    if (id === excluded) continue;
    (trainees.has(id) ? learners : experienced).push({ id, ranges: available });
  }

  let staff: Assignment[];
  if (required !== undefined) {
    // どの営業に入れるかを1つずつ試し，埋まる時間が長く，偏りの増え方が小さいものを選ぶ．
    let best: { staff: Assignment[]; covered: number; cost: number } | undefined;
    for (const rangeIndex of ranges.keys()) {
      const trial = ledger.copy();
      const before = trial.cost();
      const result = assignStaff(ranges, experienced, learners, firstYears, trial, {
        id: required,
        rangeIndex,
      });
      if (!result) continue;
      const covered = result.reduce((sum, a) => sum + a.end - a.start, 0);
      const cost = trial.cost() - before;
      if (!best || covered > best.covered || (covered === best.covered && cost < best.cost)) {
        best = { staff: result, covered, cost };
      }
    }
    if (!best) return { staff: [], training: [] };
    staff = best.staff;
    ledger.add(staff);
  } else {
    // 短縮日に全時間入れる人がいれば，全時間入れたときの偏りの増え方が最も小さい人（同じなら先に返信した人）に
    // 全体を任せる．この日は細切れOKの経験者を入れない．
    const dayLength = ranges.reduce((sum, r) => sum + r.end - r.start, 0);
    const wholeDay = wholeDayCandidates(day, trainees, marginMinutes, excluded).sort(
      (a, b) => ledger.costOf(a, dayLength) - ledger.costOf(b, dayLength) || a - b,
    )[0];
    if (wholeDay !== undefined) {
      staff = ranges.map((range) => ({ memberId: wholeDay, ...range }));
      ledger.add(staff);
    } else {
      staff = assignStaff(ranges, experienced, learners, firstYears, ledger) ?? [];
    }
  }
  if (staff.length === 0) return { staff, training: [] };

  // 研修生は，1年生でない経験者のいる時間（研修できる時間）の中だけに入れる．
  // 1年生の経験者しかいない時間には，研修生を入れない．
  // 細切れOKの研修生は，研修できる時間に収まる時間帯だけを，出したとおりの時間で候補にする．
  const training: Assignment[] = [];
  for (const range of ranges) {
    const staffed = staff
      .filter((a) => a.start >= range.start && a.end <= range.end)
      .filter((a) => !firstYears.has(a.memberId))
      .map(({ start, end }) => ({ start, end }));
    const merged = mergeRanges(staffed);
    const assignments = assignRange(
      range,
      // 出した時間帯1つにつき1つの候補にする．研修できる時間と重ねた部分が分かれても，1回だけ入る．
      learners.flatMap((p) => p.ranges.map((r) => ({ id: p.id, ranges: intersect([r], merged) }))),
      ledger,
      { maxPeople: MAX_PEOPLE_PER_RANGE, strict: true },
      shortWindows(learners, range, merged),
    );
    ledger.add(assignments);
    training.push(...assignments);
  }
  return { staff, training };
}
