// 作ったシフトを知らせるメールの本文を組み立てる．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる

// メールに載せる1日分のシフト
export type ScheduleDay = {
  // 日付の表記．例: 「12/7(月)」
  label: string;
  // シフトの列の値．例: 「9:45-13:00 山田，13:00-15:15 田中」「なし」「休業」
  shift: string;
};

// 1週目の何日分のあとに空行を入れるか
const DAYS_IN_FIRST_WEEK = 5;

// シフトを知らせるメールの本文を返す．days は対象の日を日付順に並べたもの
export function buildShiftScheduleMail(days: ScheduleDay[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) {
    throw new Error("メールに載せる日がありません。");
  }
  const header = `PCサポートデスクの皆様\n\nいつもお世話になっております．\n\n${first.label}~${last.label}のシフトをお送りします．\n-----------------\n`;

  let schedule = "";
  days.forEach(({ label, shift }, index) => {
    schedule += `${label} ${shift}\n`;
    if (index === DAYS_IN_FIRST_WEEK - 1 && index !== days.length - 1) {
      schedule += "\n";
    }
  });

  return `${header}${schedule}------------------\n\nよろしくお願いいたします．`;
}
