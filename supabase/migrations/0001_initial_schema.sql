create extension if not exists pgcrypto;

-- Single-row-per-key config.
create table settings (
  setting_key    text primary key,
  setting_value  text not null,
  updated_at     timestamptz not null default now()
);

-- Seed odometer reading, changeable once without a migration.
insert into settings (setting_key, setting_value)
values ('initial_odometer', '100000')
on conflict (setting_key) do nothing;

-- T = Työajo, M = Työmatka, Y = Yksityisajo. The stored letter is the datum;
-- the full Finnish word is a display concern.
create type trip_purpose as enum ('T', 'M', 'Y');

create table trips (
  id  uuid primary key default gen_random_uuid(),

  -- Trip's local (Helsinki) start date. Used for all year grouping, so a trip
  -- that runs past midnight still counts towards the day it began.
  trip_date       date not null,

  odometer_start  integer not null check (odometer_start >= 0),
  odometer_end    integer not null check (odometer_end >= 0),
  distance_km     integer generated always as (odometer_end - odometer_start) stored,

  -- Null for bulk-entered private drives (entry_mode = 'bulk').
  started_at      timestamptz,
  ended_at        timestamptz,
  duration_min    integer generated always as (
                    case
                      when started_at is not null and ended_at is not null
                      then (extract(epoch from (ended_at - started_at)) / 60)::int
                    end
                  ) stored,

  purpose         trip_purpose not null,

  -- Ordered list of destinations, e.g. ["Siilinjärvi", "Maaninka"].
  route           jsonb not null default '[]'::jsonb,
  origin          text,
  -- Denormalised for display: "Kuopio → Siilinjärvi → Maaninka".
  route_text      text,

  break_at_home_or_practice  boolean not null default false,

  entry_mode      text not null default 'single'
                  check (entry_mode in ('single', 'bulk')),

  created_at      timestamptz not null default now(),

  constraint odometer_increases check (odometer_end > odometer_start),
  constraint times_consistent check (
    started_at is null or ended_at is null or ended_at > started_at
  ),
  constraint single_has_times check (
    entry_mode <> 'single' or (started_at is not null and ended_at is not null)
  ),
  constraint bulk_is_private check (
    entry_mode <> 'bulk' or purpose = 'Y'
  )
);

create index trips_trip_date_idx on trips (trip_date desc);
create index trips_created_idx   on trips (created_at desc);
create index trips_purpose_idx   on trips (purpose, trip_date);

-- Destination autocomplete source. Holds start points as well as destinations.
create table places (
  name          text primary key,
  use_count     integer not null default 1,
  last_used_at  timestamptz not null default now()
);
create unique index places_name_ci on places (lower(name));

create table login_attempts (
  id          bigserial primary key,
  ip          text,
  succeeded   boolean not null,
  created_at  timestamptz not null default now()
);
create index login_attempts_ip_idx on login_attempts (ip, created_at desc);

-- RLS on, no policies: only the service role (server-side) can touch anything.
-- The anon key therefore reads nothing, and the browser never holds a key.
alter table trips          enable row level security;
alter table places         enable row level security;
alter table settings       enable row level security;
alter table login_attempts enable row level security;

-- Current odometer = highest end reading, or the seed value if no trips yet.
create or replace function current_odometer()
returns integer language sql stable as $$
  select coalesce(
    (select max(odometer_end) from trips),
    (select setting_value::int from settings where setting_key = 'initial_odometer')
  );
$$;

create or replace function year_stats(p_year integer)
returns table (purpose trip_purpose, total_km bigint, trip_count bigint)
language sql stable as $$
  select t.purpose,
         coalesce(sum(t.distance_km), 0)::bigint,
         count(*)::bigint
  from trips t
  where extract(year from t.trip_date) = p_year
  group by t.purpose;
$$;

-- T trips over 6 h with no break at home or at the practice.
-- Boundary: exactly 6:00 does not count, 6:01 does.
create or replace function long_trips_without_break(p_year integer)
returns bigint language sql stable as $$
  select count(*)::bigint
  from trips
  where purpose = 'T'
    and extract(year from trip_date) = p_year
    and duration_min > 360
    and break_at_home_or_practice = false;
$$;
