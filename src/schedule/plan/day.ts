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

function assignStaff(
  ranges: readonly TimeRange[],
  experienced: { id: number; ranges: TimeRange[] }[],
  learners: { id: number; ranges: TimeRange[] }[],
  firstYears: Set<number>,
  ledger: Ledger,
  forced?: { id: number; rangeIndex: number },
): Assignment[] | null {
  const staff: Assignment[] = [];
  const teaching = {
    learnerRanges: mergeRanges(learners.flatMap((p) => p.ranges)),
    firstYears,
  };
  for (const [k, range] of ranges.entries()) {
    const required = forced?.rangeIndex === k ? forced.id : undefined;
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

  const training: Assignment[] = [];
  for (const range of ranges) {
    const staffed = staff
      .filter((a) => a.start >= range.start && a.end <= range.end)
      .filter((a) => !firstYears.has(a.memberId))
      .map(({ start, end }) => ({ start, end }));
    const merged = mergeRanges(staffed);
    const assignments = assignRange(
      range,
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
