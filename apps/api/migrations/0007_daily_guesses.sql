-- Tipy denní slovní hry (D-027). Pořadí tipu určuje server, ne klient.
--
-- Spustit PŘED nasazením nového API. Jen přidává tabulku, staré API běží dál.
-- Na 0006 nezávisí; ta se pouští až PO nasazení.
--
-- `player_key`: `u:<id účtu>` nebo `h:<id hosta z podepsané cookie>`.
-- `moved_to`: tipy hosta už převzal tenhle účet. Řádky zůstávají, aby host
-- se stejnou cookie nedostal nových šest pokusů.

create table if not exists games.daily_guesses (
  challenge_date  date not null,
  game_slug       text not null,
  player_key      text not null,
  slot            smallint not null check (slot between 1 and 6),
  guess           text not null,
  results         jsonb not null,
  moved_to        text,
  created_at      timestamptz not null default now(),
  primary key (challenge_date, game_slug, player_key, slot),
  unique (challenge_date, game_slug, player_key, guess)
);

alter table games.daily_guesses enable row level security;
alter table games.daily_guesses force row level security;
revoke all on games.daily_guesses from anon, authenticated;
