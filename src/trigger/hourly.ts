import { errorMessage } from "../lib/error";
import { collectShiftReplies } from "../reply/collector";
import { sendReminderMail } from "../request/reminder";
import { sendShiftRequestEmail } from "../request/sendRequestMail";
import { closeShiftRequest } from "../schedule/closeRequest";
import { syncShiftCalendar } from "../schedule/shiftCalendar";
import { readScheduleSettings } from "../sheets/settings";
import { updateTrainingMinutes } from "../training/training";

const HOURLY_FUNCTION_NAME = "runHourly";
const TRAINING_UPDATE_HOUR = 0;

function runTask(name: string, task: () => void): boolean {
  try {
    task();
    return true;
  } catch (e) {
    console.error(`${name}に失敗しました: ${errorMessage(e)}`);
    return false;
  }
}

export function runHourly(): void {
  const now = new Date();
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

  if (now.getDay() === reminder.weekday && now.getHours() === reminder.hour) {
    results.push(runTask("催促のメールの送信", sendReminderMail));
  }

  if (now.getHours() === TRAINING_UPDATE_HOUR) {
    results.push(runTask("研修時間の計算", updateTrainingMinutes));
  }

  const failures = results.filter((ok) => !ok).length;
  if (failures > 0) {
    throw new Error(`毎時の処理のうち ${failures} 件が失敗しました。実行ログを確かめてください。`);
  }
}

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
