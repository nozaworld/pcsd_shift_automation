// 作ったシフトを知らせるメールの本文を組み立てる．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { buildMailBody } from "../lib/mailBody";

// メールに載せる1日分のシフト．
export type ScheduleDay = {
  // 日付の表記．例: 「12/7(月)」．
  label: string;
  // シフトの列の値．例: 「9:45-13:00 山田，13:00-15:15 田中」「なし」「休業」．
  shift: string;
};

// シフトを知らせるメールの本文を返す．days は対象の日を日付順に並べたもの．
export function buildShiftScheduleMail(days: ScheduleDay[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  return buildMailBody(
    `${first.label}~${last.label}のシフトをお送りします．`,
    days.map(({ label, shift }) => `${label} ${shift}`),
  );
}
