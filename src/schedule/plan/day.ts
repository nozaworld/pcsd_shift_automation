// 1日の割り当て：短縮日に全時間入れる人，経験者，研修生の順に割り当てる．

import {
  covers,
  intersect,
  mergeRanges,
  parseTimeRanges,
  type TimeRange,
} from "../../lib/timeRange";
import { fillGaps, shortWindows } from "./gaps";
import type { Ledger } from "./ledger";
import { assignRange } from "./range";
import { MAX_PEOPLE_PER_RANGE, NORMAL_CLOSE, NORMAL_OPEN } from "./rules";
import type { Assignment, DayPlan, PlanDay } from "./types";

// ledger のもとで1日分を割り当てる．ledger には，この日の勤務時間を足していく．
// excluded の人は，この日の候補から外す．
export function planDay(
  day: PlanDay,
  trainees: Set<number>,
  firstYears: Set<number>,
  ledger: Ledger,
  marginMinutes: number,
  excluded?: number,
): DayPlan {
  const ranges = parseTimeRanges(day.hours);
  if (!ranges) return { staff: [], training: [] };

  const experienced: { id: number; ranges: TimeRange[] }[] = [];
  const learners: { id: number; ranges: TimeRange[] }[] = [];
  for (const [id, available] of day.availability) {
    if (id === excluded) continue;
    (trainees.has(id) ? learners : experienced).push({ id, ranges: available });
  }

  const staff: Assignment[] = [];
  const first = ranges[0];
  const last = ranges[ranges.length - 1];
  const isShortDay =
    !!first &&
    !!last &&
    (first.start > NORMAL_OPEN - marginMinutes || last.end < NORMAL_CLOSE + marginMinutes);
  // 短縮営業の日は，営業時間の全体に入れる経験者がいれば，その1人に全体を任せる．
  const wholeDay = isShortDay
    ? experienced
        .filter((p) => ranges.every((r) => covers(p.ranges, r.start, r.end)))
        .sort((a, b) => ledger.ratio(a.id) - ledger.ratio(b.id) || a.id - b.id)[0]
    : undefined;
  for (const range of ranges) {
    // 1回の勤務を90分以上にして割り当て，残った空きを短い時間帯の経験者で埋める．
    const longShifts = wholeDay
      ? [{ memberId: wholeDay.id, ...range }]
      : assignRange(range, experienced, ledger, {
          maxPeople: MAX_PEOPLE_PER_RANGE,
          strict: false,
        });
    const assignments = fillGaps(
      range,
      longShifts,
      shortWindows(experienced, range),
      ledger,
      "trim",
    );
    ledger.add(assignments);
    staff.push(...assignments);
  }
  if (staff.length === 0) return { staff, training: [] };

  // 研修生は，1年生でない経験者のいる時間（研修できる時間）の中だけに入れる．
  // 1年生の経験者しかいない時間には，研修生を入れない．
  // 経験者と同じく，90分以上の割り当ての後に，残った研修生のいない時間を細切れOKの研修生で埋める．
  const training: Assignment[] = [];
  for (const range of ranges) {
    const staffed = staff
      .filter((a) => a.start >= range.start && a.end <= range.end)
      .filter((a) => !firstYears.has(a.memberId))
      .map(({ start, end }) => ({ start, end }));
    const merged = mergeRanges(staffed);
    const longTraining = assignRange(
      range,
      learners.map((p) => ({ id: p.id, ranges: intersect(p.ranges, merged) })),
      ledger,
      { maxPeople: MAX_PEOPLE_PER_RANGE, strict: true },
    );
    const assignments = fillGaps(
      range,
      longTraining,
      shortWindows(learners, range, merged),
      ledger,
      "exclusive",
    );
    ledger.add(assignments);
    training.push(...assignments);
  }
  return { staff, training };
}
