// シフトの列の値が，割り当ての規則（src/ui/usage.html の「シフトの自動作成」）を守っているかを調べる．
// 割り当てのコードとは別に，規則を出力の値から直接確かめる．
// 偏り（割合が揃っているか）と「2人では埋まらないときだけ3人以上」は，出力だけでは正しい値を決められないので調べない．

import { parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import type { Result } from "./fixture";

const MIN_SHIFT_MINUTES = 90;
const SLOT_MINUTES = 15;
const MAX_TRAINEES_PER_RANGE = 2;

// シフトの列の1つの勤務．
type Segment = TimeRange & { name: string };

// 「9:45-13:00 A，13:00-15:15 B（研修：9:45-12:45 C）」の形の値を，経験者と研修生の勤務に分けて読む．
// この形でなければ null を返す．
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

// ranges のうち，segments のどれにも含まれない部分を返す．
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

// 同じ種類の勤務どうしが重なっていれば，その組を返す．
function overlapping(segments: Segment[]): string[] {
  const found: string[] = [];
  segments.forEach((a, i) => {
    for (const b of segments.slice(i + 1)) {
      if (overlaps(a, b)) found.push(`${show(a)} ${a.name} と ${show(b)} ${b.name}`);
    }
  });
  return found;
}

// result の全部の日について，規則に反するところを「日付: 内容」の形で返す．規則を守っていれば空の配列を返す．
export function findRuleViolations(result: Result): string[] {
  const violations: string[] = [];
  const byName = new Map(result.columns.map((c) => [c.member.name, c]));

  for (const row of result.rows) {
    const report = (text: string) => violations.push(`${row.label}: ${text}`);
    const hours = parseTimeRanges(row.hours);
    // 提出を時間として読めた人の，その日の時間帯．
    const available = new Map<string, TimeRange[]>();
    for (const c of result.columns) {
      const ranges = parseTimeRanges(c.values.get(row.key) ?? "");
      if (ranges) available.set(c.member.name, ranges);
    }

    // 日の扱い: 営業しない日は営業時間の欄の値，経験者が1人も入れない日は「なし」．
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

    // 出した時間帯が90分より短い人（細切れOKの人）の，segment を含む短い時間帯．
    const shortWindow = (s: Segment) =>
      (available.get(s.name) ?? []).find(
        (r) => r.end - r.start < MIN_SHIFT_MINUTES && overlaps(r, s),
      );

    // 勤務の形: 提出と営業時間の中にあり，90分以上で，切れ目は15分刻みにある．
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

        // 90分より短くてよいのは，次のどれかに当たる勤務だけである．
        // - 細切れOKの人の勤務．
        // - 細切れOKの人の勤務に縮められた，同じ種類の勤務（その勤務と接している）．
        // - 営業の時間帯そのものが90分より短いときの，その時間帯の全体．
        if (s.end - s.start < MIN_SHIFT_MINUTES) {
          const trimmed = segments.some(
            (o) => o !== s && shortWindow(o) && (o.end === s.start || o.start === s.end),
          );
          const wholeShortRange =
            range && range.end - range.start < MIN_SHIFT_MINUTES && contains(s, range);
          if (!shortWindow(s) && !trimmed && !wholeShortRange) report(`${label}: 90分より短い`);
        }

        // 切れ目は，15分刻みの時刻か，提出・営業時間の端の時刻にある．
        const edges = [...submitted, ...hours].flatMap((r) => [r.start, r.end]);
        for (const t of [s.start, s.end]) {
          if (t % SLOT_MINUTES !== 0 && !edges.includes(t)) report(`${label}: 15分刻みでない`);
        }
      }
    }

    // 経験者の配置: 同じ時刻に1人だけ．誰もいない時間には，その時間を出した経験者がいない．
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

    // 研修生の配置: 1年生でない経験者のいる時間にだけ，同じ時刻に1人まで入る．
    // 1つの営業に入る研修生は2人までで，細切れOKの研修生はこの人数に数えない．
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
