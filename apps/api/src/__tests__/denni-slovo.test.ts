/**
 * Denní slovo: pokusy počítá server (D-027).
 *
 * S `TEST_DATABASE_URL` běží totéž i nad Postgresem ve vlastním schématu;
 * souběh se dá doopravdy ověřit jen tam.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPostgresStore } from '../db/postgres.js';
import { createMemoryStore, type Store } from '../db/store.js';
import { pragueDate } from '../routes/daily.js';
import { buildServer } from '../server.js';

const WORD = 'kniha';
const MISSES = ['barva', 'lampa', 'sopka', 'tunel', 'volba', 'houba', 'motor'];
const SLUG = 'petipismenka';
const MINUTE = 60_000;

type Json = Record<string, any>;
type Harness = { store: Store; close(): Promise<void> };

const stores: [string, () => Promise<Harness>][] = [
  ['paměť', async () => ({ store: createMemoryStore(), close: async () => {} })],
];
const url = process.env.TEST_DATABASE_URL;
if (url) {
  // Vlastní schéma: ostatní testy si `games` při běhu mažou.
  const schema = 'games_denni';
  const migrations = ['0001_games_schema', '0002_xp', '0003_run_activity', '0007_daily_guesses'].map((name) =>
    readFileSync(fileURLToPath(new URL(`../../migrations/${name}.sql`, import.meta.url)), 'utf8')
      .replace(/\bgames\./g, `${schema}.`).replace("'games'", `'${schema}'`).replace(/\bschema (if not exists )?games\b/g, `schema $1${schema}`));
  stores.push(['Postgres', async () => {
    const store = createPostgresStore({ connectionString: url, schema, max: 8 });
    await store.pool.query(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$`);
    await store.pool.query(`drop schema if exists ${schema} cascade`);
    for (const sql of migrations) await store.pool.query(sql);
    return { store, close: () => store.close() };
  }]);
}

describe.each(stores)('denní slovo — %s', (name, make) => {
  let h: Harness;
  let app: ReturnType<typeof buildServer>;
  let clock: number;
  let ip = 0;

  beforeEach(async () => {
    h = await make();
    // Poledne v Praze, ať den během testu nepřeteče.
    clock = Date.parse(`${pragueDate()}T11:00:00Z`);
    app = buildServer(h.store, { now: () => clock });
    await h.store.ensureDailyAnswer(SLUG, pragueDate(clock), WORD);
  });
  afterEach(async () => { await app.close(); });

  /** Prohlížeč: pamatuje si cookies. */
  const browser = () => {
    const jar = new Map<string, string>();
    const call = async (method: 'GET' | 'POST', path: string, payload?: object) => {
      const r = await app.inject({
        method, url: path, payload, remoteAddress: `10.1.${(++ip >> 8) & 255}.${ip & 255}`,
        headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
      });
      for (const line of [r.headers['set-cookie'] ?? []].flat()) {
        const [pair] = line.split(';');
        const cut = pair!.indexOf('=');
        jar.set(pair!.slice(0, cut), pair!.slice(cut + 1));
      }
      return { status: r.statusCode, body: r.json() as Json, raw: r.body };
    };
    return {
      jar,
      guess: (guess: string, extra = {}) => call('POST', '/api/daily/petipismenka/guess', { guess, ...extra }),
      state: () => call('GET', '/api/daily/petipismenka'),
      login: (nickname: string) => call('POST', '/api/auth/dev', { nickname }),
      xp: async () => (await call('GET', '/api/xp/me')).body.total as number,
      call,
    };
  };
  const words = (body: Json): string[] => body.guesses.map((g: Json) => g.guess);
  const board = async () => (await h.store.leaderboard(SLUG, 'denni', 'navzdy', 50, 'low')).map((r) => [r.nickname, r.score]);

  it.each(['host', 'přihlášený'])('sedmý tip server odmítne a nic neprozradí — %s', async (who) => {
    const b = browser();
    if (who !== 'host') await b.login('Eva');
    for (const [i, w] of MISSES.slice(0, 6).entries()) {
      // Pořadí od klienta server nezajímá.
      const r = await b.guess(w, { attempt: 0 });
      expect(r.status).toBe(200);
      expect(r.body.guesses).toHaveLength(i + 1);
      expect(r.body.finished).toBe(i === 5);
      expect(r.raw).not.toContain(WORD);
    }
    for (const w of [MISSES[6]!, WORD]) {
      const r = await b.guess(w);
      expect(r.status).toBe(409);
      expect(r.body.results).toBeUndefined();
      expect(r.body.won).toBe(false);
      expect(r.raw).not.toContain(WORD);
    }
    expect(words((await b.state()).body)).toEqual(MISSES.slice(0, 6));
  });

  it('slovo mimo slovník nevrátí barvy ani nestojí pokus', async () => {
    const b = browser();
    const r = await b.guess('aeiou');
    expect(r.status).toBe(400);
    expect(r.body.results).toBeUndefined();
    expect(words((await b.state()).body)).toEqual([]);
  });

  it('souběžné tipy limit nepřekročí', async () => {
    const b = browser();
    await b.state(); // host dostane cookie
    const rs = await Promise.all(MISSES.map((w) => b.guess(w)));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 200, 409]);
    expect((await b.state()).body.guesses).toHaveLength(6);
  });

  it('opakovaný požadavek a obnovení stránky pokus nestojí', async () => {
    const b = browser();
    const first = await b.guess('barva');
    const again = await Promise.all([b.guess('barva'), b.guess(' BARVA '), b.guess('barva')]);
    for (const r of again) expect(r).toMatchObject({ status: 200, body: { results: first.body.results } });
    const state = (await b.state()).body;
    expect(state.guesses).toEqual([{ guess: 'barva', results: first.body.results }]);
    expect(state.finished).toBe(false);
  });

  it('nový den začíná od nuly', async () => {
    const guest = browser();
    const eva = browser();
    await eva.login('Eva');
    for (const b of [guest, eva]) for (const w of MISSES.slice(0, 6)) await b.guess(w);
    clock += 24 * 60 * MINUTE;
    await h.store.ensureDailyAnswer(SLUG, pragueDate(clock), WORD);
    for (const b of [guest, eva]) {
      expect((await b.state()).body.guesses).toEqual([]);
      expect((await b.guess('barva')).body.guesses).toHaveLength(1);
    }
  });

  it('dva hráči si pokusy neberou a podvržená cookie neplatí', async () => {
    const eva = browser();
    const adam = browser();
    await eva.login('Eva');
    await adam.login('Adam');
    await eva.guess('barva');
    await adam.guess('lampa');
    expect(words((await eva.state()).body)).toEqual(['barva']);
    expect(words((await adam.state()).body)).toEqual(['lampa']);

    const guest = browser();
    await guest.guess('sopka');
    const forged = browser();
    const [cookie, value] = [...guest.jar][0]!;
    forged.jar.set(cookie, `${value.split('.')[0]}.podvrh`);
    expect((await forged.state()).body.guesses).toEqual([]);
  });

  it('po přihlášení má hráč dohromady nejvýš šest tipů a ty na účtu se nepřepíšou', async () => {
    const phone = browser();
    await phone.login('Eva');
    for (const w of MISSES.slice(0, 4)) await phone.guess(w);
    const before = (await phone.state()).body.guesses;

    const pc = browser();
    for (const w of ['barva', 'houba', 'motor', WORD]) await pc.guess(w);
    await pc.login('Eva');
    // Převod spustí víc požadavků naráz; proběhnout smí jednou.
    await Promise.all([pc.state(), pc.state(), pc.guess('volba')]);
    const after = (await pc.state()).body;
    expect(after.guesses.slice(0, 4)).toEqual(before);
    // `barva` na účtu už je, vejdou se houba a motor; uhodnutí je až sedmé.
    expect(words(after)).toEqual([...MISSES.slice(0, 4), 'houba', 'motor']);
    expect(after).toMatchObject({ finished: true, won: false });
    expect(await board()).toEqual([]);

    // Odhlášený prohlížeč se stejnou cookie hosta nové pokusy nedostane.
    pc.jar.delete('__Host-vvfsession');
    expect((await pc.guess('tunel')).status).toBe(409);
    // Jiný účet na stejném počítači cizí tipy nezdědí.
    await pc.login('Adam');
    expect((await pc.state()).body.guesses).toEqual([]);
  });

  it('výsledek a XP zapíše server jednou za den, prohru bez žebříčku', async () => {
    const eva = browser();
    await eva.login('Eva');
    await eva.guess('barva');
    expect(await eva.xp()).toBe(0); // nedohraná hra nic nedává
    clock += MINUTE;
    const win = await eva.guess(WORD, { score: 1 });
    expect(win.body).toMatchObject({ won: true, finished: true, answer: WORD, rank: 1 });
    expect(win.body.xp.awarded).toBeGreaterThan(0);
    const total = await eva.xp();

    clock += 10 * MINUTE;
    await Promise.all([eva.guess(WORD), eva.state(), eva.state()]);
    expect(await eva.xp()).toBe(total);
    expect(await board()).toEqual([['Eva', 2]]);

    const adam = browser();
    await adam.login('Adam');
    for (const w of MISSES.slice(0, 6)) { clock += MINUTE; await adam.guess(w); }
    expect(await adam.xp()).toBeGreaterThan(0);

    const guest = browser();
    await guest.guess(WORD);
    expect(await board()).toEqual([['Eva', 2]]);
  });

  it('výhra na první pokus se počítá a výpadek zápisu dožene další načtení', async () => {
    const b = browser();
    await b.login('Eva');
    const award = vi.spyOn(h.store, 'awardXp').mockRejectedValueOnce(new Error('výpadek'));
    expect(await b.guess(WORD)).toMatchObject({ status: 200, body: { won: true } });
    expect(await b.xp()).toBe(0);
    await b.state();
    expect(await b.xp()).toBeGreaterThan(0);
    expect(await board()).toEqual([['Eva', 1]]);
    award.mockRestore();
  });

  it('výsledek denního slova nejde poslat přes runs/start', async () => {
    const b = browser();
    await b.login('Eva');
    const r = await b.call('POST', '/api/runs/start', { gameSlug: SLUG, mode: 'denni' });
    expect(r.status).toBe(400);
    expect((await b.call('POST', '/api/runs/start', { gameSlug: SLUG, mode: 'nekonecny' })).status).toBe(200);
  });
});
