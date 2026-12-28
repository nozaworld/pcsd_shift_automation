import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deleteDateSheets } from "../src/sheets/dateSheet";
import {
  carryOverTraining,
  finishTraining,
  trainingPeriodLines,
  updateTrainingMinutes,
} from "../src/training/training";
import { FakeSheet, useFakeSpreadsheet } from "./fakeSpreadsheet";

const HOURS = "9:45-15:15";

function dateSheet(name: string, days: [string, string][]): FakeSheet {
  return new FakeSheet(name, [
    ["日付", "営業時間", "シフト", "佐藤", "鈴木", "佐藤"],
    ["", "", "", "sato@example.com", "suzuki@example.com", "old@example.com"],
    ...days.map(([label, shift]) => [label, HOURS, shift, "x", "x", "x"]),
  ]);
}

let sheets: FakeSheet[];
let setting: FakeSheet;
let members: FakeSheet;

const training = (range: string, name: string) => `9:45-15:15 田中（研修：${range} ${name}）`;
const settingOf = (name: string) => setting.cells.find((row) => row[0] === name)?.[1];
const memberCells = (column: number) => members.cells.slice(1).map((row) => row[column]);
const CHECK = 6;
const PRIOR = 7;
const TOTAL = 8;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 1, 7, 22, 30) });
  setting = new FakeSheet("setting", [
    ["項目", "値"],
    ["研修時間を数え始める日", new Date(2027, 0, 4)],
    ["研修終了テストの時間", 2],
  ]);
  members = new FakeSheet("employeeID", [
    ["", "学年", "", "苗字", "", "アドレス", "研修生", "以前の研修時間", "研修時間"],
    ["", 1, "", "佐藤", "", "sato@example.com", true, 14, ""],
    ["", 1, "", "鈴木", "", "suzuki@example.com", true, "", ""],
    ["", 2, "", "佐藤", "", "old@example.com", false, "", ""],
  ]);
  sheets = [
    setting,
    members,
    dateSheet("2026/12/10", [
      ["12/21(月)", training("9:45-15:15", "佐藤")],
      ["1/1(金)", "手で書いた別の書式"],
    ]),
    dateSheet("2026/12/24", [
      ["1/4(月)", training("9:45-11:45", "佐藤")],
      ["1/5(火)", training("9:45-11:15", "鈴木")],
    ]),
    dateSheet("2027/01/21", [
      ["2/1(月)", training("9:45-12:45", "佐藤")],
      ["2/9(火)", training("9:45-11:45", "佐藤")],
      ["2/10(水)", training("9:45-11:45", "鈴木")],
    ]),
    dateSheet("2027/02/04", [
      ["2/15(月)", ""],
      ["2/26(金)", ""],
    ]),
  ];
  useFakeSpreadsheet(sheets);
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("研修時間の計算", () => {
  test("数え始める日から前日までの時間を，以前の研修時間に加えて書く", () => {
    updateTrainingMinutes();
    expect(memberCells(TOTAL)).toEqual([19, 1.5, ""]);
  });

  test("数え始める日がなければ，何も書かない", () => {
    setting.cells.splice(1, 1);
    expect(updateTrainingMinutes()).toBeNull();
    expect(memberCells(TOTAL)).toEqual(["", "", ""]);
  });

  test("「以前の研修時間」が数字でなければ，メールの欄だけを省く", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    (members.cells[1] ?? [])[PRIOR] = "5時間";
    expect(trainingPeriodLines(new Date(2027, 1, 4), ["2/15(月)", "2/26(金)"])).toEqual([]);
    expect(error).toHaveBeenCalledOnce();
  });

  test("同じシートに同じ苗字の研修生が2人いれば，どちらにも数えない", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    (members.cells[3] ?? [])[CHECK] = true;
    updateTrainingMinutes();
    expect(memberCells(TOTAL)).toEqual([14, 1.5, 0]);
    expect(warn).toHaveBeenCalled();
  });
});

test("次のシフトの前にテストを終える人だけ，チェックを外す", () => {
  finishTraining(new Date(2027, 1, 15));
  expect(memberCells(CHECK)).toEqual([false, true, false]);
});

test("次のシフトの前にテストが終わらなければ，チェックを変えない", () => {
  finishTraining(new Date(2027, 1, 9));
  expect(memberCells(CHECK)).toEqual([true, true, false]);
});

test("古いシートを削除しても，合計が変わらない", () => {
  updateTrainingMinutes();
  const before = memberCells(TOTAL);
  const expired = ["2026/12/10", "2026/12/24"];
  carryOverTraining(expired);
  expect(memberCells(PRIOR)).toEqual([16, 1.5, ""]);
  expect(settingOf("研修時間を数え始める日")).toEqual(new Date(2027, 0, 6));
  updateTrainingMinutes();
  expect(memberCells(TOTAL)).toEqual(before);

  deleteDateSheets(expired);
  expect(sheets.map((s) => s.getName())).not.toContain("2026/12/24");
  updateTrainingMinutes();
  expect(memberCells(TOTAL)).toEqual(before);
});

test("数え始める日の前のシートだけを削除するときは，何も変えない", () => {
  carryOverTraining(["2026/12/10"]);
  expect(memberCells(PRIOR)).toEqual([14, "", ""]);
  expect(settingOf("研修時間を数え始める日")).toEqual(new Date(2027, 0, 4));
});
