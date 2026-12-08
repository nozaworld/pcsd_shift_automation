import { planShifts, planShiftsWasm } from "../src/schedule/plan";
import { parseFixture } from "../test/fixture";
import { fixtures } from "../test/fixtureList";
import { syntheticInput } from "./synthetic";

const inputs = [
  ...fixtures.map(({ name, text }) => {
    const { columns, planDays } = parseFixture(text);
    return { name, members: columns.map((c) => c.member), days: planDays };
  }),
  ...[15, 30, 60, 100].map((count) => ({
    name: `人工のデータ（${count}人）`,
    ...syntheticInput(count),
  })),
];

function meanMilliseconds(fn: () => void, runs: number): number {
  fn();
  const start = Date.now();
  for (let i = 0; i < runs; i++) fn();
  return (Date.now() - start) / runs;
}

for (const { name, members, days } of inputs) {
  const same =
    JSON.stringify(planShiftsWasm(members, days)) === JSON.stringify(planShifts(members, days));
  const runs = members.length >= 60 ? 3 : 10;
  const ts = meanMilliseconds(() => planShifts(members, days), runs);
  const wasm = meanMilliseconds(() => planShiftsWasm(members, days), runs);
  console.log(
    `${name}: TypeScript ${ts.toFixed(1)}ms，wasm ${wasm.toFixed(1)}ms，` +
      `${(ts / wasm).toFixed(2)}倍，結果の一致 ${same ? "○" : "×"}`,
  );
}
