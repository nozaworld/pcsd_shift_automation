import { describe, expect, test } from "vitest";
import { planShifts } from "../src/schedule/plan";
import { decodeBase64, decodeOutput, encodeInput } from "../src/schedule/plan/wasm";
import { parseFixture, runFixture } from "./fixture";
import { fixtures } from "./fixtureList";
import { findRuleViolations } from "./shiftRules";
import { syntheticInput } from "./synthetic";

describe.each(fixtures)("$name", ({ text }) => {
  test("wasmのシフトが固定した結果と一致する", () => {
    const { columns, planDays } = parseFixture(text);
    expect(
      planShifts(
        columns.map((c) => c.member),
        planDays,
      ),
    ).toMatchSnapshot();
  });

  test("wasmのシフトが割り当ての規則を守っている", () => {
    expect(findRuleViolations(runFixture(text))).toEqual([]);
  });
});

describe("base64の復号", () => {
  test.each([
    ["", ""],
    ["Zg==", "f"],
    ["Zm8=", "fo"],
    ["Zm9v", "foo"],
    ["Zm9vYg==", "foob"],
    ["Zm9vYmE=", "fooba"],
    ["Zm9vYmFy", "foobar"],
  ])("base64の %s を復号する", (base64, text) => {
    expect([...decodeBase64(base64)]).toEqual([...text].map((c) => c.charCodeAt(0)));
  });
});

describe.each([15, 30, 60])("人工のデータ（%i人）", (count) => {
  test("wasmのシフトが固定した結果と一致する", () => {
    const { members, days } = syntheticInput(count);
    expect(planShifts(members, days)).toMatchSnapshot();
  }, 60000);
});

describe("wasmとの受け渡しの並び", () => {
  test("入力を表の順に詰める", () => {
    const members = [
      { id: 2, name: "a", isTrainee: true, isFirstYear: false },
      { id: 3, name: "b", isTrainee: false, isFirstYear: true },
    ];
    const days = [
      { hours: "10:00-12:00", availability: new Map([[2, [{ start: 600, end: 660 }]]]) },
      { hours: "", availability: new Map() },
    ];
    expect([...encodeInput(members, days, 30)]).toEqual([
      30, 1, 2, 1, 3, 2, 1, 1, 600, 720, 1, 2, 1, 600, 660, 0, 0,
    ]);
  });

  test("出力を日ごとの担当と研修に読む", () => {
    expect(decodeOutput(Int32Array.from([1, 3, 600, 900, 1, 0, 0, 0]), 2)).toEqual([
      { staff: [{ memberId: 3, start: 600, end: 900, filler: true }], training: [] },
      { staff: [], training: [] },
    ]);
  });

  test.each([
    ["途中で切れた出力", [1, 3, 600]],
    ["余りのある出力", [0, 0, 7]],
  ])("%sはエラーにする", (_, data) => {
    expect(() => decodeOutput(Int32Array.from(data), 1)).toThrow();
  });
});
