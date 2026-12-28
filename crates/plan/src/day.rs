use rustc_hash::FxHashSet as HashSet;

use crate::ledger::Ledger;
use crate::range::{Candidate, Limit, Teaching, assign_range};
use crate::rules::{MAX_PEOPLE_PER_RANGE, MIN_SHIFT_MINUTES, NORMAL_CLOSE, NORMAL_OPEN};
use crate::time_range::{TimeRange, covers, intersect, merge_ranges, total_length};
use crate::types::{Assignment, Availability, Context, DayPlan, PlanDay};

pub fn whole_day_candidates(
    day: &PlanDay,
    trainees: &HashSet<i32>,
    margin_minutes: i32,
    excluded: Option<i32>,
) -> Vec<i32> {
    let Some(ranges) = &day.ranges else {
        return Vec::new();
    };
    let (Some(first), Some(last)) = (ranges.first(), ranges.last()) else {
        return Vec::new();
    };
    let is_short_day =
        first.start > NORMAL_OPEN - margin_minutes || last.end < NORMAL_CLOSE + margin_minutes;
    if !is_short_day {
        return Vec::new();
    }
    day.availability
        .iter()
        .filter(|a| Some(a.id) != excluded && !trainees.contains(&a.id))
        .filter(|a| ranges.iter().all(|r| covers(&a.ranges, r.start, r.end)))
        .map(|a| a.id)
        .collect()
}

pub fn short_windows(
    candidates: &[&Availability],
    range: TimeRange,
    within: Option<&[TimeRange]>,
) -> Vec<Assignment> {
    candidates
        .iter()
        .flat_map(|p| {
            p.ranges
                .iter()
                .filter(|r| r.end - r.start < MIN_SHIFT_MINUTES)
                .filter(|r| within.is_none_or(|w| covers(w, r.start, r.end)))
                .map(|r| Assignment {
                    member_id: p.id,
                    start: r.start.max(range.start),
                    end: r.end.min(range.end),
                    filler: true,
                })
                .filter(|w| w.start < w.end)
        })
        .collect()
}

fn assign_staff(
    ranges: &[TimeRange],
    experienced: &[&Availability],
    learners: &[&Availability],
    first_years: &HashSet<i32>,
    ledger: &mut Ledger,
    forced: Option<(i32, usize)>,
) -> Option<Vec<Assignment>> {
    let mut staff = Vec::new();
    let teaching = Teaching {
        learner_ranges: merge_ranges(learners.iter().flat_map(|p| p.ranges.iter().copied())),
        first_years,
    };
    let candidates: Vec<Candidate> = experienced
        .iter()
        .flat_map(|p| {
            p.ranges.iter().map(|&r| Candidate {
                id: p.id,
                ranges: vec![r],
            })
        })
        .collect();
    let limit = Limit {
        max_people: MAX_PEOPLE_PER_RANGE,
        strict: false,
        prefers_noon: ranges.len() == 1,
    };
    for (k, &range) in ranges.iter().enumerate() {
        let required = forced.filter(|&(_, index)| index == k).map(|(id, _)| id);
        let assignments = assign_range(
            range,
            &candidates,
            ledger,
            &limit,
            &short_windows(experienced, range, None),
            required,
            Some(&teaching),
        );
        if let Some(id) = required
            && !assignments.iter().any(|a| a.member_id == id)
        {
            return None;
        }
        ledger.add(&assignments);
        staff.extend(assignments);
    }
    Some(staff)
}

pub fn plan_day(
    day: &PlanDay,
    ctx: &Context,
    ledger: &mut Ledger,
    excluded: Option<i32>,
    required: Option<i32>,
) -> DayPlan {
    let Some(ranges) = &day.ranges else {
        return DayPlan::default();
    };

    let mut experienced: Vec<&Availability> = Vec::new();
    let mut learners: Vec<&Availability> = Vec::new();
    for a in &day.availability {
        if Some(a.id) == excluded {
            continue;
        }
        if ctx.trainees.contains(&a.id) {
            learners.push(a);
        } else {
            experienced.push(a);
        }
    }

    let staff: Vec<Assignment>;
    if let Some(required) = required {
        let mut best: Option<(Vec<Assignment>, i64, f64)> = None;
        for range_index in 0..ranges.len() {
            let mut trial = ledger.clone();
            let before = trial.cost();
            let Some(result) = assign_staff(
                ranges,
                &experienced,
                &learners,
                &ctx.first_years,
                &mut trial,
                Some((required, range_index)),
            ) else {
                continue;
            };
            let covered: i64 = result.iter().map(|a| i64::from(a.end - a.start)).sum();
            let cost = trial.cost() - before;
            let replace = match &best {
                None => true,
                Some((_, best_covered, best_cost)) => {
                    covered > *best_covered || (covered == *best_covered && cost < *best_cost)
                }
            };
            if replace {
                best = Some((result, covered, cost));
            }
        }
        let Some((best_staff, _, _)) = best else {
            return DayPlan::default();
        };
        staff = best_staff;
        ledger.add(&staff);
    } else {
        let day_length = total_length(ranges);
        let mut whole_day = whole_day_candidates(day, &ctx.trainees, ctx.margin_minutes, excluded);
        whole_day.sort_by(|&a, &b| {
            let d = ledger.cost_of(a, day_length) - ledger.cost_of(b, day_length);
            if d < 0.0 {
                std::cmp::Ordering::Less
            } else if d > 0.0 {
                std::cmp::Ordering::Greater
            } else {
                a.cmp(&b)
            }
        });
        if let Some(&person) = whole_day.first() {
            staff = ranges
                .iter()
                .map(|r| Assignment {
                    member_id: person,
                    start: r.start,
                    end: r.end,
                    filler: false,
                })
                .collect();
            ledger.add(&staff);
        } else {
            staff = assign_staff(
                ranges,
                &experienced,
                &learners,
                &ctx.first_years,
                ledger,
                None,
            )
            .unwrap_or_default();
        }
    }
    if staff.is_empty() {
        return DayPlan {
            staff,
            training: Vec::new(),
        };
    }

    let limit = Limit {
        max_people: MAX_PEOPLE_PER_RANGE,
        strict: true,
        prefers_noon: false,
    };
    let mut training = Vec::new();
    for &range in ranges {
        let merged = merge_ranges(
            staff
                .iter()
                .filter(|a| a.start >= range.start && a.end <= range.end)
                .filter(|a| !ctx.first_years.contains(&a.member_id))
                .map(|a| TimeRange {
                    start: a.start,
                    end: a.end,
                }),
        );
        let candidates: Vec<Candidate> = learners
            .iter()
            .flat_map(|p| {
                p.ranges.iter().map(|&r| Candidate {
                    id: p.id,
                    ranges: intersect(&[r], &merged),
                })
            })
            .collect();
        let assignments = assign_range(
            range,
            &candidates,
            ledger,
            &limit,
            &short_windows(&learners, range, Some(&merged)),
            None,
            None,
        );
        ledger.add(&assignments);
        training.extend(assignments);
    }
    DayPlan { staff, training }
}
