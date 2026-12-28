import { addDays, dateOnOrAfter } from "../lib/date";
import { errorMessage } from "../lib/error";
import { MAX_DAYS_FROM_SEND_TO_PERIOD_END } from "../lib/period";
import { parseShiftText } from "../lib/shiftText";
import { type DateSheet, listDateSheets, readDateSheetShifts } from "../sheets/dateSheet";
import {
  readTrainees,
  type Trainee,
  uncheckTrainees,
  writePriorTrainingMinutes,
  writeTrainingMinutes,
} from "../sheets/members";
import {
  readTrainingSettings,
  type TrainingSettings,
  writeTrainingCountFrom,
} from "../sheets/settings";
import {
  type ProgressLine,
  periodLines,
  progressBefore,
  startLines,
  type TrainingDay,
} from "./progressText";

type TraineeDays = Trainee & { days: TrainingDay[] };

type Training = { settings: TrainingSettings; trainees: TraineeDays[] };

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addSheetDays({ sheet, date: base }: DateSheet, trainees: TraineeDays[], from: Date): void {
  const { members, days } = readDateSheetShifts(sheet);
  const addressesOf = (name: string) =>
    new Set(
      members.filter((m) => (m.name === "" ? m.address : m.name) === name).map((m) => m.address),
    );
  for (const { label, hours, shift } of days) {
    if (shift === "") continue;
    const date = dateOnOrAfter(base, label);
    const parsed = parseShiftText(hours, shift);
    if (!date || !parsed) {
      console.warn(
        `シート ${sheet.getName()} の「${label}」のシフトを読めないので，研修時間に数えません: ${shift}`,
      );
      continue;
    }
    if (date < from) continue;
    for (const { name, start, end } of parsed.training) {
      const addresses = addressesOf(name);
      const matched = trainees.filter((t) =>
        addresses.size > 0 ? addresses.has(t.address) : t.name === name,
      );
      const [trainee] = matched;
      if (matched.length > 1) {
        console.warn(
          `シート ${sheet.getName()} の ${label} の研修生「${name}」が2人以上いるので，研修時間に数えません。`,
        );
      } else if (trainee) {
        trainee.days.push({ date, minutes: end - start });
      }
    }
  }
}

function readTraining(dateSheets: readonly DateSheet[]): Training | null {
  const settings = readTrainingSettings();
  if (!settings) return null;
  const trainees = readTrainees()?.map((t) => ({ ...t, days: [] }));
  if (!trainees) return null;
  if (trainees.length === 0) return { settings, trainees };
  for (const dateSheet of dateSheets) {
    if (addDays(dateSheet.date, MAX_DAYS_FROM_SEND_TO_PERIOD_END) < settings.countFrom) continue;
    addSheetDays(dateSheet, trainees, settings.countFrom);
  }
  return { settings, trainees };
}

export function updateTrainingMinutes(): Training | null {
  const training = readTraining(listDateSheets());
  if (!training) return null;
  const today = startOfDay(new Date());
  writeTrainingMinutes(
    training.trainees.map((t) => ({
      row: t.row,
      minutes: progressBefore(t, training.settings, today).totalMinutes,
    })),
  );
  return training;
}

function linesOf(build: (training: Training) => ProgressLine[]): ProgressLine[] {
  try {
    const training = updateTrainingMinutes();
    return training ? build(training) : [];
  } catch (e) {
    console.error(`研修時間を計算できないので，メールに載せません: ${errorMessage(e)}`);
    return [];
  }
}

export function trainingStartLines(first: Date): ProgressLine[] {
  return linesOf(({ trainees, settings }) => startLines(trainees, settings, first));
}

export function trainingPeriodLines(sheetDate: Date, labels: readonly string[]): ProgressLine[] {
  const first = dateOnOrAfter(sheetDate, labels[0]);
  const last = dateOnOrAfter(sheetDate, labels[labels.length - 1]);
  if (!first || !last) return [];
  return linesOf(({ trainees, settings }) => periodLines(trainees, settings, first, last));
}

export function finishTraining(first: Date): void {
  try {
    const training = readTraining(listDateSheets());
    if (!training) return;
    const finished = training.trainees.filter(
      (t) => progressBefore(t, training.settings, first).finishedOn !== null,
    );
    if (finished.length === 0) return;
    uncheckTrainees(finished.map((t) => t.row));
    console.log(
      `研修とテストの時間を終える ${finished.length} 人の「研修生」のチェックを外しました。`,
    );
  } catch (e) {
    console.error(`研修を終えるかを計算できないので，チェックを変えません: ${errorMessage(e)}`);
  }
}

export function carryOverTraining(names: readonly string[]): void {
  const dateSheets = listDateSheets().filter(({ sheet }) => names.includes(sheet.getName()));
  const training = readTraining(dateSheets);
  if (!training) return;
  const { countFrom } = training.settings;
  const next = dateSheets
    .flatMap(({ sheet, date }) =>
      readDateSheetShifts(sheet).days.map((day) => dateOnOrAfter(date, day.label)),
    )
    .reduce<Date>((max, date) => (date && date >= max ? addDays(date, 1) : max), countFrom);
  if (next <= countFrom) return;
  writeTrainingCountFrom(next);
  writePriorTrainingMinutes(
    training.trainees.map((t) => ({
      row: t.row,
      minutes: t.priorMinutes + t.days.reduce((sum, day) => sum + day.minutes, 0),
    })),
  );
}
