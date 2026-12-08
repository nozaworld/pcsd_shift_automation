use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TimeRange {
    pub start: i32,
    pub end: i32,
}

pub fn covers(ranges: &[TimeRange], start: i32, end: i32) -> bool {
    ranges.iter().any(|r| r.start <= start && end <= r.end)
}

pub fn intersect(a: &[TimeRange], b: &[TimeRange]) -> Vec<TimeRange> {
    let mut result = Vec::new();
    for x in a {
        for y in b {
            let start = x.start.max(y.start);
            let end = x.end.min(y.end);
            if start < end {
                result.push(TimeRange { start, end });
            }
        }
    }
    result
}

pub fn overlap_length(ranges: &[TimeRange], start: i32, end: i32) -> i64 {
    ranges
        .iter()
        .map(|r| i64::from((r.end.min(end) - r.start.max(start)).max(0)))
        .sum()
}

pub fn merge_ranges(ranges: impl IntoIterator<Item = TimeRange>) -> Vec<TimeRange> {
    let mut sorted: Vec<TimeRange> = ranges.into_iter().collect();
    sorted.sort_by_key(|r| r.start);
    let mut merged: Vec<TimeRange> = Vec::new();
    for r in sorted {
        match merged.last_mut() {
            Some(prev) if r.start <= prev.end => prev.end = prev.end.max(r.end),
            _ => merged.push(r),
        }
    }
    merged
}

pub fn total_length(ranges: &[TimeRange]) -> i64 {
    ranges.iter().map(|r| i64::from(r.end - r.start)).sum()
}
