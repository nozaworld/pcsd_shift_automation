import { parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import type { Result } from "./fixture";

const MIN_SHIFT_MINUTES = 90;
const SLOT_MINUTES = 15;
const MAX_TRAINEES_PER_RANGE = 2;

type Segment = TimeRange & { name: string };

export function parseShiftCell(cell: string): { staff: Segment[]; training: Segment[] } | null {
  const match = cell.match(/^(.*?)(?:（研修：(.*)）)?$/);
  const staff = parseSegments(match?.[1] ?? "");
  const training = match?.[2] === undefined ? [] : parseSegments(match[2]);
  return staff && training ? { staff, training } : null;
}

function parseSegments(text: string): Segment[] | null {
  const segments: Segment[] = [];
  for (const part of text.split("，")) {
    const match = part.match(/^(\d{1,2}:\d{2}-\d{1,2}:\d{2}) (\S+)$/);
    const range = parseTimeRanges(match?.[1] ?? "")?.[0];
    if (!match || !range) return null;
    segments.push({ ...range, name: match[2] ?? "" });
  }
  return segments;
}

function contains(outer: TimeRange, inner: TimeRange): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function show(r: TimeRange): string {
  const time = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  return `${time(r.start)}-${time(r.end)}`;
}

function uncovered(ranges: TimeRange[], segments: TimeRange[]): TimeRange[] {
  let rest = ranges.map((r) => ({ ...r }));
  for (const s of segments) {
    rest = rest.flatMap((r) => {
      if (!overlaps(r, s)) return [r];
      const pieces: TimeRange[] = [];
      if (r.start < s.start) pieces.push({ start: r.start, end: s.start });
      if (s.end < r.end) pieces.push({ start: s.end, end: r.end });
      return pieces;
    });
  }
  return rest;
}

function overlapping(segments: Segment[]): string[] {
  const found: string[] = [];
  segments.forEach((a, i) => {
    for (const b of segments.slice(i + 1)) {
      if (overlaps(a, b)) found.push(`${show(a)} ${a.name} と ${show(b)} ${b.name}`);
    }
  });
  return found;
}

export function findRuleViolations(result: Result): string[] {
  const violations: string[] = [];
  const byName = new Map(result.columns.map((c) => [c.member.name, c]));

  for (const row of result.rows) {
    const report = (text: string) => violations.push(`${row.label}: ${text}`);
    const hours = parseTimeRanges(row.hours);
    const available = new Map<string, TimeRange[]>();
    for (const c of result.columns) {
      const ranges = parseTimeRanges(c.values.get(row.key) ?? "");
      if (ranges) available.set(c.member.name, ranges);
    }

    if (!hours) {
      if (row.shift !== row.hours)
        report(`営業時間の欄の値「${row.hours}」ではなく「${row.shift}」`);
      continue;
    }
    const experiencedCanWork = [...available].some(
      ([name, ranges]) =>
        !byName.get(name)?.member.isTrainee &&
        ranges.some((r) => hours.some((h) => overlaps(r, h))),
    );
    if (row.shift === "なし") {
      if (experiencedCanWork) report("営業時間に出られる経験者がいるのに「なし」");
      continue;
    }
    if (!experiencedCanWork) report(`営業時間に出られる経験者がいないのに「${row.shift}」`);

    const cell = parseShiftCell(row.shift);
    if (!cell) {
      report(`シフトの値を読めない「${row.shift}」`);
      continue;
    }

    const shortWindow = (s: Segment) =>
      (available.get(s.name) ?? []).find(
        (r) => r.end - r.start < MIN_SHIFT_MINUTES && overlaps(r, s),
      );

    for (const [kind, segments] of [
      ["経験者", cell.staff],
      ["研修生", cell.training],
    ] as const) {
      for (const s of segments) {
        const label = `${kind} ${show(s)} ${s.name}`;
        const member = byName.get(s.name)?.member;
        if (!member) {
          report(`${label}: 返信のない人`);
          continue;
        }
        if (member.isTrainee !== (kind === "研修生")) report(`${label}: 種類が異なる人`);
        const submitted = available.get(s.name) ?? [];
        const range = hours.find((h) => contains(h, s));
        if (!submitted.some((r) => contains(r, s))) report(`${label}: 提出の時間帯の外`);
        if (!range) report(`${label}: 営業時間の外`);

        if (s.end - s.start < MIN_SHIFT_MINUTES) {
          const trimmed = segments.some(
            (o) => o !== s && shortWindow(o) && (o.end === s.start || o.start === s.end),
          );
          const wholeShortRange =
            range && range.end - range.start < MIN_SHIFT_MINUTES && contains(s, range);
          if (!shortWindow(s) && !trimmed && !wholeShortRange) report(`${label}: 90分より短い`);
        }

        const edges = [...submitted, ...hours].flatMap((r) => [r.start, r.end]);
        for (const t of [s.start, s.end]) {
          if (t % SLOT_MINUTES !== 0 && !edges.includes(t)) report(`${label}: 15分刻みでない`);
        }
      }
    }

    for (const pair of overlapping(cell.staff)) report(`経験者が同じ時刻に2人: ${pair}`);
    const empty = uncovered(hours, cell.staff);
    for (const [name, ranges] of available) {
      if (byName.get(name)?.member.isTrainee) continue;
      for (const gap of empty) {
        if (ranges.some((r) => overlaps(r, gap))) {
          report(`誰もいない ${show(gap)} に出られる経験者 ${name} が入っていない`);
        }
      }
    }

    const teachers = cell.staff.filter((s) => !byName.get(s.name)?.member.isFirstYear);
    for (const t of cell.training) {
      if (uncovered([t], teachers).length > 0) {
        report(`研修生 ${show(t)} ${t.name}: 1年生でない経験者のいない時間を含む`);
      }
    }
    for (const pair of overlapping(cell.training)) report(`研修生が同じ時刻に2人: ${pair}`);
    for (const h of hours) {
      const counted = new Set(
        cell.training.filter((t) => contains(h, t) && !shortWindow(t)).map((t) => t.name),
      );
      if (counted.size > MAX_TRAINEES_PER_RANGE) {
        report(`${show(h)} の研修生が${counted.size}人`);
      }
    }
  }
  return violations;
}
