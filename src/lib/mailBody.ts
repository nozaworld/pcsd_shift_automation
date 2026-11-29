// PCSD に送るメールの本文の共通の形．
// GAS の機能を使わないので，手元の Node.js でも動作を確かめられる．

import { ORGANIZATION_NAME } from "./organization";
import { WEEKDAYS_PER_WEEK } from "./period";

// 書き出し・破線で囲んだ日ごとの行・結びの文からなる本文を返す．
// lead は破線の前の1文，lines は日ごとの行，notes は閉じの破線と結びの文の間に入れる文．
export function buildMailBody(lead: string, lines: readonly string[], notes = ""): string {
  let schedule = "";
  lines.forEach((line, index) => {
    schedule += `${line}\n`;
    // 1週目の平日の行の後に空行を入れる．
    if (index === WEEKDAYS_PER_WEEK - 1 && index !== lines.length - 1) {
      schedule += "\n";
    }
  });
  return (
    `${ORGANIZATION_NAME}の皆様\n\nいつもお世話になっております．\n\n${lead}\n-----------------\n` +
    `${schedule}------------------${notes}\n\nよろしくお願いいたします．`
  );
}
