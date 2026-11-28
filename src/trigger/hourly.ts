// 毎時の処理：1時間おきのトリガーで動き，setting シートの値から，その時に動かす処理を決める．
// トリガーは「PCSD」メニューの「トリガーを設定する」（installHourlyTrigger）が作る．

import { errorMessage } from "../lib/error";
import { collectShiftReplies } from "../reply/collector";
import { sendReminderMail } from "../request/reminder";
import { sendShiftRequestEmail } from "../request/sendRequestMail";
import { closeShiftRequest } from "../schedule/closeRequest";
import { syncShiftCalendar } from "../schedule/shiftCalendar";
import { readScheduleSettings } from "../sheets/settings";

// 毎時のトリガーが呼ぶ関数の名前．installHourlyTrigger は，この名前でトリガーを作る．
const HOURLY_FUNCTION_NAME = "runHourly";

// 処理を1つ動かし，例外が起きたらログに残して false を返す．
// 1つの処理が失敗しても，ほかの処理を止めないために使う．
function runTask(name: string, task: () => void): boolean {
  try {
    task();
    return true;
  } catch (e) {
    console.error(`${name}に失敗しました: ${errorMessage(e)}`);
    return false;
  }
}

// 1時間おきのトリガーで動かす．
// - 依頼の曜日の「依頼の時」の時台の実行だけが，シフト提出依頼メールを送る．同じ日に送った記録があれば送らない．
// - 催促の曜日の「催促の時」の時台の実行だけが，未提出の人に催促を送る．送った記録は残さない．
// - 「提出期限の時」と「確認依頼の時」の時台の実行で，募集を締める（schedule/closeRequest.ts）．
// - 締めなかった実行では，返信の集計とカレンダーの反映を行う．締めた実行では，返信は締めの中で
//   書いているので，カレンダーの反映を次の実行に回し，GAS の1回の実行時間の上限（6分）に収める．
// どれかの処理が失敗したら，ほかの処理を終えてから例外を投げ，GAS に実行者（トリガーを設定した人）へ知らせさせる．
export function runHourly(): void {
  const now = new Date();
  // 設定値が読めなければ，ここで例外を投げて何もせずに止まる．
  const { request, reminder } = readScheduleSettings();
  const results: boolean[] = [];

  if (now.getDay() === request.weekday && now.getHours() === request.hour) {
    results.push(runTask("シフト提出依頼メールの送信", sendShiftRequestEmail));
  }

  let closed = false;
  results.push(
    runTask("募集の締め", () => {
      closed = closeShiftRequest();
    }),
  );
  if (!closed) {
    results.push(runTask("返信の集計", collectShiftReplies));
    results.push(runTask("カレンダーの反映", syncShiftCalendar));
  }

  // 返信の集計の後に送り，前回の実行の後に提出した人に催促を送らないようにする．
  if (now.getDay() === reminder.weekday && now.getHours() === reminder.hour) {
    results.push(runTask("催促のメールの送信", sendReminderMail));
  }

  const failures = results.filter((ok) => !ok).length;
  if (failures > 0) {
    throw new Error(`毎時の処理のうち ${failures} 件が失敗しました。実行ログを確かめてください。`);
  }
}

// 「PCSD」メニューの「トリガーを設定する」から呼ぶ．押した人がこのスクリプトに持つトリガーを
// すべて消してから，毎時の処理のトリガーを1つ作る．ほかのアカウントのトリガーは消せない．
export function installHourlyTrigger(): void {
  const ui = SpreadsheetApp.getUi();
  try {
    const triggers = ScriptApp.getProjectTriggers();
    for (const trigger of triggers) {
      ScriptApp.deleteTrigger(trigger);
    }
    ScriptApp.newTrigger(HOURLY_FUNCTION_NAME).timeBased().everyHours(1).create();
    ui.alert(
      `トリガーを設定しました（消したトリガー: ${triggers.length} 件）。` +
        "1時間おきに毎時の処理が動きます。",
    );
  } catch (e) {
    ui.alert(`トリガーを設定できませんでした: ${errorMessage(e)}`);
  }
}
