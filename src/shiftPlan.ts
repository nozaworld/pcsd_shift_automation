// シフトの割り当て：営業時間と各メンバーの提出から，日ごとのシフトを決める．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる

// 時刻は0:00からの分で表す
export type TimeRange = { start: number; end: number };

export type Member = {
  // メンバーを区別する番号（日付名のシートの列など）
  id: number;
  name: string;
  isTrainee: boolean;
};

// 1日分の入力
export type PlanDay = {
  // B 列の営業時間（例: 「9:45-15:15」「9:45-12:00/13:00-15:15」「休業」）
  hours: string;
  // メンバーの id から，その日に出勤できる時間帯への対応．出勤できない人は含めない
  availability: Map<number, TimeRange[]>;
};

type Assignment = { memberId: number; start: number; end: number };

// 勤務の切れ目の刻み
const SLOT_MINUTES = 15;
// 1回の勤務の最短の長さ
const MIN_SHIFT_MINUTES = 90;
// 通常の営業の日のシフトの時間（開店10:00の15分前から閉店15:00の15分後まで）．
// これより始まりが遅いか終わりが早い日を，短縮営業の日とする
const NORMAL_START = 9 * 60 + 45;
const NORMAL_END = 15 * 60 + 15;
// 1つの時間帯の割り当てで比べる候補の人数の上限．人数が多いと計算が増えるので，
// 割り当てた時間が少ない順にこの人数までを候補にする
const MAX_CANDIDATES = 12;

const TIME_RANGE_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/;

// 「9:45-12:00/13:00-15:15」の形の文字列を時間帯の配列にする．この形でなければ null を返す
export function parseTimeRanges(text: string): TimeRange[] | null {
  const ranges: TimeRange[] = [];
  for (const part of text.trim().split("/")) {
    const match = part.match(TIME_RANGE_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = ""] = match;
    const range = { start: Number(sh) * 60 + Number(sm), end: Number(eh) * 60 + Number(em) };
    if (range.start >= range.end) return null;
    ranges.push(range);
  }
  return ranges.length > 0 ? ranges.sort((a, b) => a.start - b.start) : null;
}

// 分を「9:45」の形にする
function formatTime(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

// ranges のどれかが [start, end] をすべて含めば true を返す
function covers(ranges: TimeRange[], start: number, end: number): boolean {
  return ranges.some((r) => r.start <= start && end <= r.end);
}

// a と b の重なる部分を返す
function intersect(a: TimeRange[], b: TimeRange[]): TimeRange[] {
  const result: TimeRange[] = [];
  for (const x of a) {
    for (const y of b) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (start < end) result.push({ start, end });
    }
  }
  return result;
}

// 割り当ての評価．covered が長いほど，cost が小さいほど，segments が少ないほどよい
type Plan = { covered: number; cost: number; segments: Assignment[] };

function isBetter(a: Plan, b: Plan): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return a.segments.length < b.segments.length;
}

// 1つの時間帯 range に，同じ時刻に1人ずつ勤務を割り当てる．
// 各候補は range の中で1回だけ続けて勤務し，1回の勤務は90分以上（時間帯が90分より短ければ時間帯の全体）にする．
// 埋まる時間をできるだけ長くし，そのうえで2週間の勤務時間の偏り（勤務時間の2乗の和）を小さくする
function assignRange(
  range: TimeRange,
  candidates: { id: number; ranges: TimeRange[] }[],
  totals: Map<number, number>,
): Assignment[] {
  const points: number[] = [];
  for (let t = range.start; t < range.end; t += SLOT_MINUTES) points.push(t);
  points.push(range.end);
  const minLength = Math.min(MIN_SHIFT_MINUTES, range.end - range.start);
  const people = [...candidates]
    .sort((a, b) => (totals.get(a.id) ?? 0) - (totals.get(b.id) ?? 0) || a.id - b.id)
    .slice(0, MAX_CANDIDATES);

  // memo の鍵は「時刻の位置:もう勤務を割り当てた候補のビット」
  const memo = new Map<string, Plan>();
  const best = (i: number, used: number): Plan => {
    const empty: Plan = { covered: 0, cost: 0, segments: [] };
    if (i >= points.length - 1) return empty;
    const key = `${i}:${used}`;
    const cached = memo.get(key);
    if (cached) return cached;

    // この時刻からの15分を空けたままにする
    let result = best(i + 1, used);
    const start = points[i] ?? 0;
    people.forEach((person, k) => {
      if (used & (1 << k)) return;
      const total = totals.get(person.id) ?? 0;
      for (let j = i + 1; j < points.length; j++) {
        const end = points[j] ?? 0;
        if (!covers(person.ranges, start, end)) break;
        if (end - start < minLength) continue;
        const rest = best(j, used | (1 << k));
        const length = end - start;
        const candidate: Plan = {
          covered: rest.covered + length,
          cost: rest.cost + (total + length) ** 2 - total ** 2,
          segments: [{ memberId: person.id, start, end }, ...rest.segments],
        };
        if (isBetter(candidate, result)) result = candidate;
      }
    });
    memo.set(key, result);
    return result;
  };
  return best(0, 0).segments;
}

// 勤務の時間を totals に足す
function addTotals(totals: Map<number, number>, assignments: Assignment[]): void {
  for (const a of assignments) {
    totals.set(a.memberId, (totals.get(a.memberId) ?? 0) + a.end - a.start);
  }
}

// 勤務を「9:45-13:00 山田，13:00-15:15 田中」の形にする
function formatAssignments(assignments: Assignment[], names: Map<number, string>): string {
  return [...assignments]
    .sort((a, b) => a.start - b.start)
    .map((a) => `${formatTime(a.start)}-${formatTime(a.end)} ${names.get(a.memberId) ?? ""}`)
    .join("，");
}

// days を日付の順に割り当て，日ごとにシフトの列へ書く文字列を返す．
// - 営業時間が時間の形でない日（休業など）は，営業時間の文字列をそのまま返す
// - 経験者が1人も入れない日は「なし」を返す
export function planShifts(members: Member[], days: PlanDay[]): string[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
  const trainees = new Set(members.filter((m) => m.isTrainee).map((m) => m.id));
  const totals = new Map<number, number>();

  return days.map((day) => {
    const ranges = parseTimeRanges(day.hours);
    if (!ranges) return day.hours;

    const experienced: { id: number; ranges: TimeRange[] }[] = [];
    const learners: { id: number; ranges: TimeRange[] }[] = [];
    for (const [id, available] of day.availability) {
      (trainees.has(id) ? learners : experienced).push({ id, ranges: available });
    }

    const staff: Assignment[] = [];
    const first = ranges[0];
    const last = ranges[ranges.length - 1];
    const isShortDay = !!first && !!last && (first.start > NORMAL_START || last.end < NORMAL_END);
    // 短縮営業の日は，営業時間の全体に入れる経験者がいれば，その1人に全体を任せる
    const wholeDay = isShortDay
      ? experienced
          .filter((p) => ranges.every((r) => covers(p.ranges, r.start, r.end)))
          .sort((a, b) => (totals.get(a.id) ?? 0) - (totals.get(b.id) ?? 0) || a.id - b.id)[0]
      : undefined;
    if (wholeDay) {
      const assignments = ranges.map((r) => ({ memberId: wholeDay.id, ...r }));
      addTotals(totals, assignments);
      staff.push(...assignments);
    } else {
      for (const range of ranges) {
        const assignments = assignRange(range, experienced, totals);
        addTotals(totals, assignments);
        staff.push(...assignments);
      }
    }
    if (staff.length === 0) return "なし";

    // 研修生は，経験者のいる時間の中だけに入れる
    const training: Assignment[] = [];
    for (const range of ranges) {
      const staffed = staff
        .filter((a) => a.start >= range.start && a.end <= range.end)
        .map(({ start, end }) => ({ start, end }));
      const merged = mergeRanges(staffed);
      const assignments = assignRange(
        range,
        learners.map((p) => ({ id: p.id, ranges: intersect(p.ranges, merged) })),
        totals,
      );
      addTotals(totals, assignments);
      training.push(...assignments);
    }

    const text = formatAssignments(staff, names);
    return training.length > 0 ? `${text}（研修：${formatAssignments(training, names)}）` : text;
  });
}

// 隣り合う時間帯をつなげる
function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  const merged: TimeRange[] = [];
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}
