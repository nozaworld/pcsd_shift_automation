import { expect, test } from "vitest";
import { planShifts } from "../src/schedule/plan";
import { syntheticInput } from "./synthetic";

test("人数が多くても，4thパスの後に営業日が「なし」にならない", () => {
  const { members, days } = syntheticInput(100);
  expect(planShifts(members, days).filter((shift) => shift === "なし")).toEqual([]);
}, 60000);
