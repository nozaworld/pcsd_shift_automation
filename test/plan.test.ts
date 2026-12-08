import { describe, expect, test } from "vitest";
import { syntheticInput } from "../bench/synthetic";
import { planShifts, planShiftsWasm } from "../src/schedule/plan";

describe.each([
  { name: "TypeScript", plan: planShifts },
  { name: "wasm", plan: planShiftsWasm },
])("$name", ({ plan }) => {
  test("人数が多くても，4thパスの後に営業日が「なし」にならない", () => {
    const { members, days } = syntheticInput(100);
    expect(plan(members, days).filter((shift) => shift === "なし")).toEqual([]);
  }, 60000);
});
