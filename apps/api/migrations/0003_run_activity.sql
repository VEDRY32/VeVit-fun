-- Aktivita hráče v hodnoceném běhu.
--
-- Klient pošle znamení života, když hráč něco dělá. Běh bez aktivity
-- déle než 20 minut server uzavře jako prohraný (bez skóre a bez XP).
-- Sloupec je nepovinný: starší běhy ho nemají a počítá se jim `created_at`.

alter table games.score_runs add column if not exists last_seen_at timestamptz;
