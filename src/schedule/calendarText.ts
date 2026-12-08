import { toHalfWidth } from "../lib/format";
import { isTimeRangesText } from "../lib/timeRange";

export type ShiftEvent = { title: string; start: number; end: number };

const NO_STAFF = "なし";
const TRAINING_REGEX = /^(.*?)[（(]研修[：:](.*)[）)]$/;
const ASSIGNMENT_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s+(\S.*)$/;
const TRAINEE_SUFFIX = "（研修）";

function parseAssignments(text: string, suffix: string): ShiftEvent[] | null {
  const events: ShiftEvent[] = [];
  for (const part of text.split(/[，,]/)) {
    const match = toHalfWidth(part.trim()).match(ASSIGNMENT_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = "", name = ""] = match;
    const start = Number(sh) * 60 + Number(sm);
    const end = Number(eh) * 60 + Number(em);
    if (start >= end) return null;
    events.push({ title: `${name.trim()}${suffix}`, start, end });
  }
  return events;
}

export function shiftEvents(hours: string, shift: string): ShiftEvent[] | null {
  const text = shift.trim();
  if (text === NO_STAFF) return [];
  if (text !== "" && text === hours.trim() && !isTimeRangesText(text)) return [];

  const training = text.match(TRAINING_REGEX);
  const staff = parseAssignments(training ? (training[1] ?? "") : text, "");
  if (!staff) return null;
  if (!training) return staff;
  const trainees = parseAssignments(training[2] ?? "", TRAINEE_SUFFIX);
  return trainees ? [...staff, ...trainees] : null;
}

function eventKey(event: ShiftEvent): string {
  return `${event.start}-${event.end} ${event.title}`;
}

export function sameEvents(a: readonly ShiftEvent[], b: readonly ShiftEvent[]): boolean {
  if (a.length !== b.length) return false;
  const keysA = a.map(eventKey).sort();
  const keysB = b.map(eventKey).sort();
  return keysA.every((key, i) => key === keysB[i]);
}
