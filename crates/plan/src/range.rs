use rustc_hash::{FxHashMap as HashMap, FxHashSet as HashSet};
use std::rc::Rc;

use crate::ledger::{CostBasis, Ledger};
use crate::rules::{MAX_CANDIDATES, MAX_ENTRIES, MIN_SHIFT_MINUTES, SLOT_MINUTES};
use crate::time_range::{TimeRange, covers, overlap_length};
use crate::types::Assignment;

pub struct Candidate {
    pub id: i32,
    pub ranges: Vec<TimeRange>,
}

pub struct Limit {
    pub max_people: i64,
    pub strict: bool,
}

pub struct Teaching<'a> {
    pub learner_ranges: Vec<TimeRange>,
    pub first_years: &'a HashSet<i32>,
}

struct Segment {
    assignment: Assignment,
    next: Option<Rc<Segment>>,
}

#[derive(Clone)]
struct Plan {
    covered: f64,
    teach: i64,
    cost: f64,
    count: i64,
    segments: Option<Rc<Segment>>,
}

impl Plan {
    fn empty() -> Self {
        Self {
            covered: 0.0,
            teach: 0,
            cost: 0.0,
            count: 0,
            segments: None,
        }
    }

    fn missing() -> Self {
        Self {
            covered: f64::NEG_INFINITY,
            ..Self::empty()
        }
    }

    fn is_better(&self, other: &Plan, limit: i64) -> bool {
        if self.covered != other.covered {
            return self.covered > other.covered;
        }
        let self_over = self.count > limit;
        let other_over = other.count > limit;
        if self_over != other_over {
            return other_over;
        }
        if self.teach != other.teach {
            return self.teach > other.teach;
        }
        if self.cost != other.cost {
            return self.cost < other.cost;
        }
        self.count < other.count
    }

    fn assignments(&self) -> Vec<Assignment> {
        let mut result = Vec::new();
        let mut node = self.segments.as_deref();
        while let Some(segment) = node {
            result.push(segment.assignment);
            node = segment.next.as_deref();
        }
        result
    }
}

enum Entry {
    Long { id: i32, ranges: Vec<TimeRange> },
    Window { id: i32, start: i32, end: i32 },
}

impl Entry {
    fn id(&self) -> i32 {
        match self {
            Entry::Long { id, .. } | Entry::Window { id, .. } => *id,
        }
    }
}

fn compare_ratio(ledger: &Ledger, a: i32, b: i32) -> std::cmp::Ordering {
    let d = ledger.ratio(a) - ledger.ratio(b);
    if d < 0.0 {
        std::cmp::Ordering::Less
    } else if d > 0.0 {
        std::cmp::Ordering::Greater
    } else {
        a.cmp(&b)
    }
}

struct Search<'a> {
    points: Vec<i32>,
    index_of: HashMap<i32, usize>,
    entries: Vec<Entry>,
    long_mask: u32,
    required_mask: u32,
    min_length: i32,
    limit: &'a Limit,
    bases: Vec<CostBasis>,
    teaching: Option<&'a Teaching<'a>>,
    memo: HashMap<(usize, u32), Plan>,
}

impl Search<'_> {
    fn teach_of(&self, member_id: i32, start: i32, end: i32) -> i64 {
        match self.teaching {
            Some(t) if !t.first_years.contains(&member_id) => {
                overlap_length(&t.learner_ranges, start, end)
            }
            _ => 0,
        }
    }

    fn best(&mut self, i: usize, used: u32) -> Plan {
        if i + 1 >= self.points.len() {
            return if self.required_mask != 0 && used & self.required_mask == 0 {
                Plan::missing()
            } else {
                Plan::empty()
            };
        }
        if let Some(cached) = self.memo.get(&(i, used)) {
            return cached.clone();
        }

        let rest = self.limit.max_people - i64::from(used.count_ones());
        let rest_long = self.limit.max_people - i64::from((used & self.long_mask).count_ones());
        let mut result = self.best(i + 1, used);
        let start = self.points[i];
        for k in 0..self.entries.len() {
            let bit = 1u32 << k;
            if used & bit != 0 {
                continue;
            }
            match &self.entries[k] {
                Entry::Window {
                    id,
                    start: w_start,
                    end: w_end,
                } => {
                    let (id, w_start, w_end) = (*id, *w_start, *w_end);
                    if w_start == start
                        && let Some(&j) = self.index_of.get(&w_end)
                    {
                        self.consider(&mut result, rest, (i, j, k), used | bit, true, id);
                    }
                }
                Entry::Long { id, ranges } => {
                    if self.limit.strict && rest_long <= 0 {
                        continue;
                    }
                    let id = *id;
                    let mut ends = Vec::new();
                    for j in i + 1..self.points.len() {
                        let end = self.points[j];
                        if !covers(ranges, start, end) {
                            break;
                        }
                        if end - start < self.min_length {
                            continue;
                        }
                        ends.push(j);
                    }
                    for j in ends {
                        self.consider(&mut result, rest, (i, j, k), used | bit, false, id);
                    }
                }
            }
        }
        self.memo.insert((i, used), result.clone());
        result
    }

    fn consider(
        &mut self,
        result: &mut Plan,
        rest: i64,
        (i, j, k): (usize, usize, usize),
        used: u32,
        filler: bool,
        member_id: i32,
    ) {
        let start = self.points[i];
        let end = self.points[j];
        let after = self.best(j, used);
        let length = end - start;
        let candidate = Plan {
            covered: after.covered + f64::from(length),
            teach: after.teach + self.teach_of(member_id, start, end),
            cost: after.cost + self.bases[k].cost_of(i64::from(length)),
            count: after.count + 1,
            segments: Some(Rc::new(Segment {
                assignment: Assignment {
                    member_id,
                    start,
                    end,
                    filler,
                },
                next: after.segments,
            })),
        };
        if candidate.is_better(result, rest) {
            *result = candidate;
        }
    }
}

pub fn assign_range(
    range: TimeRange,
    candidates: &[Candidate],
    ledger: &Ledger,
    limit: &Limit,
    windows: &[Assignment],
    required: Option<i32>,
    teaching: Option<&Teaching>,
) -> Vec<Assignment> {
    let mut points: Vec<i32> = Vec::new();
    let mut t = range.start;
    while t < range.end {
        points.push(t);
        t += SLOT_MINUTES;
    }
    points.push(range.end);
    for w in windows {
        points.push(w.start);
        points.push(w.end);
    }
    points.retain(|&t| range.start <= t && t <= range.end);
    points.sort_unstable();
    points.dedup();
    let index_of: HashMap<i32, usize> = points.iter().enumerate().map(|(i, &t)| (t, i)).collect();
    let min_length = MIN_SHIFT_MINUTES.min(range.end - range.start);

    let mut ids: Vec<i32> = Vec::new();
    for c in candidates {
        if !ids.contains(&c.id) {
            ids.push(c.id);
        }
    }
    ids.sort_by(|&a, &b| compare_ratio(ledger, a, b));
    ids.truncate(MAX_CANDIDATES);

    let mut longs: Vec<&Candidate> = candidates.iter().filter(|c| ids.contains(&c.id)).collect();
    longs.sort_by(|a, b| compare_ratio(ledger, a.id, b.id));
    let mut entries: Vec<Entry> = longs
        .into_iter()
        .map(|c| Entry::Long {
            id: c.id,
            ranges: c.ranges.clone(),
        })
        .chain(windows.iter().map(|w| Entry::Window {
            id: w.member_id,
            start: w.start,
            end: w.end,
        }))
        .collect();
    entries.truncate(MAX_ENTRIES);

    let mut long_mask = 0u32;
    let mut required_mask = 0u32;
    for (k, e) in entries.iter().enumerate() {
        if matches!(e, Entry::Long { .. }) {
            long_mask |= 1 << k;
        }
        if Some(e.id()) == required {
            required_mask |= 1 << k;
        }
    }
    if required.is_some() && required_mask == 0 {
        return Vec::new();
    }

    let bases = entries.iter().map(|e| ledger.basis(e.id())).collect();
    let mut search = Search {
        points,
        index_of,
        entries,
        long_mask,
        required_mask,
        min_length,
        limit,
        bases,
        teaching,
        memo: HashMap::default(),
    };
    let plan = search.best(0, 0);
    if plan.covered == f64::NEG_INFINITY {
        Vec::new()
    } else {
        plan.assignments()
    }
}
