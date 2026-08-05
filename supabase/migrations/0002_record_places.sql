-- Destination bookkeeping for the autocomplete list.
--
-- The upsert has to match on lower(name), which is an expression index and so
-- cannot be expressed through PostgREST. Taking the whole route in one array
-- also keeps a trip's save to a single round trip.
--
-- `distinct on (lower(n))` matters: a route naming the same place twice in
-- different casing would otherwise make ON CONFLICT touch one row twice, which
-- Postgres rejects outright.
create or replace function record_places(p_names text[])
returns void language sql as $$
  insert into places (name, use_count, last_used_at)
  select distinct on (lower(n)) n, 1, now()
  from unnest(p_names) as n
  where length(trim(n)) > 0
  order by lower(n), n
  on conflict ((lower(name))) do update
    set use_count    = places.use_count + 1,
        last_used_at = now();
$$;
