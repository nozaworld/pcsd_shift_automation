import { describe, expect, test } from "vitest";
import { parseTimeRanges } from "../src/lib/timeRange";
import { type Member, type PlanDay, planShifts } from "../src/schedule/plan";
import type { Column, Result } from "./fixture";
import { findRuleViolations } from "./shiftRules";
import { syntheticInput } from "./synthetic";

type Person = { name: string; ranges: string; kind?: "1年生" | "研修生" };

function planOneDay(hours: string, people: readonly Person[], busy: readonly string[] = []) {
  const members: Member[] = people.map(({ name, kind }, i) => ({
    id: i + 3,
    name,
    isTrainee: kind === "研修生",
    isFirstYear: kind !== undefined,
  }));
  const availability = new Map(
    people.map(({ ranges }, i) => [i + 3, parseTimeRanges(ranges) ?? []] as const),
  );
  const busyDays: PlanDay[] = busy.map((name) => ({
    hours: "9:45-15:15",
    availability: new Map([
      [people.findIndex((p) => p.name === name) + 3, [{ start: 585, end: 915 }]],
    ]),
  }));
  return planShifts(members, [...busyDays, { hours, availability }]).at(-1);
}

describe("2人で交代する日の交代の時刻", () => {
  test("9:45-12:00を出した人の勤務を縮めず，12:00に交代する", () => {
    const people = [
      { name: "A", ranges: "9:45-12:00" },
      { name: "B", ranges: "12:00-15:15" },
      { name: "C", ranges: "11:15-15:15" },
    ];
    expect(planOneDay("9:45-15:15", people, ["A", "B"])).toBe("9:45-12:00 A，12:00-15:15 C");
  });

  test("昼に交代できない2人は，昼に最も近い時刻に交代する", () => {
    const people = [
      { name: "A", ranges: "9:45-11:30" },
      { name: "B", ranges: "11:00-15:15" },
    ];
    expect(planOneDay("9:45-15:15", people, ["A"])).toBe("9:45-11:30 A，11:30-15:15 B");
  });

  test("細切れOKの人は，出したとおりの時間で入る", () => {
    const people = [
      { name: "A", ranges: "9:45-11:00" },
      { name: "B", ranges: "10:00-15:15" },
    ];
    expect(planOneDay("9:45-15:15", people)).toBe("9:45-11:00 A，11:00-15:15 B");
  });

  test("研修できる時間が短くなる日は，昼に交代しない", () => {
    const people: Person[] = [
      { name: "A", ranges: "11:00-15:15", kind: "1年生" },
      { name: "B", ranges: "9:45-14:00" },
      { name: "C", ranges: "9:45-14:00", kind: "研修生" },
    ];
    expect(planOneDay("9:45-15:15", people)).toBe(
      "9:45-13:45 B，13:45-15:15 A（研修：9:45-13:45 C）",
    );
  });
});

function resultOf(members: readonly Member[], days: readonly PlanDay[]): Result {
  const shifts = planShifts([...members], [...days]);
  const time = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const columns: Column[] = members.map((member) => ({
    member,
    grade: "",
    values: new Map(
      days.map((day, i) => [
        String(i),
        (day.availability.get(member.id) ?? [])
          .map((r) => `${time(r.start)}-${time(r.end)}`)
          .join("/"),
      ]),
    ),
  }));
  const rows = days.map((day, i) => ({
    label: `${i + 1}日目`,
    key: String(i),
    hours: day.hours,
    shift: shifts[i] ?? "",
  }));
  return { columns, rows };
}

test.each([4, 6, 8, 10, 15])(
  "人工のデータ（%i人）の交代が昼に最も近い",
  (count) => {
    const violations = Array.from({ length: 40 }, (_, seed) => {
      const { members, days } = syntheticInput(count, seed + 1);
      return findRuleViolations(resultOf(members, days))
        .filter((text) => text.includes("交代の時刻"))
        .map((text) => `seed ${seed + 1} ${text}`);
    }).flat();
    expect(violations).toEqual([]);
  },
  60000,
);

test("検査は，昼へ移せる交代を違反として見つける", () => {
  const values = (ranges: string) => new Map([["0", ranges]]);
  const member = { isTrainee: false, isFirstYear: false };
  const columns = [
    { member: { ...member, id: 3, name: "A" }, grade: "", values: values("9:45-12:00") },
    { member: { ...member, id: 4, name: "B" }, grade: "", values: values("9:45-15:15") },
  ];
  const violations = (shift: string) =>
    findRuleViolations({
      columns,
      rows: [{ label: "1日目", key: "0", hours: "9:45-15:15", shift }],
    });
  expect(violations("9:45-11:15 A，11:15-15:15 B")).toHaveLength(1);
  expect(violations("9:45-12:00 A，12:00-15:15 B")).toEqual([]);
});
