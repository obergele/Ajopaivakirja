create extension if not exists pgcrypto;

-- Asetukset: single-row-per-key config
create table asetukset (
  avain          text primary key,
  arvo           text not null,
  paivitetty_at  timestamptz not null default now()
);

insert into asetukset (avain, arvo)
values ('mittarilukema_alku', '100000')
on conflict (avain) do nothing;

create type matkan_tarkoitus as enum ('T', 'M', 'Y');

create table ajot (
  id        uuid primary key default gen_random_uuid(),

  -- Trip's local (Helsinki) start date. Used for all year grouping.
  paivamaara  date not null,

  km_alussa   integer not null check (km_alussa >= 0),
  km_lopussa  integer not null check (km_lopussa >= 0),
  matka_km    integer generated always as (km_lopussa - km_alussa) stored,

  -- Null for bulk-entered private drives (kirjaustapa = 'massa')
  alkoi_at    timestamptz,
  paattyi_at  timestamptz,
  kesto_min   integer generated always as (
                case
                  when alkoi_at is not null and paattyi_at is not null
                  then (extract(epoch from (paattyi_at - alkoi_at)) / 60)::int
                end
              ) stored,

  tarkoitus   matkan_tarkoitus not null,

  -- Ordered list of destinations, e.g. ["Siilinjärvi", "Maaninka"]
  ajoreitti      jsonb not null default '[]'::jsonb,
  lahtopaikka    text,
  -- Denormalised for display: "Kuopio → Siilinjärvi → Maaninka"
  reitti_teksti  text,

  tauko_kotona_tai_vastaanotolla boolean not null default false,

  kirjaustapa  text not null default 'yksittainen'
               check (kirjaustapa in ('yksittainen', 'massa')),

  luotu_at     timestamptz not null default now(),

  constraint km_kasvaa           check (km_lopussa > km_alussa),
  constraint ajat_johdonmukaiset check (
    alkoi_at is null or paattyi_at is null or paattyi_at > alkoi_at
  ),
  constraint yksittaisella_on_ajat check (
    kirjaustapa <> 'yksittainen' or (alkoi_at is not null and paattyi_at is not null)
  ),
  constraint massa_on_yksityinen check (
    kirjaustapa <> 'massa' or tarkoitus = 'Y'
  )
);

create index ajot_paivamaara_idx on ajot (paivamaara desc);
create index ajot_luotu_idx      on ajot (luotu_at desc);
create index ajot_tarkoitus_idx  on ajot (tarkoitus, paivamaara);

-- Destination autocomplete source
create table kohteet (
  nimi         text primary key,
  kaytto_lkm   integer not null default 1,
  viimeksi_at  timestamptz not null default now()
);
create unique index kohteet_nimi_ci on kohteet (lower(nimi));

create table kirjautumisyritykset (
  id        bigserial primary key,
  ip        text,
  onnistui  boolean not null,
  luotu_at  timestamptz not null default now()
);
create index kirjautumisyritykset_ip_idx on kirjautumisyritykset (ip, luotu_at desc);

-- RLS on, no policies: only the service role (server-side) can touch anything.
alter table ajot                 enable row level security;
alter table kohteet              enable row level security;
alter table asetukset            enable row level security;
alter table kirjautumisyritykset enable row level security;

-- Current odometer = highest end reading, or the seed value if no trips yet.
create or replace function hae_mittarilukema()
returns integer language sql stable as $$
  select coalesce(
    (select max(km_lopussa) from ajot),
    (select arvo::int from asetukset where avain = 'mittarilukema_alku')
  );
$$;

create or replace function hae_vuositilastot(p_vuosi integer)
returns table (tarkoitus matkan_tarkoitus, km_yhteensa bigint, ajoja bigint)
language sql stable as $$
  select a.tarkoitus,
         coalesce(sum(a.matka_km), 0)::bigint,
         count(*)::bigint
  from ajot a
  where extract(year from a.paivamaara) = p_vuosi
  group by a.tarkoitus;
$$;

-- T trips over 6 h with no break at home or at the practice.
create or replace function hae_pitkat_ajot(p_vuosi integer)
returns bigint language sql stable as $$
  select count(*)::bigint
  from ajot
  where tarkoitus = 'T'
    and extract(year from paivamaara) = p_vuosi
    and kesto_min > 360
    and tauko_kotona_tai_vastaanotolla = false;
$$;
