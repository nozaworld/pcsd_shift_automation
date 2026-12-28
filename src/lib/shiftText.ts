import { toHalfWidth } from "./format";
import { isTimeRangesText } from "./timeRange";

export type NamedShift = { name: string; start: number; end: number };

const NO_STAFF = "なし";
const TRAINING_REGEX = /^(.*?)[（(]研修[：:](.*)[）)]$/;
const ASSIGNMENT_REGEX = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s+(\S.*)$/;

function parseAssignments(text: string): NamedShift[] | null {
  const shifts: NamedShift[] = [];
  for (const part of text.split(/[，,]/)) {
    const match = toHalfWidth(part.trim()).match(ASSIGNMENT_REGEX);
    if (!match) return null;
    const [, sh = "", sm = "", eh = "", em = "", name = ""] = match;
    const start = Number(sh) * 60 + Number(sm);
    const end = Number(eh) * 60 + Number(em);
    if (start >= end) return null;
    shifts.push({ name: name.trim(), start, end });
  }
  return shifts;
}

export function parseShiftText(
  hours: string,
  shift: string,
): { staff: NamedShift[]; training: NamedShift[] } | null {
  const text = shift.trim();
  if (text === NO_STAFF) return { staff: [], training: [] };
  if (text !== "" && text === hours.trim() && !isTimeRangesText(text)) {
    return { staff: [], training: [] };
  }

  const match = text.match(TRAINING_REGEX);
  const staff = parseAssignments(match ? (match[1] ?? "") : text);
  if (!staff) return null;
  const training = match ? parseAssignments(match[2] ?? "") : [];
  return training ? { staff, training } : null;
}
