// test/fixtures/ の返信のデータを読み，GAS と同じ関数で日付名のシートの値とシフトを作る．
// データの書き方は test/README.md に書いてある．

import { monthDayKeyOf } from "../src/lib/date";
import { parseTimeRanges, type TimeRange } from "../src/lib/timeRange";
import { parseShiftReply } from "../src/reply/replyText";
import { type Member, type PlanDay, planShifts } from "../src/schedule/plan";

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

  const columns = new Map<string, Column>();
  for (const part of parts) {
    const match = part.heading.match(REPLY_HEADING_REGEX);
    if (!match) continue;
    const [, name = "", grade = "", kind = ""] = match;
    const values = parseShiftReply(part.body);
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

// 日付名のシートと同じ並び（日付・営業時間・メンバーごとの提出・シフト）の表を，ターミナル向けの文字列にする．
// 1行目はメンバーの名前と学年・研修生かどうかを書く見出しである．
export function formatTable(result: Result): string {
  const header = [
    "日付",
    "営業時間",
    ...result.columns.map(
      (c) => `${c.member.name}(${c.grade}${c.member.isTrainee ? "・研修生" : ""})`,
    ),
    "シフト",
  ];
  const body = result.rows.map((row) => [
    row.label,
    row.hours,
    ...result.columns.map((c) => c.values.get(row.key) ?? ""),
    row.shift,
  ]);
  const table = [header, ...body];
  const widths = header.map((_, i) => Math.max(...table.map((r) => displayWidth(r[i] ?? ""))));
  const line = (cells: string[]): string =>
    cells
      .map((cell, i) =>
        i === cells.length - 1 ? cell : cell + " ".repeat((widths[i] ?? 0) - displayWidth(cell)),
      )
      .join(" | ");
  const separator = widths.map((w) => "-".repeat(w)).join("-+-");
  return [line(header), separator, ...body.map(line)].join("\n");
}
