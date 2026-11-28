// シフトの割り当ての各ファイルが共通で使う型．

import type { TimeRange } from "../../lib/timeRange";

export type Member = {
  // メンバーを区別する番号（日付名のシートの列など）．
  id: number;
  name: string;
  isTrainee: boolean;
  // 1年生なら true．研修生と同じ時間に入る経験者には，1年生を選ばない．
  isFirstYear: boolean;
};

// 1日分の入力．
export type PlanDay = {
  // B 列の営業時間（例: 「9:45-15:15」「9:45-12:00/13:00-15:15」「休業」）．
  hours: string;
  // メンバーの id から，その日に出勤できる時間帯への対応．出勤できない人は含めない．
  availability: Map<number, TimeRange[]>;
};

// filler は，細切れOKの人として空きを埋める勤務なら true（人数の上限に数えない）．
export type Assignment = { memberId: number; start: number; end: number; filler?: boolean };

// 1日分の割り当て．
export type DayPlan = { staff: Assignment[]; training: Assignment[] };
