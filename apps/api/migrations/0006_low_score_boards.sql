-- Přepočet žebříčků, kde vyhrává nižší výsledek (čas, tahy, rány).
--
-- Do opravy se u nich hráči ukládal jeho NEJHORŠÍ výsledek. Všechny uznané
-- běhy ale zůstaly v `score_runs`, takže nejlepší jde dopočítat.
--
-- Spustit až PO nasazení opraveného API; staré API by data znovu pokazilo.
-- Původní řádky zůstanou v `leaderboards_pred_0006`. Podruhé skript skončí
-- chybou na existující záloze a nic nezmění.

begin;

lock table games.leaderboards in share row exclusive mode;

create temporary table low_modes (game_slug text, mode text, prepocitat boolean) on commit drop;
-- `prepocitat = false`: u starých běhů nejde poznat prohra (lode) nebo start
-- od pozdější úrovně (ostatní). Tyhle žebříčky začnou od nuly.
-- Chybí tu skladnik/klasik, paprsek/klasik a malovane-krizovky/motivy: žebříček
-- už nemají (D-028) a jejich uložené výsledky se nemají měnit.
insert into low_modes values
  ('cara', 'postup', false),
  ('hledac-min', 'zacatecnik', true), ('hledac-min', 'pokrocily', true), ('hledac-min', 'expert', true), ('hledac-min', 'bez-hadani', true), ('hledac-min', 'denni', true),
  ('kostka', 'klasik', false),
  ('kostkopad', 'sprint40', true),
  ('lode', 'stredni', false), ('lode', 'lehka', false), ('lode', 'tezka', false), ('lode', 'dva', false),
  ('mahjong-paskovani', 'klasik', true), ('mahjong-paskovani', 'denni', true),
  ('malovane-krizovky', 'male', true), ('malovane-krizovky', 'stredni', true), ('malovane-krizovky', 'velke', true), ('malovane-krizovky', 'denni', true),
  ('minigolf', 'hriste', false),
  ('mosty', 'stredni', true), ('mosty', 'male', true), ('mosty', 'velke', true), ('mosty', 'denni', true),
  ('okruh', 'mestsky', true), ('okruh', 'lesni', true), ('okruh', 'denni', true),
  ('osmismerka', 'klasik', true), ('osmismerka', 'denni', true),
  ('ovcak', 'postup', false),
  ('ozvena', 'postup', false),
  ('pasiansy', 'freecell', true),
  ('petipismenka', 'denni', true), ('petipismenka', 'nekonecny', true), ('petipismenka', 'tezky', true),
  ('pexeso', 'mala', true), ('pexeso', 'stredni', true), ('pexeso', 'velka', true),
  ('spojovacka', 'stredni', true), ('spojovacka', 'male', true), ('spojovacka', 'velke', true), ('spojovacka', 'denni', true),
  ('sudoku', 'velmi-lehka', true), ('sudoku', 'lehka', true), ('sudoku', 'stredni', true), ('sudoku', 'tezka', true), ('sudoku', 'velmi-tezka', true), ('sudoku', 'soucty-lehke', true), ('sudoku', 'soucty', true), ('sudoku', 'denni', true),
  ('tocenka', 'tri', true), ('tocenka', 'dva', true), ('tocenka', 'ctyri', true), ('tocenka', 'denni', true);

create table games.leaderboards_pred_0006 as
  select l.* from games.leaderboards l join low_modes using (game_slug, mode);
alter table games.leaderboards_pred_0006 enable row level security;
alter table games.leaderboards_pred_0006 force row level security;
revoke all on games.leaderboards_pred_0006 from anon, authenticated;

delete from games.leaderboards l using low_modes m
  where l.game_slug = m.game_slug and l.mode = m.mode;

insert into games.leaderboards (game_slug, mode, period, period_key, user_id, nickname, score, updated_at)
select r.game_slug, r.mode, p.period, p.period_key, r.user_id, u.nickname, min(r.score), max(r.at)
  from (
    -- Konec běhu: XP se připisuje při odeslání, jinak poslední známá aktivita.
    select s.*, coalesce(e.created_at, s.last_seen_at, s.created_at) as at
      from games.score_runs s
      join low_modes m on m.game_slug = s.game_slug and m.mode = s.mode and m.prepocitat
      left join games.xp_events e on e.run_id = s.id
     where s.status = 'validated' and s.score > 0
  ) r
  join games.users u on u.id = r.user_id
  cross join lateral (values
    ('day', to_char(r.at at time zone 'Europe/Prague', 'YYYY-MM-DD')),
    ('week', to_char(r.at at time zone 'Europe/Prague', 'IYYY"-W"IW')),
    ('all', 'all')
  ) as p(period, period_key)
 group by r.game_slug, r.mode, p.period, p.period_key, r.user_id, u.nickname;

commit;
