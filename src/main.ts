// GAS から呼び出す関数（トリガー・メニュー・エディタからの実行）の入口．
// GAS から呼び出す関数は，このファイルで export する．export しない関数は，
// 使われていなければビルドの出力から除かれ，GAS からは呼び出せない．

export { collectShiftReplies } from "./reply/collector";
export { sendShiftRequestEmail } from "./request/sendRequestMail";
export { closeShiftRequest, remakeShiftPlanFromMenu } from "./schedule/closeRequest";
export { sendShiftScheduleFromMenu } from "./schedule/scheduleMail";
export { createShiftCalendarFromMenu, syncShiftCalendar } from "./schedule/shiftCalendar";
export { installHourlyTrigger, runHourly } from "./trigger/hourly";
export { onOpen, showUsage } from "./ui/menu";
