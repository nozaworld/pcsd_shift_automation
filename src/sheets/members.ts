// employeeID シート（メンバーの名簿）の読み込み．
// D 列が苗字，F 列がメールアドレスで，1行目は見出しとする．
// 1行目の見出しが「研修生」の列があれば，その列が TRUE の人を研修生とする．

import { getSheet } from "./sheet";

const MEMBER_SHEET_NAME = "employeeID";
const NAME_COLUMN = 4;
const ADDRESS_COLUMN = 6;
const TRAINEE_HEADER = "研修生";

export type MemberInfo = { name: string; isTrainee: boolean };

// 小文字にしたメールアドレスから，苗字と研修生かどうかへの対応を返す．
// warnWithoutTraineeColumn が true なら，「研修生」の列がないときにログへ警告を出す．
// 苗字だけを使う返信の集計は毎時動くので，警告を出さない．
export function readMembers({ warnWithoutTraineeColumn = false } = {}): Map<string, MemberInfo> {
  const [header = [], ...rows] = getSheet(MEMBER_SHEET_NAME).getDataRange().getValues();
  const traineeIndex = header.findIndex((cell) => String(cell).trim() === TRAINEE_HEADER);
  if (traineeIndex === -1 && warnWithoutTraineeColumn) {
    console.warn(
      `${MEMBER_SHEET_NAME} シートに「${TRAINEE_HEADER}」の列がないので，全員を経験者とします。`,
    );
  }

  const members = new Map<string, MemberInfo>();
  for (const row of rows) {
    const address = String(row[ADDRESS_COLUMN - 1] ?? "")
      .trim()
      .toLowerCase();
    if (address === "") continue;
    const trainee = traineeIndex === -1 ? false : row[traineeIndex];
    members.set(address, {
      name: String(row[NAME_COLUMN - 1] ?? ""),
      // チェックボックスは true，文字で書いた場合は「TRUE」になる．
      isTrainee: trainee === true || String(trainee).trim().toUpperCase() === "TRUE",
    });
  }
  return members;
}
