// シフトの割り当て：営業時間と各メンバーの提出から，日ごとのシフトを決める．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import {
  DEFAULT_SHIFT_MARGIN_MINUTES,
  formatTime,
  parseTimeRanges,
  type TimeRange,
} from "../lib/timeRange";

export type Member = {
  // メンバーを区別する番号（日付名のシートの列など）．
  id: number;
  name: string;
  isTrainee: boolean;
  // 1年生なら true．研修生と同じ時間に入る経験者には，1年生を選ばない．
  isFirstYear: boolean;
};

// 1日分の入力．
export type PlanDay = {
  // B 列の営業時間（例: 「9:45-15:15」「9:45-12:00/13:00-15:15」「休業」）．
  hours: string;
  // メンバーの id から，その日に出勤できる時間帯への対応．出勤できない人は含めない．
  availability: Map<number, TimeRange[]>;
};

// filler は，細切れOKの人として空きを埋める勤務なら true（人数の上限に数えない）．
type Assignment = { memberId: number; start: number; end: number; filler?: boolean };

// 勤務の切れ目の刻み．
const SLOT_MINUTES = 15;
// 1回の勤務の最短の長さ．
const MIN_SHIFT_MINUTES = 90;
// 通常の営業の日の開店と閉店の時刻．この時刻に営業時間の余白を足したシフトの時間より，
// 始まりが遅いか終わりが早い日を，短縮営業の日とする．
const NORMAL_OPEN = 10 * 60;
const NORMAL_CLOSE = 15 * 60;
// 1つの時間帯の割り当てで比べる候補の人数の上限．人数が多いと計算が増えるので，
// 割り当てた時間が少ない順にこの人数までを候補にする．
const MAX_CANDIDATES = 12;
// 1つの営業（昼休みで分かれる日は午前と午後のそれぞれ）に入る人数の上限（交代1回まで）．
// - 経験者は，上限の人数では埋まらない時間がある場合に限って上限を超える．
//   空きを埋める細切れOKの経験者（fillGaps）は，この人数に数えない．
// - 研修生は，研修できない時間が残っても上限を超えない．
//   本人の希望で入る細切れOKの研修生（fillGaps）は，この人数に数えない．
const MAX_PEOPLE_PER_RANGE = 2;

// ranges のどれかが [start, end] をすべて含めば true を返す．
function covers(ranges: TimeRange[], start: number, end: number): boolean {
  return ranges.some((r) => r.start <= start && end <= r.end);
}

// a と b の重なる部分を返す．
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

// 割り当ての評価．次の順に比べる．
// 1. covered（埋まる時間）が長いほどよい．
// 2. 勤務の数（1人1回なので人数）が limit 以下のほうがよい．
// 3. cost（勤務時間の偏り）が小さいほどよい．
// 4. 勤務の数が少ないほどよい．
type Plan = { covered: number; cost: number; segments: Assignment[] };

function isBetter(a: Plan, b: Plan, limit: number): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  const aOver = a.segments.length > limit;
  const bOver = b.segments.length > limit;
  if (aOver !== bOver) return bOver;
  if (a.cost !== b.cost) return a.cost < b.cost;
  return a.segments.length < b.segments.length;
}

// 2週間の勤務時間と出した時間（提出のうち営業時間に重なる部分の合計）．
// 偏りは「勤務時間の2乗 ÷ 出した時間」の和で測る．この値を小さくすると，出した時間に対する勤務時間の割合が揃う．
class Ledger {
  constructor(
    private readonly submitted: Map<number, number>,
    private readonly worked: Map<number, number> = new Map(),
  ) {}

  // id の人の出した時間．0 で割らないよう，出した時間がなければ1分とする．
  private submittedOf(id: number): number {
    return this.submitted.get(id) || 1;
  }

  // id の人の，出した時間に対する勤務時間の割合を返す．
  ratio(id: number): number {
    return (this.worked.get(id) ?? 0) / this.submittedOf(id);
  }

  // id の人に length 分の勤務を足したときの，偏りの増え方を返す．
  costOf(id: number, length: number): number {
    const worked = this.worked.get(id) ?? 0;
    return ((worked + length) ** 2 - worked ** 2) / this.submittedOf(id);
  }

  // 全員の偏りを返す．
  cost(): number {
    let cost = 0;
    for (const [id, worked] of this.worked) cost += worked ** 2 / this.submittedOf(id);
    return cost;
  }

  // 勤務の時間を足す．
  add(assignments: Assignment[]): void {
    for (const a of assignments) {
      this.worked.set(a.memberId, (this.worked.get(a.memberId) ?? 0) + a.end - a.start);
    }
  }

  // 勤務時間を写した新しい Ledger を返す．出した時間は共有する．
  copy(): Ledger {
    return new Ledger(this.submitted, new Map(this.worked));
  }
}

// n の2進数で1の桁の数を返す．
function bitCount(n: number): number {
  let count = 0;
  for (let rest = n; rest !== 0; rest &= rest - 1) count++;
  return count;
}

// 1つの時間帯 range に，同じ時刻に1人ずつ勤務を割り当てる．
// 各候補は range の中で1回だけ続けて勤務し，1回の勤務は90分以上（時間帯が90分より短ければ時間帯の全体）にする．
// 埋まる時間をできるだけ長くし，そのうえで人数を limit.maxPeople 以下にし，
// そのうえで2週間の勤務時間の偏り（Ledger）を小さくする．
// limit.strict が true なら，埋まらない時間が残っても limit.maxPeople を超えない．
function assignRange(
  range: TimeRange,
  candidates: { id: number; ranges: TimeRange[] }[],
  ledger: Ledger,
  limit: { maxPeople: number; strict: boolean },
): Assignment[] {
  const points: number[] = [];
  for (let t = range.start; t < range.end; t += SLOT_MINUTES) points.push(t);
  points.push(range.end);
  const minLength = Math.min(MIN_SHIFT_MINUTES, range.end - range.start);
  const people = [...candidates]
    .sort((a, b) => ledger.ratio(a.id) - ledger.ratio(b.id) || a.id - b.id)
    .slice(0, MAX_CANDIDATES);

  // memo の鍵は「時刻の位置:もう勤務を割り当てた候補のビット」．
  const memo = new Map<string, Plan>();
  const best = (i: number, used: number): Plan => {
    const empty: Plan = { covered: 0, cost: 0, segments: [] };
    if (i >= points.length - 1) return empty;
    const key = `${i}:${used}`;
    const cached = memo.get(key);
    if (cached) return cached;

    // この時刻から後に割り当ててよい人数．used の候補はもう割り当てている．
    // 候補を比べる状態ごとに同じ値なので，この比べ方でも時刻の位置ごとの最善を組み合わせられる．
    const rest = limit.maxPeople - bitCount(used);
    // この時刻からの15分を空けたままにする．
    let result = best(i + 1, used);
    const start = points[i] ?? 0;
    people.forEach((person, k) => {
      if (used & (1 << k)) return;
      if (limit.strict && rest <= 0) return;
      for (let j = i + 1; j < points.length; j++) {
        const end = points[j] ?? 0;
        if (!covers(person.ranges, start, end)) break;
        if (end - start < minLength) continue;
        const after = best(j, used | (1 << k));
        const length = end - start;
        const candidate: Plan = {
          covered: after.covered + length,
          cost: after.cost + ledger.costOf(person.id, length),
          segments: [{ memberId: person.id, start, end }, ...after.segments],
        };
        if (isBetter(candidate, result, rest)) result = candidate;
      }
    });
    memo.set(key, result);
    return result;
  };
  return best(0, 0).segments;
}

// ranges が window と重なる長さの和を返す．
function overlapLength(ranges: TimeRange[], window: TimeRange): number {
  return ranges.reduce(
    (sum, r) => sum + Math.max(0, Math.min(r.end, window.end) - Math.max(r.start, window.start)),
    0,
  );
}

// 時間帯 range のうち，assignments の勤務がない時間（空き）を返す．
function gapsOf(range: TimeRange, assignments: Assignment[]): TimeRange[] {
  const gaps: TimeRange[] = [];
  let cursor = range.start;
  for (const a of [...assignments].sort((x, y) => x.start - y.start)) {
    if (cursor < a.start) gaps.push({ start: cursor, end: a.start });
    cursor = Math.max(cursor, a.end);
  }
  if (cursor < range.end) gaps.push({ start: cursor, end: range.end });
  return gaps;
}

// assignments の勤務から，window と重なる部分を除く．
function trimAround(assignments: Assignment[], window: TimeRange): Assignment[] {
  return assignments.flatMap((a) => {
    if (a.end <= window.start || window.end <= a.start) return [a];
    const pieces: Assignment[] = [];
    if (a.start < window.start) pieces.push({ ...a, end: window.start });
    if (window.end < a.end) pieces.push({ ...a, start: window.end });
    return pieces;
  });
}

// 細切れOKの人どうしの勤務が重なる部分を，片方を縮めてなくす．
// 縮めた後の2人の勤務のうち短い方が長くなるほうを縮める．同じなら出した時間に対する勤務時間の割合が
// 大きい人を縮め，それも同じなら id が大きい人（後に返信した人）を縮める．
function resolveOverlaps(windows: Assignment[], ledger: Ledger): Assignment[] {
  const result: Assignment[] = [];
  for (const w of [...windows].sort((a, b) => a.start - b.start || a.end - b.end)) {
    let next = { ...w };
    const prev = result[result.length - 1];
    if (prev && next.start < prev.end) {
      // 後の人を前の人の終わりから始めるか，前の人を後の人の始まりで終えるか．
      const laterTrimmed = { ...next, start: prev.end };
      const earlierTrimmed = { ...prev, end: next.start };
      const shorterIfLaterTrimmed = Math.min(
        prev.end - prev.start,
        laterTrimmed.end - laterTrimmed.start,
      );
      const shorterIfEarlierTrimmed = Math.min(
        earlierTrimmed.end - earlierTrimmed.start,
        next.end - next.start,
      );
      const prevTotal = ledger.ratio(prev.memberId);
      const nextTotal = ledger.ratio(next.memberId);
      const trimLater =
        shorterIfLaterTrimmed !== shorterIfEarlierTrimmed
          ? shorterIfLaterTrimmed > shorterIfEarlierTrimmed
          : prevTotal !== nextTotal
            ? nextTotal > prevTotal
            : next.memberId > prev.memberId;
      if (trimLater) {
        next = laterTrimmed;
      } else {
        result[result.length - 1] = earlierTrimmed;
      }
    }
    result.push(next);
  }
  return result.filter((a) => a.start < a.end);
}

// 2段目の割り当ての評価．次の順に比べる．
// 1. covered（空きのうち埋まる時間）が長いほどよい．
// 2. people（細切れOKの人の人数）が少ないほどよい．
// 3. cost（勤務時間の偏り）が小さいほどよい．
// 4. ids（細切れOKの人の id を小さい順に並べたもの）を前から比べ，小さい id（先に返信した人）を含むほどよい．
type GapPlan = { covered: number; people: number; cost: number; ids: number[] };

function isBetterGapPlan(a: GapPlan, b: GapPlan): boolean {
  if (a.covered !== b.covered) return a.covered > b.covered;
  if (a.people !== b.people) return a.people < b.people;
  if (a.cost !== b.cost) return a.cost < b.cost;
  for (let i = 0; i < Math.min(a.ids.length, b.ids.length); i++) {
    const x = a.ids[i] ?? 0;
    const y = b.ids[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

// 細切れOKの人の時間帯（出した時間帯のうち90分より短いもの）を返す．
// - 経験者（within が undefined）は，range の外を除いた部分を時間帯とする．
// - 研修生は，時間帯の全体が within（研修できる時間）に収まるものだけを，申請したとおりの時間で返す．
function shortWindows(
  candidates: { id: number; ranges: TimeRange[] }[],
  range: TimeRange,
  within?: TimeRange[],
): Assignment[] {
  return candidates.flatMap((p) =>
    p.ranges
      .filter((r) => r.end - r.start < MIN_SHIFT_MINUTES)
      .filter((r) => !within || covers(within, r.start, r.end))
      .map((r) => ({
        memberId: p.id,
        start: Math.max(r.start, range.start),
        end: Math.min(r.end, range.end),
        filler: true,
      }))
      .filter((w) => w.start < w.end),
  );
}

// 1段目（assignRange）で埋まらなかった空きを，細切れOKの人の時間帯 windows で埋める．
// - 細切れOKの人は，空きを含む時間帯の全体を1回の勤務にする．
//   1段目で勤務がある人も，別の短い時間帯が空きを含めば入れる．
// - 1段目の勤務と重なる部分は，1段目の勤務を縮める．
// - 細切れOKの人どうしが重なるとき，overlap が "trim"（経験者）なら resolveOverlaps で片方を縮めて
//   両方を入れ，"exclusive"（研修生）なら縮めずに片方だけを入れる．
// - 細切れOKの人の組み合わせは，すべて試して isBetterGapPlan で選ぶ．
function fillGaps(
  range: TimeRange,
  longShifts: Assignment[],
  candidates: Assignment[],
  ledger: Ledger,
  overlap: "trim" | "exclusive",
): Assignment[] {
  const gaps = gapsOf(range, longShifts);
  const windows = candidates.filter((w) => overlapLength(gaps, w) > 0);
  if (windows.length === 0) return longShifts;

  let best: { plan: GapPlan; assignments: Assignment[] } | undefined;
  for (let mask = 0; mask < 1 << windows.length; mask++) {
    const chosen = windows.filter((_, k) => mask & (1 << k));
    if (
      overlap === "exclusive" &&
      chosen.some((w, k) => overlapLength(chosen.slice(k + 1), w) > 0)
    ) {
      continue;
    }
    const merged = mergeRanges(chosen.map(({ start, end }) => ({ start, end })));
    const layout = overlap === "trim" ? resolveOverlaps(chosen, ledger) : chosen;
    const assignments = [...layout.reduce(trimAround, longShifts), ...layout];

    const lengths = new Map<number, number>();
    for (const a of assignments) {
      lengths.set(a.memberId, (lengths.get(a.memberId) ?? 0) + a.end - a.start);
    }
    let cost = 0;
    for (const [id, length] of lengths) cost += ledger.costOf(id, length);
    const ids = [...new Set(chosen.map((w) => w.memberId))].sort((a, b) => a - b);
    const plan: GapPlan = {
      covered: gaps.reduce((sum, gap) => sum + overlapLength(merged, gap), 0),
      people: ids.length,
      cost,
      ids,
    };
    if (!best || isBetterGapPlan(plan, best.plan)) best = { plan, assignments };
  }
  return best?.assignments ?? longShifts;
}

// 勤務を「9:45-13:00 山田，13:00-15:15 田中」の形にする．
function formatAssignments(assignments: Assignment[], names: Map<number, string>): string {
  return [...assignments]
    .sort((a, b) => a.start - b.start)
    .map((a) => `${formatTime(a.start)}-${formatTime(a.end)} ${names.get(a.memberId) ?? ""}`)
    .join("，");
}

// 1日分の割り当て．
type DayPlan = { staff: Assignment[]; training: Assignment[] };

// ledger のもとで1日分を割り当てる．ledger には，この日の勤務時間を足していく．
// excluded の人は，この日の候補から外す．
function planDay(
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

// plans のうち i 番目以外の日の勤務時間を足した Ledger を返す．i を省くと全部の日を足す．
function ledgerExcept(plans: DayPlan[], submitted: Map<number, number>, i = -1): Ledger {
  const ledger = new Ledger(submitted);
  plans.forEach((plan, k) => {
    if (k !== i) ledger.add([...plan.staff, ...plan.training]);
  });
  return ledger;
}

// 割り当て全体の偏り（経験者と研修生の，勤務時間の2乗 ÷ 出した時間の和）を返す．
function totalCost(plans: DayPlan[], submitted: Map<number, number>): number {
  return ledgerExcept(plans, submitted).cost();
}

// 2週間の提出から，人ごとの出した時間（営業時間に重なる部分の合計）を返す．
function submittedMinutes(days: PlanDay[]): Map<number, number> {
  const submitted = new Map<number, number>();
  for (const day of days) {
    const ranges = parseTimeRanges(day.hours);
    if (!ranges) continue;
    for (const [id, available] of day.availability) {
      const minutes = intersect(available, ranges).reduce((sum, r) => sum + r.end - r.start, 0);
      submitted.set(id, (submitted.get(id) ?? 0) + minutes);
    }
  }
  return submitted;
}

// 時間帯 range の中の勤務について，埋まる時間と，細切れOKの人を除いた人数を返す．
function rangeSummary(
  assignments: Assignment[],
  range: TimeRange,
): { covered: number; people: number } {
  const inside = assignments.filter((a) => a.start >= range.start && a.end <= range.end);
  const merged = mergeRanges(inside.map(({ start, end }) => ({ start, end })));
  return {
    covered: merged.reduce((sum, r) => sum + r.end - r.start, 0),
    people: new Set(inside.filter((a) => !a.filler).map((a) => a.memberId)).size,
  };
}

// 1人を外して決め直した日 candidate を採ってよいかを返す．外さずに決め直した日 normal と比べ，
// 営業ごとに経験者・研修生のどちらも，埋まる時間が減らず，人数が上限を超えなければ採ってよい．
function keepsPriorities(day: PlanDay, candidate: DayPlan, normal: DayPlan): boolean {
  const ranges = parseTimeRanges(day.hours) ?? [];
  return ranges.every((range) =>
    (["staff", "training"] as const).every((kind) => {
      const c = rangeSummary(candidate[kind], range);
      const n = rangeSummary(normal[kind], range);
      return c.covered >= n.covered && c.people <= MAX_PEOPLE_PER_RANGE;
    }),
  );
}

// 2ndパス: 日付の順に1日ずつ，ほかの日の勤務時間をもとにその日を割り当て直し，偏りが小さくなれば置き換える．
// 1日も置き換わらなくなるまで繰り返す．置き換えるのは偏りが小さくなるときだけなので，繰り返しは必ず止まる．
function secondPass(
  plans: DayPlan[],
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    days.forEach((day, i) => {
      const replanned = planDay(
        day,
        trainees,
        firstYears,
        ledgerExcept(plans, submitted, i),
        marginMinutes,
      );
      const next = plans.map((plan, k) => (k === i ? replanned : plan));
      if (totalCost(next, submitted) < totalCost(plans, submitted)) {
        plans[i] = replanned;
        changed = true;
      }
    });
  }
}

// 1人を外して決め直す改善を1回試す．日付の順，同じ日の中では id（先に返信した人）の順に，
// その日に入った1人を外してその日を決め直し，続けて2ndパスを回す．偏りが小さくなれば plans を置き換えて
// true を返す．どの外し方でも小さくならなければ plans を変えずに false を返す．
function tryExclusion(
  plans: DayPlan[],
  days: PlanDay[],
  trainees: Set<number>,
  firstYears: Set<number>,
  submitted: Map<number, number>,
  marginMinutes: number,
): boolean {
  const cost = totalCost(plans, submitted);
  for (const [i, day] of days.entries()) {
    const plan = plans[i];
    if (!plan) continue;
    const ids = [...new Set([...plan.staff, ...plan.training].map((a) => a.memberId))].sort(
      (a, b) => a - b,
    );
    for (const id of ids) {
      const ledger = ledgerExcept(plans, submitted, i);
      const normal = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes);
      const candidate = planDay(day, trainees, firstYears, ledger.copy(), marginMinutes, id);
      if (!keepsPriorities(day, candidate, normal)) continue;
      const next = plans.map((p, k) => (k === i ? candidate : p));
      secondPass(next, days, trainees, firstYears, submitted, marginMinutes);
      if (totalCost(next, submitted) < cost) {
        next.forEach((p, k) => {
          plans[k] = p;
        });
        return true;
      }
    }
  }
  return false;
}

// days を割り当て，日ごとにシフトの列へ書く文字列を返す．
// - 1stパス: 日付の順に，それまでの日の勤務時間をもとに1日ずつ割り当てる．
// - 2ndパス: secondPass で1日ずつ決め直す．
// - 2日以上にまたがる改善: tryExclusion で1人を外して決め直す改善を，見つからなくなるまで繰り返す．
//   採るのは偏りが小さくなるときだけなので，繰り返しは必ず止まる．
// - 営業時間が時間の形でない日（休業など）は，営業時間の文字列をそのまま返す．
// - 経験者が1人も入れない日は「なし」を返す．
// marginMinutes は営業時間の余白（分）で，短縮営業の日を見分けるのに使う．
export function planShifts(
  members: Member[],
  days: PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
  const trainees = new Set(members.filter((m) => m.isTrainee).map((m) => m.id));
  const firstYears = new Set(members.filter((m) => m.isFirstYear).map((m) => m.id));

  const submitted = submittedMinutes(days);
  const ledger = new Ledger(submitted);
  const plans = days.map((day) => planDay(day, trainees, firstYears, ledger, marginMinutes));
  secondPass(plans, days, trainees, firstYears, submitted, marginMinutes);
  while (tryExclusion(plans, days, trainees, firstYears, submitted, marginMinutes)) {
    // tryExclusion が plans を置き換える．
  }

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

// 隣り合う時間帯をつなげる．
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
