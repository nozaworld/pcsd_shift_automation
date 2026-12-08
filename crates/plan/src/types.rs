use rustc_hash::FxHashSet as HashSet;

use serde::{Deserialize, Serialize};

use crate::time_range::TimeRange;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Assignment {
    pub member_id: i32,
    pub start: i32,
    pub end: i32,
    pub filler: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct DayPlan {
    pub staff: Vec<Assignment>,
    pub training: Vec<Assignment>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Availability {
    pub id: i32,
    pub ranges: Vec<TimeRange>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct PlanDay {
    pub ranges: Option<Vec<TimeRange>>,
    pub availability: Vec<Availability>,
}

impl PlanDay {
    pub fn has(&self, id: i32) -> bool {
        self.availability.iter().any(|a| a.id == id)
    }
}

pub struct Context<'a> {
    pub days: &'a [PlanDay],
    pub trainees: HashSet<i32>,
    pub first_years: HashSet<i32>,
    pub margin_minutes: i32,
}
