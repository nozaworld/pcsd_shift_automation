// 「シフト」の列の値をカレンダーの予定にする処理と，予定を比べる処理を確かめる．
// カレンダーへの書き込みは GAS の機能を使うので，テストでは動かさない．

import { describe, expect, test } from "vitest";
import { dateOnOrAfter } from "../src/lib/date";
import { sameEvents, shiftEvents } from "../src/schedule/calendarText";

const HOURS = "9:45-15:15";

describe("shiftEvents", () => {
  test("経験者の勤務を1人1件の予定にする", () => {
    expect(shiftEvents(HOURS, "9:45-13:00 山田，13:00-15:15 田中")).toEqual([
      { title: "山田", start: 585, end: 780 },
      { title: "田中", start: 780, end: 915 },
    ]);
  });

  test("研修生の予定の題名に「（研修）」を付ける", () => {
    expect(
      shiftEvents(HOURS, "9:45-15:15 山田（研修：9:45-12:45 佐藤，12:45-15:15 鈴木）"),
    ).toEqual([
      { title: "山田", start: 585, end: 915 },
      { title: "佐藤（研修）", start: 585, end: 765 },
      { title: "鈴木（研修）", start: 765, end: 915 },
    ]);
  });

  test("手で直した全角の数字・コロン・括弧も読む", () => {
    expect(shiftEvents(HOURS, "９:４５-１３：００ 山田(研修:10:00-11:30 佐藤)")).toEqual([
      { title: "山田", start: 585, end: 780 },
      { title: "佐藤（研修）", start: 600, end: 690 },
    ]);
  });

  test("「なし」と営業しない日は予定を作らない", () => {
    expect(shiftEvents(HOURS, "なし")).toEqual([]);
    expect(shiftEvents("休業", "休業")).toEqual([]);
    expect(shiftEvents("休業 (スケジュール情報なし)", "休業 (スケジュール情報なし)")).toEqual([]);
  });

  test("時間として読めない値は null を返す", () => {
    expect(shiftEvents(HOURS, "山田 午前のみ")).toBeNull();
    expect(shiftEvents(HOURS, "")).toBeNull();
    expect(shiftEvents(HOURS, "9:45-13:00 山田，田中")).toBeNull();
    expect(shiftEvents(HOURS, "13:00-9:45 山田")).toBeNull();
    expect(shiftEvents(HOURS, "9:45-13:00 山田（研修：午前 佐藤）")).toBeNull();
  });
});

describe("sameEvents", () => {
  const a = { title: "山田", start: 585, end: 780 };
  const b = { title: "田中", start: 780, end: 915 };

  test("順番が違っても同じ予定なら true", () => {
    expect(sameEvents([a, b], [b, a])).toBe(true);
    expect(sameEvents([], [])).toBe(true);
  });

  test("時間・題名・件数が違えば false", () => {
    expect(sameEvents([a, b], [a, { ...b, end: 900 }])).toBe(false);
    expect(sameEvents([a, b], [a, { ...b, title: "佐藤" }])).toBe(false);
    expect(sameEvents([a, b], [a])).toBe(false);
  });
});

describe("dateOnOrAfter", () => {
  test("送信日と同じ年の日にする", () => {
    expect(dateOnOrAfter(new Date(2026, 10, 19), "12/7(月)")).toEqual(new Date(2026, 11, 7));
  });

  test("送信日より前の月日は翌年の日にする", () => {
    expect(dateOnOrAfter(new Date(2026, 11, 17), "1/4(月)")).toEqual(new Date(2027, 0, 4));
  });

  test("シートが日付として扱った値も読み，日付でない値は null を返す", () => {
    expect(dateOnOrAfter(new Date(2026, 10, 19), new Date(2026, 11, 7, 0, 0))).toEqual(
      new Date(2026, 11, 7),
    );
    expect(dateOnOrAfter(new Date(2026, 10, 19), "日付")).toBeNull();
  });
});
