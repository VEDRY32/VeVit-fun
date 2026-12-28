/**
 * Směr žebříčků: kde se hraje na čas nebo tahy, vede nižší výsledek.
 *
 * Projde přes API všechny hry a režimy katalogu. S `TEST_DATABASE_URL`
 * (prázdná databáze s migracemi) proběhne totéž i nad Postgresem.
 */

import { afterAll, describe, expect, it, vi } from 'vitest';
import { KVIZ_GAMES } from '@vevit-games/rules/kviz';
import { hasLeaderboard, scoringFor } from '@vevit-games/rules/skore';
import { hashToken } from '../auth/session.js';
import { config } from '../config.js';
import { createPostgresStore } from '../db/postgres.js';
import { createMemoryStore, type Store } from '../db/store.js';
import { buildServer } from '../server.js';

// Kostkopád server přehrává ze záznamu; tady jde jen o zápis do žebříčku.
vi.mock('@vevit-games/rules', async (original) => ({
  ...(await original<typeof import('@vevit-games/rules')>()),
  validateRun: (r: { claimedScore: number }) => ({ status: 'validated', score: r.claimedScore }),
}));

// Přes proměnnou, aby typová kontrola API netahala dovnitř kód her pro prohlížeč.
const catalogPath = '../../../portal/src/lib/catalog.ts';
const { catalog } = (await import(catalogPath)) as {
  catalog: { manifest: { slug: string; modes: { id: string; scoring: 'high' | 'low' }[] } }[];
};

const MODES = catalog
  .filter(({ manifest }) => !KVIZ_GAMES.has(manifest.slug))
  .flatMap(({ manifest }) => manifest.modes.map((m) => ({ slug: manifest.slug, mode: m.id, scoring: m.scoring })))
  // Denní slovo zapisuje server sám, viz denni-slovo.test.ts.
  .filter(({ slug, mode }) => !(slug === 'petipismenka' && mode === 'denni'));
const RANKED = MODES.filter(({ slug, mode }) => hasLeaderboard(slug, mode));

const PLAYERS = ['ada', 'bob'] as const;

const stores: [string, () => Store][] = [['paměť', createMemoryStore]];
const url = process.env.TEST_DATABASE_URL;
if (url) stores.push(['Postgres', () => createPostgresStore({ connectionString: url })]);

describe.each(stores)('směr žebříčků — %s', (_name, make) => {
  const store = make();
  const app = buildServer(store);
  const cookies = {} as Record<(typeof PLAYERS)[number], string>;
  const ready = (async () => {
    for (const id of PLAYERS) {
      await store.upsertUser({ id, nickname: id, role: 'player' });
      const token = `${id}-${Math.random()}`;
      await store.createSession(hashToken(token), id, Date.now() + 3_600_000);
      cookies[id] = `${config.sessionCookie}=${token}`;
    }
  })();
  afterAll(() => app.close()); // zavře i úložiště

  // Každý požadavek z jiné adresy, ať test nenarazí na omezení počtu požadavků.
  let ip = 0;
  const remote = (): string => `10.0.${(++ip >> 8) & 255}.${ip & 255}`;
  const play = async (who: (typeof PLAYERS)[number], slug: string, mode: string, score: number, extra = {}) => {
    const post = (path: string, payload: object) => app.inject({
      method: 'POST', url: path, headers: { cookie: cookies[who] }, remoteAddress: remote(), payload,
    });
    const { runId } = (await post('/api/runs/start', { gameSlug: slug, mode })).json() as { runId: string };
    return (await post('/api/runs/submit', { runId, score, durationMs: 600_000, replay: 'AA==', ...extra })).json() as { accepted: boolean; rank?: number; xp?: { awarded: number } };
  };
  const board = async (slug: string, mode: string) =>
    (await app.inject({ method: 'GET', url: `/api/leaderboards/${slug}?mode=${mode}`, remoteAddress: remote() })).json() as
      Record<'dnes' | 'tyden' | 'navzdy', { nickname: string; score: number }[]>;

  it.each(RANKED)('$slug $mode $scoring', async ({ slug, mode, scoring }) => {
    await ready;
    // Ada má 100 a 300, Bob 200: v obou směrech rozhoduje, který Adin výsledek platí.
    await play('ada', slug, mode, 100);
    await play('ada', slug, mode, 300);
    const bob = await play('bob', slug, mode, 200);
    expect(bob.accepted).toBe(true);
    expect(bob.rank).toBe(2);
    const best = scoring === 'low' ? 100 : 300;
    const rows = await board(slug, mode);
    for (const period of ['dnes', 'tyden', 'navzdy'] as const) {
      expect(rows[period].map((r) => [r.nickname, r.score])).toEqual([['ada', best], ['bob', 200]]);
    }
  });

  it('prohra a start od pozdější úrovně dají XP, ale ne místo v žebříčku', async () => {
    await ready;
    await play('ada', 'lode', 'zkouska', 40);
    const lost = await play('bob', 'lode', 'zkouska', 5, { leaderboard: false });
    expect(lost.accepted).toBe(true);
    expect(lost.xp).toBeDefined();
    expect(lost.rank).toBeUndefined();
    expect((await board('lode', 'zkouska')).navzdy.map((r) => r.nickname)).toEqual(['ada']);
  });

  it('Skladník, Paprsek a Obrázky dají XP, ale žebříček nemají', async () => {
    await ready;
    const without = MODES.filter(({ slug, mode }) => !hasLeaderboard(slug, mode));
    expect(without.map(({ slug, mode }) => `${slug}/${mode}`).sort())
      .toEqual(['malovane-krizovky/motivy', 'paprsek/klasik', 'skladnik/klasik']);
    for (const { slug, mode, scoring } of without) {
      const r = await play('bob', slug, mode, 5);
      // Výsledek z doby před změnou: zůstane uložený, ale neukáže se.
      await store.recordLeaderboardEntry(slug, mode, 'ada', 'ada', 7, scoring);
      expect(r.accepted).toBe(true);
      expect(r.xp).toBeDefined();
      expect(r.rank).toBeUndefined();
      expect(await board(slug, mode)).toEqual({ dnes: [], tyden: [], navzdy: [] });
      const kept = await store.leaderboard(slug, mode, 'navzdy', 10, scoring);
      expect(kept.map((row) => [row.nickname, row.score])).toEqual([['ada', 7]]);
    }
  });

  it('nulový nebo záporný čas se do žebříčku nedostane', async () => {
    await ready;
    for (const score of [0, -5, 0.4]) expect((await play('bob', 'okruh', 'lesni', score)).accepted).toBe(false);
    expect((await board('okruh', 'lesni')).navzdy.every((r) => r.score > 0)).toBe(true);
  });
});

it('tabulka směrů odpovídá manifestům všech her', () => {
  for (const { manifest } of catalog) {
    for (const m of manifest.modes) expect(scoringFor(manifest.slug, m.id), `${manifest.slug}/${m.id}`).toBe(m.scoring);
  }
  expect(scoringFor('neznama', 'klasik')).toBe('high');
});
