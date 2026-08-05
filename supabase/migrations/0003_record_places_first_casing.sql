-- Fixes which casing survives when one trip names the same place twice in
-- different cases (origin "kuopio", destination "Kuopio").
--
-- 0002 broke the tie with `order by lower(n), n`, so the winner came down to
-- collation order and could store "kuopio" over the "Kuopio" typed first.
-- `with ordinality` keeps the array's own order, so first occurrence wins.
--
-- The already-exists path was never affected: ON CONFLICT ... DO UPDATE only
-- touches use_count and last_used_at, so an established name keeps its casing.
create or replace function record_places(p_names text[])
returns void language sql as $$
  insert into places (name, use_count, last_used_at)
  select distinct on (lower(n.name)) n.name, 1, now()
  from unnest(p_names) with ordinality as n(name, ord)
  where length(trim(n.name)) > 0
  order by lower(n.name), n.ord
  on conflict ((lower(name))) do update
    set use_count    = places.use_count + 1,
        last_used_at = now();
$$;
