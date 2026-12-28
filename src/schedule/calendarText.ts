import { parseShiftText } from "../lib/shiftText";

export type ShiftEvent = { title: string; start: number; end: number };

const TRAINEE_SUFFIX = "（研修）";

export function shiftEvents(hours: string, shift: string): ShiftEvent[] | null {
  const parsed = parseShiftText(hours, shift);
  if (!parsed) return null;
  return [
    ...parsed.staff.map(({ name, start, end }) => ({ title: name, start, end })),
    ...parsed.training.map(({ name, start, end }) => ({
      title: `${name}${TRAINEE_SUFFIX}`,
      start,
      end,
    })),
  ];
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
