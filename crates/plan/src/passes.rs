use rustc_hash::{FxHashMap as HashMap, FxHashSet as HashSet};
use std::rc::Rc;

use crate::day::{plan_day, whole_day_candidates};
use crate::ledger::{Ledger, Submitted, ledger_except, total_cost, total_cost_replacing};
use crate::rules::MAX_PEOPLE_PER_RANGE;
use crate::time_range::{TimeRange, merge_ranges, total_length};
use crate::types::{Assignment, Context, DayPlan, PlanDay};

pub fn first_pass(ctx: &Context, submitted: &Rc<Submitted>) -> Vec<DayPlan> {
    let mut ledger = Ledger::new(Rc::clone(submitted));
    ctx.days
        .iter()
        .map(|day| plan_day(day, ctx, &mut ledger, None, None))
        .collect()
}

pub fn second_pass(
    plans: &mut [DayPlan],
    ctx: &Context,
    submitted: &Rc<Submitted>,
    rescued: &HashMap<usize, i32>,
) {
    let mut changed = true;
    while changed {
        changed = false;
        for (i, day) in ctx.days.iter().enumerate() {
            let mut ledger = ledger_except(plans, submitted, i);
            let required = rescued.get(&i).copied();
            let replanned = plan_day(day, ctx, &mut ledger, None, required);
            if let Some(id) = required
                && !replanned.staff.iter().any(|a| a.member_id == id)
            {
                continue;
            }
            if total_cost_replacing(plans, submitted, i, &replanned) < total_cost(plans, submitted)
            {
                plans[i] = replanned;
                changed = true;
            }
        }
    }
}

fn range_summary(assignments: &[Assignment], range: TimeRange) -> (i64, usize) {
    let inside: Vec<&Assignment> = assignments
        .iter()
        .filter(|a| a.start >= range.start && a.end <= range.end)
        .collect();
    let merged = merge_ranges(inside.iter().map(|a| TimeRange {
        start: a.start,
        end: a.end,
    }));
    let people: HashSet<i32> = inside.iter().map(|a| a.member_id).collect();
    (total_length(&merged), people.len())
}

fn keeps_range(candidate: &[Assignment], normal: &[Assignment], range: TimeRange) -> bool {
    let (c_covered, c_people) = range_summary(candidate, range);
    let (n_covered, n_people) = range_summary(normal, range);
    c_covered >= n_covered && c_people as i64 <= MAX_PEOPLE_PER_RANGE.max(n_people as i64)
}

fn keeps_priorities(
    day: &PlanDay,
    candidate: &DayPlan,
    normal: &DayPlan,
    whole_day: &[i32],
) -> bool {
    let ranges: &[TimeRange] = day.ranges.as_deref().unwrap_or(&[]);
    if !whole_day.is_empty() {
        let is_whole_day = candidate.staff.first().is_some_and(|first| {
            let person = first.member_id;
            whole_day.contains(&person)
                && candidate.staff.len() == ranges.len()
                && ranges.iter().all(|r| {
                    candidate
                        .staff
                        .iter()
                        .any(|a| a.member_id == person && a.start == r.start && a.end == r.end)
                })
        });
        if !is_whole_day {
            return false;
        }
    }
    ranges.iter().all(|&range| {
        keeps_range(&candidate.staff, &normal.staff, range)
            && keeps_range(&candidate.training, &normal.training, range)
    })
}

fn improve_by_exclusion(
    plans: &mut Vec<DayPlan>,
    ctx: &Context,
    submitted: &Rc<Submitted>,
) -> bool {
    let cost = total_cost(plans, submitted);
    let no_rescue = HashMap::default();
    for (i, day) in ctx.days.iter().enumerate() {
        let plan = &plans[i];
        let mut ids: Vec<i32> = plan
            .staff
            .iter()
            .chain(plan.training.iter())
            .map(|a| a.member_id)
            .collect();
        ids.sort_unstable();
        ids.dedup();
        let whole_day = whole_day_candidates(day, &ctx.trainees, ctx.margin_minutes, None);
        let ledger = ledger_except(plans, submitted, i);
        let normal = plan_day(day, ctx, &mut ledger.clone(), None, None);
        for id in ids {
            let candidate = plan_day(day, ctx, &mut ledger.clone(), Some(id), None);
            if !keeps_priorities(day, &candidate, &normal, &whole_day) {
                continue;
            }
            let mut next = plans.clone();
            next[i] = candidate;
            second_pass(&mut next, ctx, submitted, &no_rescue);
            if total_cost(&next, submitted) < cost {
                *plans = next;
                return true;
            }
        }
    }
    false
}

pub fn third_pass(plans: &mut Vec<DayPlan>, ctx: &Context, submitted: &Rc<Submitted>) {
    while improve_by_exclusion(plans, ctx, submitted) {}
}

fn rescue_day(
    plans: &[DayPlan],
    ctx: &Context,
    submitted: &Rc<Submitted>,
    i: usize,
    id: i32,
) -> Option<DayPlan> {
    let day = &ctx.days[i];
    if !day.has(id) {
        return None;
    }
    let ledger = ledger_except(plans, submitted, i);
    let normal = plan_day(day, ctx, &mut ledger.clone(), None, None);
    let candidate = plan_day(day, ctx, &mut ledger.clone(), None, Some(id));
    if !candidate.staff.iter().any(|a| a.member_id == id) {
        return None;
    }
    let ranges: &[TimeRange] = day.ranges.as_deref().unwrap_or(&[]);
    ranges
        .iter()
        .all(|&range| keeps_range(&candidate.staff, &normal.staff, range))
        .then_some(candidate)
}

fn rescue_days(
    plans: &[DayPlan],
    ctx: &Context,
    submitted: &Rc<Submitted>,
    id: i32,
    rescued: &HashMap<usize, i32>,
) -> Vec<(usize, DayPlan)> {
    (0..ctx.days.len())
        .filter(|i| !rescued.contains_key(i))
        .filter_map(|i| rescue_day(plans, ctx, submitted, i, id).map(|plan| (i, plan)))
        .collect()
}

fn worked_ids(plans: &[DayPlan]) -> HashSet<i32> {
    plans
        .iter()
        .flat_map(|p| p.staff.iter().chain(p.training.iter()))
        .map(|a| a.member_id)
        .collect()
}

pub fn fourth_pass(plans: &mut [DayPlan], ctx: &Context, submitted: &Rc<Submitted>) {
    let worked = worked_ids(plans);
    let targets: Vec<i32> = submitted
        .entries()
        .iter()
        .filter(|&&(id, minutes)| {
            minutes > 0 && !ctx.trainees.contains(&id) && !worked.contains(&id)
        })
        .map(|&(id, _)| id)
        .collect();
    if targets.is_empty() {
        return;
    }

    let mut rescued: HashMap<usize, i32> = HashMap::default();
    let mut order: Vec<(i32, usize)> = targets
        .iter()
        .map(|&id| (id, rescue_days(plans, ctx, submitted, id, &rescued).len()))
        .collect();
    order.sort_by(|a, b| a.1.cmp(&b.1).then(a.0.cmp(&b.0)));
    for (id, _) in order {
        if worked_ids(plans).contains(&id) {
            continue;
        }
        let mut best: Option<(usize, DayPlan, f64)> = None;
        for (i, plan) in rescue_days(plans, ctx, submitted, id, &rescued) {
            let cost = total_cost_replacing(plans, submitted, i, &plan);
            if best
                .as_ref()
                .is_none_or(|(_, _, best_cost)| cost < *best_cost)
            {
                best = Some((i, plan, cost));
            }
        }
        let Some((i, plan, _)) = best else { continue };
        plans[i] = plan;
        rescued.insert(i, id);
        second_pass(plans, ctx, submitted, &rescued);
    }
}
