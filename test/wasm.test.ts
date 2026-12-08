import { describe, expect, test } from "vitest";
import { syntheticInput } from "../bench/synthetic";
import { planDayPlansTs, planShifts, planShiftsWasm } from "../src/schedule/plan";
import { Utf8Decoder, Utf8Encoder } from "../src/schedule/plan/textCodec";
import type { Assignment, DayPlan } from "../src/schedule/plan/types";
import { decodeBase64, decodeOutput, encodeInput, planDayPlans } from "../src/schedule/plan/wasm";
import { parseFixture, runFixture } from "./fixture";
import { fixtures } from "./fixtureList";
import { findRuleViolations } from "./shiftRules";

function normalize(plans: readonly DayPlan[]): DayPlan[] {
  const strip = (a: Assignment): Assignment => ({
    memberId: a.memberId,
    start: a.start,
    end: a.end,
    filler: a.filler === true,
  });
  return plans.map((p) => ({ staff: p.staff.map(strip), training: p.training.map(strip) }));
}

describe.each(fixtures)("$name", ({ text }) => {
  test("wasmの割り当てがTypeScriptの割り当てと一致する", () => {
    const { columns, planDays } = parseFixture(text);
    const members = columns.map((c) => c.member);
    expect(normalize(planDayPlans(members, planDays))).toEqual(
      normalize(planDayPlansTs(members, planDays)),
    );
    expect(planShiftsWasm(members, planDays)).toEqual(planShifts(members, planDays));
  });

  test("wasmのシフトが固定した結果と一致する", () => {
    const { columns, planDays } = parseFixture(text);
    expect(
      planShiftsWasm(
        columns.map((c) => c.member),
        planDays,
      ),
    ).toMatchSnapshot();
  });

  test("wasmのシフトが割り当ての規則を守っている", () => {
    expect(findRuleViolations(runFixture(text, planShiftsWasm))).toEqual([]);
  });
});

describe("GASで使うポリフィル", () => {
  const samples = ["", "abc", "9:45-15:15", "研修：山田", "🍙とé", "x".repeat(10000)];

  const utf8Of = (text: string): number[] =>
    [...encodeURIComponent(text).matchAll(/%([0-9A-F]{2})|./g)].map((m) =>
      m[1] !== undefined ? Number.parseInt(m[1], 16) : m[0].charCodeAt(0),
    );

  test.each(samples)("UTF-8の符号化と復号が正しい: %#", (sample) => {
    const encoded = new Utf8Encoder().encode(sample);
    expect([...encoded]).toEqual(utf8Of(sample));
    expect(new Utf8Decoder().decode(encoded)).toBe(sample);
    expect(new Utf8Encoder().encodeInto(sample, new Uint8Array(encoded.length))).toEqual({
      read: sample.length,
      written: encoded.length,
    });
  });

  test.each([
    ["", ""],
    ["Zg==", "f"],
    ["Zm8=", "fo"],
    ["Zm9v", "foo"],
    ["Zm9vYg==", "foob"],
    ["Zm9vYmE=", "fooba"],
    ["Zm9vYmFy", "foobar"],
  ])("base64の %s を復号する", (base64, text) => {
    expect([...decodeBase64(base64)]).toEqual(utf8Of(text));
  });
});

describe.each([15, 30, 60])("人工のデータ（%i人）", (count) => {
  test("wasmのシフトがTypeScriptのシフトと一致する", () => {
    const { members, days } = syntheticInput(count);
    expect(planShiftsWasm(members, days)).toEqual(planShifts(members, days));
  }, 60000);

  test("wasmのシフトが固定した結果と一致する", () => {
    const { members, days } = syntheticInput(count);
    expect(planShiftsWasm(members, days)).toMatchSnapshot();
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
