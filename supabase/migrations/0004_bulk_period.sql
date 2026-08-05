-- Bulk private drives become one row covering a span of days rather than one
-- row per day.
--
-- On a weekend or a holiday there is nothing to record per day: the odometer
-- says how far the car went between two readings, and splitting that evenly
-- across the days would invent a distribution nobody drove. So a bulk row now
-- carries the first day of the period alongside trip_date, which stays the last
-- day and keeps every existing year-grouping query correct.

alter table trips add column period_start_date date;

-- Any rows written under the old one-row-per-day model covered a single day.
update trips
set period_start_date = trip_date
where entry_mode = 'bulk' and period_start_date is null;

alter table trips add constraint bulk_has_period check (
  entry_mode <> 'bulk' or period_start_date is not null
);

-- A single logged trip is one journey on one date; it never spans days.
alter table trips add constraint period_only_for_bulk check (
  period_start_date is null or entry_mode = 'bulk'
);

alter table trips add constraint period_starts_first check (
  period_start_date is null or period_start_date <= trip_date
);
