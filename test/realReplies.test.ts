import { describe, expect, test } from "vitest";
import { formatTable, runFixture } from "./fixture";
import { fixtures } from "./fixtureList";
import { findRuleViolations } from "./shiftRules";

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
