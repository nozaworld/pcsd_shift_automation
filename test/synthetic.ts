import { formatTime, parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import type { Member, PlanDay } from "../src/schedule/plan";

const DAY_HOURS = [
  "9:45-15:15",
  "9:45-15:15",
  "9:45-12:00/13:00-15:15",
  "9:45-15:15",
  "休業",
  "9:45-15:15",
  "10:30-14:00",
  "9:45-15:15",
  "9:45-12:00/13:00-15:15",
  "9:45-15:15",
] as const;

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function slot(next: () => number, from: number, to: number): number {
  return from + Math.floor(next() * ((to - from) / 15 + 1)) * 15;
}

function availabilityOf(next: () => number, hours: readonly TimeRange[]): TimeRange[] {
  const open = hours[0]?.start ?? 0;
  const close = hours[hours.length - 1]?.end ?? 0;
  if (next() < 0.15) {
    const start = slot(next, open, close - 75);
    return [{ start, end: start + slot(next, 45, 75) }];
  }
  const start = slot(next, open, close - 90);
  const end = Math.min(close, start + slot(next, 90, 330));
  const ranges = [{ start, end }];
  if (next() < 0.3 && end + 120 <= close) {
    const second = slot(next, end + 30, close - 90);
    ranges.push({ start: second, end: close });
  }
  return ranges;
}

export function syntheticInput(
  memberCount: number,
  seed = 1,
): {
  members: Member[];
  days: PlanDay[];
} {
  const next = random(seed);
  const members: Member[] = Array.from({ length: memberCount }, (_, i) => {
    const isTrainee = i % 5 === 4;
    return {
      id: i + 3,
      name: `M${String(i + 1).padStart(3, "0")}`,
      isTrainee,
      isFirstYear: !isTrainee && i % 7 === 3,
    };
  });
  const days: PlanDay[] = DAY_HOURS.map((hours) => {
    const availability = new Map<number, TimeRange[]>();
    const ranges = parseTimeRanges(hours);
    if (ranges) {
      for (const m of members) {
        if (next() < 0.6) {
          const text = availabilityOf(next, ranges)
            .map((r) => `${formatTime(r.start)}-${formatTime(r.end)}`)
            .join("/");
          const parsed = parseTimeRanges(text);
          if (parsed) availability.set(m.id, parsed);
        }
      }
    }
    return { hours, availability };
  });
  return { members, days };
}
