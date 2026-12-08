use rustc_hash::FxHashMap as HashMap;
use std::rc::Rc;

use crate::time_range::{intersect, total_length};
use crate::types::{Assignment, DayPlan, PlanDay};

#[derive(Debug, Default)]
pub struct Submitted {
    order: Vec<(i32, i64)>,
    index: HashMap<i32, usize>,
}

impl Submitted {
    fn add(&mut self, id: i32, minutes: i64) {
        match self.index.get(&id) {
            Some(&k) => self.order[k].1 += minutes,
            None => {
                self.index.insert(id, self.order.len());
                self.order.push((id, minutes));
            }
        }
    }

    pub fn entries(&self) -> &[(i32, i64)] {
        &self.order
    }

    fn of(&self, id: i32) -> f64 {
        match self.index.get(&id).map(|&k| self.order[k].1) {
            Some(minutes) if minutes != 0 => minutes as f64,
            _ => 1.0,
        }
    }
}

pub fn submitted_minutes(days: &[PlanDay]) -> Rc<Submitted> {
    let mut submitted = Submitted::default();
    for day in days {
        let Some(ranges) = &day.ranges else { continue };
        for a in &day.availability {
            submitted.add(a.id, total_length(&intersect(&a.ranges, ranges)));
        }
    }
    Rc::new(submitted)
}

#[derive(Clone, Debug)]
pub struct Ledger {
    submitted: Rc<Submitted>,
    worked: Vec<(i32, i64)>,
    index: HashMap<i32, usize>,
}

impl Ledger {
    pub fn new(submitted: Rc<Submitted>) -> Self {
        Self {
            submitted,
            worked: Vec::new(),
            index: HashMap::default(),
        }
    }

    fn worked_of(&self, id: i32) -> i64 {
        self.index.get(&id).map_or(0, |&k| self.worked[k].1)
    }

    pub fn ratio(&self, id: i32) -> f64 {
        self.worked_of(id) as f64 / self.submitted.of(id)
    }

    pub fn basis(&self, id: i32) -> CostBasis {
        CostBasis {
            worked: self.worked_of(id),
            submitted: self.submitted.of(id),
        }
    }

    pub fn cost_of(&self, id: i32, length: i64) -> f64 {
        let worked = self.worked_of(id);
        let after = worked + length;
        (after * after - worked * worked) as f64 / self.submitted.of(id)
    }

    pub fn cost(&self) -> f64 {
        let mut cost = 0.0;
        for &(id, worked) in &self.worked {
            cost += (worked * worked) as f64 / self.submitted.of(id);
        }
        cost
    }

    pub fn add(&mut self, assignments: &[Assignment]) {
        for a in assignments {
            let length = i64::from(a.end - a.start);
            match self.index.get(&a.member_id) {
                Some(&k) => self.worked[k].1 += length,
                None => {
                    self.index.insert(a.member_id, self.worked.len());
                    self.worked.push((a.member_id, length));
                }
            }
        }
    }
}

pub fn ledger_with(
    plans: &[DayPlan],
    submitted: &Rc<Submitted>,
    skip: Option<usize>,
    replace: Option<(usize, &DayPlan)>,
) -> Ledger {
    let mut ledger = Ledger::new(Rc::clone(submitted));
    for (k, plan) in plans.iter().enumerate() {
        if Some(k) == skip {
            continue;
        }
        let plan = match replace {
            Some((i, p)) if i == k => p,
            _ => plan,
        };
        ledger.add(&plan.staff);
        ledger.add(&plan.training);
    }
    ledger
}

pub fn ledger_except(plans: &[DayPlan], submitted: &Rc<Submitted>, i: usize) -> Ledger {
    ledger_with(plans, submitted, Some(i), None)
}

pub fn total_cost(plans: &[DayPlan], submitted: &Rc<Submitted>) -> f64 {
    ledger_with(plans, submitted, None, None).cost()
}

pub fn total_cost_replacing(
    plans: &[DayPlan],
    submitted: &Rc<Submitted>,
    i: usize,
    plan: &DayPlan,
) -> f64 {
    ledger_with(plans, submitted, None, Some((i, plan))).cost()
}

#[derive(Clone, Copy, Debug)]
pub struct CostBasis {
    worked: i64,
    submitted: f64,
}

impl CostBasis {
    pub fn cost_of(self, length: i64) -> f64 {
        let after = self.worked + length;
        (after * after - self.worked * self.worked) as f64 / self.submitted
    }
}
