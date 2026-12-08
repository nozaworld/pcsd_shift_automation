use crate::PlanInput;
use crate::time_range::TimeRange;
use crate::types::{Assignment, Availability, DayPlan, PlanDay};

struct Reader<'a> {
    data: &'a [i32],
    pos: usize,
}

impl Reader<'_> {
    fn next(&mut self) -> Option<i32> {
        let value = self.data.get(self.pos).copied();
        self.pos += 1;
        value
    }

    fn count(&mut self) -> Option<usize> {
        usize::try_from(self.next()?).ok()
    }

    fn ids(&mut self) -> Option<Vec<i32>> {
        (0..self.count()?).map(|_| self.next()).collect()
    }

    fn ranges(&mut self) -> Option<Vec<TimeRange>> {
        (0..self.count()?)
            .map(|_| {
                Some(TimeRange {
                    start: self.next()?,
                    end: self.next()?,
                })
            })
            .collect()
    }

    fn day(&mut self) -> Option<PlanDay> {
        let ranges = if self.next()? == 0 {
            None
        } else {
            Some(self.ranges()?)
        };
        let availability = (0..self.count()?)
            .map(|_| {
                Some(Availability {
                    id: self.next()?,
                    ranges: self.ranges()?,
                })
            })
            .collect::<Option<Vec<_>>>()?;
        Some(PlanDay {
            ranges,
            availability,
        })
    }
}

pub fn decode(data: &[i32]) -> Option<PlanInput> {
    let mut reader = Reader { data, pos: 0 };
    let margin_minutes = reader.next()?;
    let trainees = reader.ids()?;
    let first_years = reader.ids()?;
    let days = (0..reader.count()?)
        .map(|_| reader.day())
        .collect::<Option<Vec<_>>>()?;
    (reader.pos == data.len()).then_some(PlanInput {
        days,
        trainees,
        first_years,
        margin_minutes,
    })
}

fn push_assignments(out: &mut Vec<i32>, assignments: &[Assignment]) {
    out.push(assignments.len() as i32);
    for a in assignments {
        out.extend([a.member_id, a.start, a.end, i32::from(a.filler)]);
    }
}

pub fn encode(plans: &[DayPlan]) -> Vec<i32> {
    let mut out = Vec::new();
    for plan in plans {
        push_assignments(&mut out, &plan.staff);
        push_assignments(&mut out, &plan.training);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_days_with_and_without_hours() {
        let data = [30, 1, 2, 0, 2, 1, 1, 600, 1200, 1, 2, 1, 600, 900, 0, 0];
        let input = decode(&data).unwrap();
        assert_eq!(input.margin_minutes, 30);
        assert_eq!(input.trainees, vec![2]);
        assert!(input.first_years.is_empty());
        assert_eq!(input.days.len(), 2);
        assert_eq!(
            input.days[0].ranges,
            Some(vec![TimeRange {
                start: 600,
                end: 1200
            }])
        );
        assert_eq!(input.days[0].availability[0].id, 2);
        assert!(input.days[1].ranges.is_none());
        assert!(input.days[1].availability.is_empty());
    }

    #[test]
    fn rejects_truncated_and_trailing_data() {
        assert!(decode(&[30, 1]).is_none());
        assert!(decode(&[30, 0, 0, 0, 7]).is_none());
        assert!(decode(&[30, -1, 0, 0]).is_none());
    }

    #[test]
    fn encodes_staff_then_training() {
        let assignment = Assignment {
            member_id: 3,
            start: 600,
            end: 900,
            filler: true,
        };
        let plans = [DayPlan {
            staff: vec![assignment],
            training: vec![],
        }];
        assert_eq!(encode(&plans), vec![1, 3, 600, 900, 1, 0]);
    }
}
