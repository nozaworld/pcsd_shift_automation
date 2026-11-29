// 募集の期間の規則．期間がいつ始まり，何日分で，どの週に依頼を送るかを決める．
// 期間を変えるときは，このファイルの定数を変える．あわせて，募集の期間が前後の募集と重ならないかと，
// シフトの割り当て（schedule/plan.ts）がその期間で動くかを確かめる．

import { addDays, isWeekend, mondayOnOrAfter } from "./date";

// 期間の始まりを決める基準日を，依頼を送る日の何日後にするか．期間は基準日以降で最初の月曜日に始まる．
const BASE_DATE_OFFSET_DAYS = 7;

// 募集の期間に入れる平日の数．
const PERIOD_WEEKDAY_COUNT = 10;

// 1週間の平日の数．期間には isWeekend が false を返す月曜日から金曜日だけを入れる．
// メール本文で，1週目の行の後に空行を入れる位置にも使う．
export const WEEKDAYS_PER_WEEK = 5;

// mondayOnOrAfter が日付を最大で何日後にずらすか（火曜日から次の月曜日までの6日）．
const MAX_DAYS_TO_MONDAY = 6;

// 月曜日に始まる期間の，最初の日から最後の日までの日数．平日10日なら，2週目の金曜日までの11日．
const PERIOD_SPAN_DAYS =
  Math.floor((PERIOD_WEEKDAY_COUNT - 1) / WEEKDAYS_PER_WEEK) * 7 +
  ((PERIOD_WEEKDAY_COUNT - 1) % WEEKDAYS_PER_WEEK);

// 期間の最後の日が，依頼を送った日の何日後になりうるかの最大値（今の値では24日）．
// 依頼を送る曜日は setting シートで変えられるので，月曜日までの日数は最大の6日で数える．
export const MAX_DAYS_FROM_SEND_TO_PERIOD_END =
  BASE_DATE_OFFSET_DAYS + MAX_DAYS_TO_MONDAY + PERIOD_SPAN_DAYS;

// 2週間に1回の募集の周期の起点（月曜日）．募集の期間が，この日から数えて偶数週目の月曜日に
// 始まるときだけ，シフト提出依頼メールを送る．2025/7/24（木）に送った募集の期間がこの日に始まる．
const SEND_CYCLE_ORIGIN = new Date(2025, 7, 4);

// sentAt に依頼を送る募集の，期間が始まる月曜日を返す．
export function periodStartFor(sentAt: Date): Date {
  return mondayOnOrAfter(addDays(sentAt, BASE_DATE_OFFSET_DAYS));
}

// periodStart から土日を飛ばして，期間の平日を並べる．
export function periodDates(periodStart: Date): Date[] {
  const dates: Date[] = [];
  let current = new Date(periodStart);
  while (dates.length < PERIOD_WEEKDAY_COUNT) {
    if (!isWeekend(current)) {
      dates.push(current);
    }
    current = addDays(current, 1);
  }
  return dates;
}

// 募集の期間が始まる月曜日 periodStart が，周期の起点から数えて偶数週目にあたるかを返す．
// シフト提出依頼メールは2週間に1回送るため，偶数週目に始まる期間の募集だけを送る．
// 期間の始まりで判定するので，送る曜日を変えても，送る週と募集の期間は変わらない．
export function isSendWeek(periodStart: Date): boolean {
  const day = new Date(periodStart.getFullYear(), periodStart.getMonth(), periodStart.getDate());
  // 0:00どうしの差なので，夏時間のない時間帯では1日の倍数になる．
  const diffDays = Math.round(
    (day.getTime() - SEND_CYCLE_ORIGIN.getTime()) / (1000 * 60 * 60 * 24),
  );
  const passedWeeks = Math.floor(diffDays / 7);
  const result = passedWeeks % 2 === 0;

  console.log(
    `期間の始まり: ${day.toLocaleDateString()}，経過日数: ${diffDays}日，経過週数: ${passedWeeks}週`,
  );
  console.log(`送信する週か（偶数週か）: ${result}`);

  return result;
}
