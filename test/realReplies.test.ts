// 実際の返信（名字を置き換えたもの）からシフトを作り，日付名のシートと同じ形の表をターミナルに表示して，
// 割り当ての規則を守っているかを確かめる．

import { describe, expect, test } from "vitest";
import { formatTable, runFixture } from "./fixture";
import january2024 from "./fixtures/2024-01.txt?raw";
import july2025 from "./fixtures/2025-07.txt?raw";
import november2026 from "./fixtures/2026-11.txt?raw";
import december2026 from "./fixtures/2026-12.txt?raw";
import madeDecember2026 from "./fixtures/made-2026-12.txt?raw";
import { findRuleViolations } from "./shiftRules";

const fixtures = [
  { name: "2025年7月（短縮営業の日と出し直しの返信）", text: july2025 },
  { name: "2026年11月（研修生・1年生の経験者・休業の日・出し直しの返信）", text: november2026 },
  { name: "2026年12月（研修生3人・細切れOKの人）", text: december2026 },
  { name: "2024年1月（「~」「×」「x」の書き方の混在）", text: january2024 },
  { name: "作った例（15人・2週目が短縮営業・細切れOKの人）", text: madeDecember2026 },
];

describe.each(fixtures)("$name", ({ name, text }) => {
  const result = runFixture(text);

  test("日付名のシートと同じ形の表を表示する", () => {
    console.log(`\n${name}\n${formatTable(result)}\n`);
    expect(result.rows).toHaveLength(10);
  });

  test("シフトが割り当ての規則を守っている", () => {
    expect(findRuleViolations(result)).toEqual([]);
  });
});
