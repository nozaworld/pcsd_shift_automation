import "./textCodec";
import { initSync, planDays } from "../../../crates/plan/pkg/plan.js";
import { wasmBase64 } from "../../../crates/plan/pkg/plan_wasm.js";
import { DEFAULT_SHIFT_MARGIN_MINUTES, parseTimeRanges, type TimeRange } from "../../lib/timeRange";
import { formatPlans } from "./format";
import type { Assignment, DayPlan, Member, PlanDay } from "./types";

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

function pushRanges(out: number[], ranges: readonly TimeRange[]): void {
  out.push(ranges.length);
  for (const { start, end } of ranges) out.push(start, end);
}

export function encodeInput(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number,
): Int32Array {
  const out: number[] = [marginMinutes];
  const trainees = members.filter((m) => m.isTrainee).map((m) => m.id);
  const firstYears = members.filter((m) => m.isFirstYear).map((m) => m.id);
  out.push(trainees.length, ...trainees, firstYears.length, ...firstYears, days.length);
  for (const day of days) {
    const ranges = parseTimeRanges(day.hours);
    if (ranges) {
      out.push(1);
      pushRanges(out, ranges);
    } else {
      out.push(0);
    }
    out.push(day.availability.size);
    for (const [id, available] of day.availability) {
      out.push(id);
      pushRanges(out, available);
    }
  }
  return Int32Array.from(out);
}

export function decodeOutput(data: Int32Array, dayCount: number): DayPlan[] {
  let pos = 0;
  const next = (): number => {
    const value = data[pos++];
    if (value === undefined) throw new Error("wasmの割り当ての結果が途中で切れています。");
    return value;
  };
  const assignments = (): Assignment[] =>
    Array.from({ length: next() }, () => ({
      memberId: next(),
      start: next(),
      end: next(),
      filler: next() === 1,
    }));
  const plans = Array.from({ length: dayCount }, () => ({
    staff: assignments(),
    training: assignments(),
  }));
  if (pos !== data.length) throw new Error("wasmの割り当ての結果の長さが合いません。");
  return plans;
}

export function planDayPlans(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): DayPlan[] {
  ensureInitialized();
  const result = planDays(encodeInput(members, days, marginMinutes));
  if (!result) throw new Error("wasmに渡した割り当ての入力の形が崩れています。");
  return decodeOutput(result, days.length);
}

export function planShiftsWasm(
  members: readonly Member[],
  days: readonly PlanDay[],
  marginMinutes: number = DEFAULT_SHIFT_MARGIN_MINUTES,
): string[] {
  return formatPlans(members, days, planDayPlans(members, days, marginMinutes));
}
