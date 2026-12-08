import type { TimeRange } from "../../lib/timeRange";

export type Member = {
  id: number;
  name: string;
  isTrainee: boolean;
  isFirstYear: boolean;
};

export type PlanDay = {
  hours: string;
  availability: Map<number, TimeRange[]>;
};

export type Assignment = { memberId: number; start: number; end: number; filler?: boolean };

export type DayPlan = { staff: Assignment[]; training: Assignment[] };
