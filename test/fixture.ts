// test/fixtures/ の返信のデータを読み，GAS と同じ関数で日付名のシートの値とシフトを作る．
// データの書き方は test/README.md に書いてある．

import { monthDayKeyOf } from "../src/lib/date";
import { parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import { parseShiftReply } from "../src/reply/replyText";
import { type Member, type PlanDay, planShifts } from "../src/schedule/plan";
import { parseShiftCell } from "./shiftRules";

// 日付名のシートの1人分の列．
export type Column = {
  member: Member;
  grade: string;
  // 日付のキー（例: 「12/7」）から，シートに書かれる提出の値への対応．
  values: Map<string, string>;
};

// 日付名のシートの1日分の行とシフト．
export type Row = {
  label: string;
  key: string;
  hours: string;
  shift: string;
};

export type Result = { columns: Column[]; rows: Row[] };

// 「[返信 A 3年 経験者]」の形の見出し．
const REPLY_HEADING_REGEX = /^\[返信 (\S+) (\S+) (経験者|研修生)\]$/;

// データの本文を，見出しの行（「[」で始まる行）ごとの節に分ける．「#」で始まる行は説明なので除く．
function sections(text: string): { heading: string; body: string }[] {
  const result: { heading: string; body: string[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      result.push({ heading: line.trim(), body: [] });
    } else {
      result[result.length - 1]?.body.push(line);
    }
  }
  return result.map(({ heading, body }) => ({ heading, body: body.join("\n") }));
}

// データを読み，返信の集計とシフトの作成と同じ手順で，日付名のシートの値とシフトを作る．
// - 返信は書かれた順に届いたものとし，同じ人の後の返信は，その人の列を全部書き直す（writeMemberShifts と同じ）．
// - 提出は，シートの値を parseTimeRanges で読み，読めない値の日は出勤できない日とする（closeShiftRequest と同じ）．
export function runFixture(text: string): Result {
  const parts = sections(text);
  const hoursPart = parts.find((p) => p.heading === "[営業時間]");
  if (!hoursPart) throw new Error("[営業時間] の節がありません。");
  const days = hoursPart.body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const [label = "", hours = ""] = line.split(/\s+/);
      const key = monthDayKeyOf(label);
      if (key === null) throw new Error(`営業時間の行の日付を読めません: ${line}`);
      return { label, key, hours };
    });

  // 返信の集計と同じく，「午前」などの書き方はその日の営業時間を使って時間にする．
  const hoursByKey = new Map(days.map(({ key, hours }) => [key, hours]));
  const columns = new Map<string, Column>();
  for (const part of parts) {
    const match = part.heading.match(REPLY_HEADING_REGEX);
    if (!match) continue;
    const [, name = "", grade = "", kind = ""] = match;
    const values = parseShiftReply(part.body, hoursByKey);
    if (!values) throw new Error(`${name} の返信に破線で囲まれた部分がありません。`);
    const previous = columns.get(name);
    columns.set(name, {
      member: {
        // 日付名のシートでは，メンバーの列は C 列（3列目）から返信が届いた順に並ぶ．
        id: previous?.member.id ?? columns.size + 3,
        name,
        isTrainee: kind === "研修生",
        isFirstYear: grade === "1年",
      },
      grade,
      values,
    });
  }

  const columnList = [...columns.values()];
  const planDays: PlanDay[] = days.map(({ key, hours }) => {
    const availability = new Map<number, TimeRange[]>();
    for (const { member, values } of columnList) {
      const ranges = parseTimeRanges(values.get(key) ?? "");
      if (ranges) availability.set(member.id, ranges);
    }
    return { hours, availability };
  });
  const shifts = planShifts(
    columnList.map((c) => c.member),
    planDays,
  );
  return {
    columns: columnList,
    rows: days.map((day, i) => ({ ...day, shift: shifts[i] ?? "" })),
  };
}

// 全角の文字を2文字分の幅として，文字列の表示の幅を返す．
function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ -~]/.test(char) ? 1 : 2;
  return width;
}

// a と b の重なる部分の長さ（分）を返す．
function overlapMinutes(a: TimeRange[], b: TimeRange[]): number {
  let minutes = 0;
  for (const x of a) {
    for (const y of b) minutes += Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start));
  }
  return minutes;
}

// メンバーごとの2週間の出した時間（提出のうち営業時間に重なる部分の合計）と勤務時間（分）を返す．
// 出した時間は，割り当てが偏りを測るときの値と同じ求め方にする．勤務時間は，シフトの列の値から数える．
function memberMinutes(result: Result): Map<string, { submitted: number; worked: number }> {
  const minutes = new Map(result.columns.map((c) => [c.member.name, { submitted: 0, worked: 0 }]));
  for (const row of result.rows) {
    const hours = parseTimeRanges(row.hours);
    if (!hours) continue;
    for (const c of result.columns) {
      const ranges = parseTimeRanges(c.values.get(row.key) ?? "");
      const entry = minutes.get(c.member.name);
      if (ranges && entry) entry.submitted += overlapMinutes(ranges, hours);
    }
    const cell = parseShiftCell(row.shift);
    for (const s of [...(cell?.staff ?? []), ...(cell?.training ?? [])]) {
      const entry = minutes.get(s.name);
      if (entry) entry.worked += s.end - s.start;
    }
  }
  return minutes;
}

// 見出しの行と，区切り線で分けた行のまとまりを，列の幅を揃えた表の文字列にする．
// 右端の列は幅を揃えず，値の後ろに空白を足さない．
export function renderTable(header: string[], groups: string[][][]): string {
  const rows = [header, ...groups.flat()];
  const widths = header.map((_, i) => Math.max(...rows.map((r) => displayWidth(r[i] ?? ""))));
  const line = (cells: string[]): string =>
    cells
      .map((cell, i) =>
        i === cells.length - 1 ? cell : cell + " ".repeat((widths[i] ?? 0) - displayWidth(cell)),
      )
      .join(" | ");
  const separator = widths.map((w) => "-".repeat(w)).join("-+-");
  return [line(header), ...groups.flatMap((group) => [separator, ...group.map(line)])].join("\n");
}

// 結果を，ターミナル向けの2つの表の文字列にする．
// - 提出の表: 日付名のシートと同じ並び（日付・営業時間・メンバーごとの提出）で，1行目はメンバーの名前と
//   学年・研修生かどうかを書く見出しである．表の下には，メンバーごとの出した時間・勤務時間・
//   採用率（勤務時間 ÷ 出した時間）の3行を足す．
// - シフトの表: 日付とシフトの列だけを並べる．メンバーが多いと提出の表の幅がターミナルの幅を超え，
//   シフトを提出の表の右端に置くと折り返されて読みにくいので，シフトは別の表にする．
export function formatTable(result: Result): string {
  const header = [
    "日付",
    "営業時間",
    ...result.columns.map(
      (c) => `${c.member.name}(${c.grade}${c.member.isTrainee ? "・研修生" : ""})`,
    ),
  ];
  const body = result.rows.map((row) => [
    row.label,
    row.hours,
    ...result.columns.map((c) => c.values.get(row.key) ?? ""),
  ]);
  const minutes = memberMinutes(result);
  const totals = result.columns.map(
    (c) => minutes.get(c.member.name) ?? { submitted: 0, worked: 0 },
  );
  const footer = [
    ["出した時間", "", ...totals.map((t) => `${t.submitted}分`)],
    ["勤務時間", "", ...totals.map((t) => `${t.worked}分`)],
    [
      "採用率",
      "",
      ...totals.map((t) =>
        t.submitted === 0 ? "-" : `${Math.round((t.worked / t.submitted) * 100)}%`,
      ),
    ],
  ];
  const submissions = renderTable(header, [body, footer]);
  const shifts = renderTable(
    ["日付", "シフト"],
    [result.rows.map((row) => [row.label, row.shift])],
  );
  return `${submissions}\n\n${shifts}`;
}
