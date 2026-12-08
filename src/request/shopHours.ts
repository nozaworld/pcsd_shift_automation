import { DEFAULT_SHIFT_MARGIN_MINUTES, formatTime } from "../lib/timeRange";

const LEGEND_REGEX = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g;

const TIME_RANGE_REGEX = /^(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})$/;

function normalize(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ":")
    .replace(/／/g, "/")
    .trim();
}

export function parseLegend(tableHtml: string): Record<string, string> {
  const legend: Record<string, string> = {};
  for (const [, symbol = "", hours = ""] of tableHtml.matchAll(LEGEND_REGEX)) {
    legend[normalize(symbol)] = normalize(hours);
  }
  return legend;
}

export function hoursToShiftInfo(
  hours: string,
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string {
  const text = normalize(hours);
  if (!/\d/.test(text)) {
    return text;
  }
  const shifts: string[] = [];
  for (const segment of text.split("/")) {
    const match = segment.trim().match(TIME_RANGE_REGEX);
    if (!match) {
      return "エラー";
    }
    const [, openHour, openMinute, closeHour, closeMinute] = match.map(Number);
    const open = (openHour ?? 0) * 60 + (openMinute ?? 0) - marginMinutes;
    const close = (closeHour ?? 0) * 60 + (closeMinute ?? 0) + marginMinutes;
    shifts.push(`${formatTime(open)}-${formatTime(close)}`);
  }
  return shifts.join("/");
}
