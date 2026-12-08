mod day;
mod ledger;
mod passes;
mod range;
mod rules;
mod time_range;
mod types;

use serde::Deserialize;
use wasm_bindgen::prelude::*;

pub use time_range::TimeRange;
pub use types::{Assignment, Availability, DayPlan, PlanDay};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanInput {
    pub days: Vec<PlanDay>,
    pub trainees: Vec<i32>,
    pub first_years: Vec<i32>,
    pub margin_minutes: i32,
}

pub fn plan(input: &PlanInput) -> Vec<DayPlan> {
    let ctx = types::Context {
        days: &input.days,
        trainees: input.trainees.iter().copied().collect(),
        first_years: input.first_years.iter().copied().collect(),
        margin_minutes: input.margin_minutes,
    };
    let submitted = ledger::submitted_minutes(&input.days);
    let mut plans = passes::first_pass(&ctx, &submitted);
    let no_rescue = rustc_hash::FxHashMap::default();
    passes::second_pass(&mut plans, &ctx, &submitted, &no_rescue);
    passes::third_pass(&mut plans, &ctx, &submitted);
    passes::fourth_pass(&mut plans, &ctx, &submitted);
    plans
}

#[wasm_bindgen(js_name = planDays)]
pub fn plan_days(input: JsValue) -> Result<JsValue, JsError> {
    let input: PlanInput = serde_wasm_bindgen::from_value(input)?;
    Ok(serde_wasm_bindgen::to_value(&plan(&input))?)
}
