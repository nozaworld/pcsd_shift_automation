// 日付の計算

// date から offset 日ずらした日付を新しく作って返す（date は変更しない）
export function offsetDate(date: Date, offset: number): Date {
  const newDate = new Date(date);
  newDate.setDate(newDate.getDate() + offset);
  return newDate;
}

// inputDate が，基準日（2025/7/31）から数えて偶数週目にあたるかを返す．
// シフト提出依頼メールは2週間に1回送るため，偶数週目だけ送信する
export function isPassedTwoWeekCycle(inputDate: Date): boolean {
  const baseDate = new Date(Date.UTC(2025, 6, 31, 0, 0, 0));
  const diffTime = inputDate.getTime() - baseDate.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const passedWeeks = Math.floor(diffDays / 7);
  const result = passedWeeks % 2 === 0;

  console.log(`今日: ${inputDate.toLocaleDateString()} (ローカルタイム)`);
  console.log(`経過日数: ${diffDays}日、経過週数: ${passedWeeks}週`);
  console.log(`メール送信可否 (偶数週判定): ${result}`);

  return result;
}
