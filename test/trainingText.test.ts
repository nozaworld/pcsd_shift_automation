import { describe, expect, test } from "vitest";
import { buildHtmlBody } from "../src/lib/mailBody";
import { parseShiftText } from "../src/lib/shiftText";
import { buildShiftRequestMail } from "../src/request/requestMailText";
import { buildConfirmMail, buildShiftScheduleMail } from "../src/schedule/scheduleMailText";
import {
  periodLines,
  periodSection,
  progressBefore,
  startLines,
  startSection,
} from "../src/training/progressText";

const day = (month: number, date: number) => new Date(2027, month - 1, date);
const work = (month: number, date: number, hours: number) => ({
  date: day(month, date),
  minutes: hours * 60,
});
const rule = { goalMinutes: 18 * 60, testMinutes: 2 * 60 };
const person = (name: string, prior: number, days: ReturnType<typeof work>[]) => ({
  name,
  priorMinutes: prior * 60,
  days,
});

describe("研修とテストの判定", () => {
  test("1日で18時間を大きく超えても，超えた分をテストに数えない", () => {
    const record = person("佐藤", 17, [work(2, 1, 3), work(2, 3, 1.5), work(2, 5, 1.5)]);
    expect(progressBefore(record, rule, day(2, 2))).toMatchObject({
      totalMinutes: 20 * 60,
      reached: true,
      testDates: [],
      finishedOn: null,
    });
    expect(progressBefore(record, rule, day(2, 4))).toMatchObject({
      testedMinutes: 90,
      finishedOn: null,
    });
    expect(progressBefore(record, rule, day(2, 6))).toMatchObject({
      testDates: [day(2, 3), day(2, 5)],
      finishedOn: day(2, 5),
    });
  });

  test("同じ日の2回の勤務は，1日にまとめて研修に数える", () => {
    const record = person("佐藤", 16, [work(2, 1, 2), work(2, 1, 2)]);
    expect(progressBefore(record, rule, day(2, 2))).toMatchObject({
      totalMinutes: 20 * 60,
      testedMinutes: 0,
    });
  });

  test("ちょうど18時間で研修が終わり，日の順に並んでいなくても数える", () => {
    const record = person("佐藤", 15, [work(2, 5, 2), work(2, 1, 3)]);
    expect(progressBefore(record, rule, day(2, 6))).toMatchObject({
      testDates: [day(2, 5)],
      finishedOn: day(2, 5),
    });
  });

  test("テストの時間がなければ，研修を終えても経験者にしない", () => {
    const record = person("佐藤", 18, [work(2, 1, 3), work(2, 3, 3)]);
    expect(progressBefore(record, { ...rule, testMinutes: null }, day(2, 6))).toMatchObject({
      reached: true,
      testDates: [],
      finishedOn: null,
    });
  });
});

const records = [
  person("佐藤", 16.5, [work(2, 10, 1.5), work(2, 16, 1.5), work(2, 18, 2)]),
  person("鈴木", 6, [work(2, 17, 4.5)]),
  person("高橋", 18, [work(2, 9, 1.5)]),
];

describe("メールの研修生の欄", () => {
  test("提出依頼には，期間の開始時の状態を箇条書きで載せる", () => {
    const lines = startLines([...records, person("田中", 18, [work(2, 9, 2)])], rule, day(2, 15));
    const { body } = buildShiftRequestMail(
      [{ date: day(2, 15), shiftInfo: "9:45-15:15" }],
      ["2/16(火) 月曜の授業"],
      new Date(2027, 1, 7, 22),
      startSection(lines, day(2, 15)),
    );
    expect(body.slice(body.indexOf("\nなお"))).toMatchInlineSnapshot(`
      "
      なお，以下の日は通常と授業の予定が異なるのでお気をつけください．
      ・2/16(火) 月曜の授業

      研修生の研修時間（2/15の開始時の見込み）
      ・佐藤 18時間，次の勤務が研修終了テスト
      ・鈴木 6時間（残り12時間）
      ・高橋 19.5時間，次の勤務も研修終了テスト（残り0.5時間）
      ・田中 20時間，テスト終了の見込み，今回から経験者

      2/7(日)22:00までにシフトの提出をお願いします．

      よろしくお願いいたします．"
    `);
  });

  test("シフトのメールには，開始時と終了時の時間とテストの日を箇条書きで載せる", () => {
    expect(
      periodSection(periodLines(records, rule, day(2, 15), day(2, 26))),
    ).toMatchInlineSnapshot(`
      "研修生の研修時間（見込み）
      ・佐藤 開始時（2/15）18時間 → 終了時（2/26）21.5時間，テスト 2/16・2/18，次の募集から経験者
      ・鈴木 開始時（2/15）6時間 → 終了時（2/26）10.5時間
      ・高橋 開始時（2/15）19.5時間 → 終了時（2/26）19.5時間，次の勤務も研修終了テスト（残り0.5時間）"
    `);
  });

  test("テストを終える人がいるときだけ，HTMLの本文でその行に色を付ける", () => {
    const days = [{ label: "2/15(月)", hours: "9:45-15:15", shift: "9:45-15:15 A" }];
    const lines = periodLines(records, rule, day(2, 15), day(2, 26));
    const mail = buildShiftScheduleMail(days, lines);
    expect(mail.htmlBody?.match(/<span[^>]*>[^<]*<\/span>/g)).toEqual([
      expect.stringContaining("・佐藤"),
    ]);
    const confirm = buildConfirmMail(days, "https://example.com/a#gid=1", lines);
    expect(confirm.htmlBody).toContain('<a href="https://example.com/a#gid=1">');
    expect(buildShiftScheduleMail(days, lines.slice(1, 2)).htmlBody).toBeUndefined();
  });

  test("研修生がいなければ，本文は変わらない", () => {
    const days = [{ label: "2/15(月)", hours: "9:45-15:15", shift: "9:45-15:15 A" }];
    expect(buildShiftScheduleMail(days, [])).toEqual({
      body: expect.not.stringContaining("研修"),
    });
    expect(startSection([], day(2, 15))).toBe("");
  });

  test("HTMLの本文で記号を置き換える", () => {
    expect(buildHtmlBody("<a> & b\nc", [])).toBe("&lt;a&gt; &amp; b<br>\nc");
  });
});

test("「シフト」の列から研修の時間を読む", () => {
  expect(
    parseShiftText("9:45-15:15", "9:45-15:15 田中（研修：9:45-12:30 佐藤，13:00-15:00 鈴木）"),
  ).toEqual({
    staff: [{ name: "田中", start: 585, end: 915 }],
    training: [
      { name: "佐藤", start: 585, end: 750 },
      { name: "鈴木", start: 780, end: 900 },
    ],
  });
  expect(parseShiftText("休業", "休業")).toEqual({ staff: [], training: [] });
  expect(parseShiftText("9:45-15:15", "未定")).toBeNull();
});
