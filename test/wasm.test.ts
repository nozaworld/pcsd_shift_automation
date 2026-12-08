import { describe, expect, test } from "vitest";
import { syntheticInput } from "../bench/synthetic";
import { planDayPlansTs, planShifts, planShiftsWasm } from "../src/schedule/plan";
import { Utf8Decoder, Utf8Encoder } from "../src/schedule/plan/textCodec";
import type { Assignment, DayPlan } from "../src/schedule/plan/types";
import { decodeBase64, planDayPlans } from "../src/schedule/plan/wasm";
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
});
