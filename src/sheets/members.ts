import { getSheet } from "./sheet";

const MEMBER_SHEET_NAME = "employeeID";
const GRADE_COLUMN = 2;
const NAME_COLUMN = 4;
const ADDRESS_COLUMN = 6;
const TRAINEE_HEADER = "研修生";
const SHIFT_MANAGER_HEADER = "シフト担当";
const REMINDER_HEADER = "催促する";

function isChecked(value: unknown): boolean {
  return (
    value === true ||
    String(value ?? "")
      .trim()
      .toUpperCase() === "TRUE"
  );
}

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

export function readShiftManagerAddresses(): string[] | null {
  return readCheckedAddresses(SHIFT_MANAGER_HEADER);
}

export function readReminderAddresses(): string[] | null {
  return readCheckedAddresses(REMINDER_HEADER);
}

export type MemberInfo = { name: string; isTrainee: boolean; isFirstYear: boolean };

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
      isFirstYear: String(row[GRADE_COLUMN - 1] ?? "").trim() === "1",
    });
  }
  return members;
}
