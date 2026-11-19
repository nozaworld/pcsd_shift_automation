// シフト提出依頼メールの件名と本文を組み立てる．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる

import { formatMonthDayWithWeekday } from "./date";

// メールに載せる1日分の営業予定
export type ShiftDay = {
  date: Date;
  // シフトの時間．例: 「9:45-15:15」「休業」
  shiftInfo: string;
};

// 営業予定の凡例で休業を表す文字列
const CLOSED = "休業";

// shiftDays に出勤日が1日でもあれば true を返す．
// すべての日が「休業」のときだけ false を返す．営業予定を取得できなかった日（情報なし）や
// 「エラー」の日は，出勤日の可能性があるので出勤日として扱う
export function hasWorkDay(shiftDays: ShiftDay[]): boolean {
  return shiftDays.some(({ shiftInfo }) => shiftInfo !== CLOSED);
}

// 1週目の何日分のあとに空行を入れるか
const DAYS_IN_FIRST_WEEK = 5;

// シフト提出依頼メールの件名と本文を返す．
// shiftDays は対象の平日を日付順に並べたもの，irregularDays はイレギュラー日の説明，deadline は提出期限の日
export function buildShiftRequestMail(
  shiftDays: ShiftDay[],
  irregularDays: string[],
  deadline: Date,
): { subject: string; body: string } {
  const first = shiftDays[0];
  const last = shiftDays[shiftDays.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const period = `${formatMonthDayWithWeekday(first.date)}~${formatMonthDayWithWeekday(last.date)}`;

  const header = `PCサポートデスクの皆様\n\nいつもお世話になっております．\n\n${period}の営業時間をお送りします．\n-----------------\n`;

  let schedule = "";
  shiftDays.forEach(({ date, shiftInfo }, index) => {
    schedule += `${formatMonthDayWithWeekday(date)} ${shiftInfo}\n`;
    if (index === DAYS_IN_FIRST_WEEK - 1) {
      schedule += "\n";
    }
  });

  // フッターには，曜日と開講授業が一致しない日の注記と，シフトの提出期限を載せる
  let footer = "------------------";
  if (irregularDays.length > 0) {
    footer += "\nなお，以下の日は通常と授業の予定が異なるのでお気をつけください．\n";
    for (const day of irregularDays) {
      footer += `・${day}\n`;
    }
  }
  footer += `\n${formatMonthDayWithWeekday(deadline)}10:00までにシフトの提出をお願いします．`;
  footer += "\n\nよろしくお願いいたします．";

  return {
    subject: `【PCサポートデスク】${period}の予定について`,
    body: header + schedule + footer,
  };
}
