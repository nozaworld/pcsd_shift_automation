// employeeID シート（メンバーの名簿）の読み込み．
// B 列が学年，D 列が苗字，F 列がメールアドレスで，1行目は見出しとする．
// 1行目の見出しが「研修生」の列があれば，その列が TRUE の人を研修生とする．
// 1行目の見出しが「シフト担当」の列にチェックがある人に，シフトの確認のメールを送る．
// 1行目の見出しが「催促する」の列にチェックがある人のうち，未提出の人に催促のメールを送る．

import { getSheet } from "./sheet";

const MEMBER_SHEET_NAME = "employeeID";
const GRADE_COLUMN = 2;
const NAME_COLUMN = 4;
const ADDRESS_COLUMN = 6;
const TRAINEE_HEADER = "研修生";
const SHIFT_MANAGER_HEADER = "シフト担当";
const REMINDER_HEADER = "催促する";

// チェックボックスのセルの値が，チェックが入っている（true か文字の「TRUE」）なら true を返す．
function isChecked(value: unknown): boolean {
  return (
    value === true ||
    String(value ?? "")
      .trim()
      .toUpperCase() === "TRUE"
  );
}

// 1行目が headerName の列にチェックがある人の，小文字にしたメールアドレスを返す．
// 列がなければ null を返す．
function readCheckedAddresses(headerName: string): string[] | null {
  const [header = [], ...rows]: unknown[][] = getSheet(MEMBER_SHEET_NAME)
    .getDataRange()
    .getValues();
  const index = header.findIndex((cell) => String(cell).trim() === headerName);
  if (index === -1) return null;
  return rows
    .filter((row) => isChecked(row[index]))
    .map((row) =>
      String(row[ADDRESS_COLUMN - 1] ?? "")
        .trim()
        .toLowerCase(),
    )
    .filter((address) => address !== "");
}

// 1行目が「シフト担当」の列にチェックがある人の，小文字にしたメールアドレスを返す．
// 列がなければ null を返す．
export function readShiftManagerAddresses(): string[] | null {
  return readCheckedAddresses(SHIFT_MANAGER_HEADER);
}

// 1行目が「催促する」の列にチェックがある人の，小文字にしたメールアドレスを返す．
// 列がなければ null を返す．
export function readReminderAddresses(): string[] | null {
  return readCheckedAddresses(REMINDER_HEADER);
}

export type MemberInfo = { name: string; isTrainee: boolean; isFirstYear: boolean };

// 小文字にしたメールアドレスから，苗字・研修生かどうか・1年生かどうかへの対応を返す．
// warnWithoutTraineeColumn が true なら，「研修生」の列がないときにログへ警告を出す．
// 苗字だけを使う返信の集計は毎時動くので，警告を出さない．
export function readMembers({ warnWithoutTraineeColumn = false } = {}): Map<string, MemberInfo> {
  const [header = [], ...rows]: unknown[][] = getSheet(MEMBER_SHEET_NAME)
    .getDataRange()
    .getValues();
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
      isTrainee: isChecked(trainee),
      // 学年は数字で書く．シートが数として扱った 1 も，文字の「1」も1年生とする．
      isFirstYear: String(row[GRADE_COLUMN - 1] ?? "").trim() === "1",
    });
  }
  return members;
}
