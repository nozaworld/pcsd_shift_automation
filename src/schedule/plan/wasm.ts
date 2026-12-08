import "./textCodec";
import { initSync, planDays } from "../../../crates/plan/pkg/plan.js";
import { wasmBase64 } from "../../../crates/plan/pkg/plan_wasm.js";
import { DEFAULT_SHIFT_MARGIN_MINUTES, parseTimeRanges } from "../../lib/timeRange";
import { formatPlans } from "./format";
import type { DayPlan, Member, PlanDay } from "./types";

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function decodeBase64(text: string): Uint8Array {
  const values = new Map([...BASE64_CHARS].map((c, i) => [c, i]));
  const clean = text.replace(/=+$/, "");
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let k = 0;
  for (const char of clean) {
    buffer = (buffer << 6) | (values.get(char) ?? 0);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[k++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes;
}

let initialized = false;

function wasmBytes(): Uint8Array {
  if (typeof Utilities !== "undefined") return new Uint8Array(Utilities.base64Decode(wasmBase64));
  return decodeBase64(wasmBase64);
}

function ensureInitialized(): void {
  if (initialized) return;
  initSync({ module: wasmBytes() });
  initialized = true;
}

export function planDayPlans(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): DayPlan[] {
  ensureInitialized();
  return planDays({
    days: days.map((day) => ({
      ranges: parseTimeRanges(day.hours),
      availability: [...day.availability].map(([id, ranges]) => ({ id, ranges })),
    })),
    trainees: members.filter((m) => m.isTrainee).map((m) => m.id),
    firstYears: members.filter((m) => m.isFirstYear).map((m) => m.id),
    marginMinutes,
  }) as DayPlan[];
}

export function planShiftsWasm(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string[] {
  return formatPlans(members, days, planDayPlans(members, days, marginMinutes));
}
