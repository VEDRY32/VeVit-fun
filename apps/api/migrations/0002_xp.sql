-- XP a levely hráčů (D-021).
--
-- Zapisuje výhradně API. Klient XP nikdy neposílá, jen dostane výsledek:
-- kolik server za odehraný běh připsal. Účetní kniha `xp_events` je
-- zdroj pravdy, `user_xp.total_xp` je z ní odvozený součet pro rychlé čtení.

-- --- Zůstatek hráče --------------------------------------------------------

create table if not exists games.user_xp (
  user_id         text primary key references games.users(id) on delete cascade,
  total_xp        bigint not null default 0 check (total_xp >= 0),
  -- Do kdy je hráči započítán čas hraní. Běh, který se s ním překrývá,
  -- dostane XP jen za zbytek — deset otevřených karet nevydělá desetkrát.
  credited_until  timestamptz,
  updated_at      timestamptz not null default now()
);

create index if not exists user_xp_rank_idx on games.user_xp (total_xp desc);

-- --- Účetní kniha ----------------------------------------------------------
-- Jeden řádek na běh. `run_id` je unikátní, takže totéž odeslání nejde
-- připsat dvakrát.

create table if not exists games.xp_events (
  id          bigint generated always as identity primary key,
  user_id     text not null references games.users(id) on delete cascade,
  run_id      uuid not null unique references games.score_runs(id) on delete cascade,
  game_slug   text not null,
  -- Den v časové zóně Praha — podle něj se počítají denní stropy.
  day         date not null,
  raw         double precision not null check (raw >= 0),
  amount      integer not null check (amount >= 0),
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists xp_events_user_idx on games.xp_events (user_id, created_at desc);

-- --- Denní počitadla -------------------------------------------------------
-- Pro denní stropy: `raw` je před stropy, `capped` po stropu hry (posouvá
-- pozici v globálním stropu), `awarded` je to, co hráč skutečně dostal.

create table if not exists games.xp_daily (
  user_id     text not null references games.users(id) on delete cascade,
  day         date not null,
  game_slug   text not null,
  raw         double precision not null default 0,
  capped      double precision not null default 0,
  awarded     integer not null default 0,
  primary key (user_id, day, game_slug)
);

-- --- Jednorázové odměny ----------------------------------------------------
-- `first-play:<hra>` a `daily-mode:<hra>:<den>` — jednou na hráče.

create table if not exists games.xp_claims (
  user_id     text not null references games.users(id) on delete cascade,
  ref         text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, ref)
);

-- --- RLS: stejně jako v 0001 — zapnuté, bez politik, bez grantů -------------

alter table games.user_xp     enable row level security;
alter table games.user_xp     force row level security;
alter table games.xp_events   enable row level security;
alter table games.xp_events   force row level security;
alter table games.xp_daily    enable row level security;
alter table games.xp_daily    force row level security;
alter table games.xp_claims   enable row level security;
alter table games.xp_claims   force row level security;

revoke all on games.user_xp, games.xp_events, games.xp_daily, games.xp_claims from anon, authenticated;
