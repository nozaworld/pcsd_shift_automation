// GAS から呼び出す関数（トリガー・メニュー・エディタからの実行）の入口．
// GAS から呼び出す関数は，このファイルで export する．export しない関数は，
// 使われていなければビルドの出力から除かれ，GAS からは呼び出せない．

export { onOpen, showUsage } from "./menu";
export { collectShiftReplies } from "./shiftReplyCollector";
export { closeShiftRequest } from "./shiftRequestClose";
export { sendShiftRequestEmail } from "./shiftRequestMail";
export { sendShiftScheduleFromMenu } from "./shiftScheduleMail";
