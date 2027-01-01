/**
 * Přihlášení přes vevit.cz: podepsaný ticket za session.
 */

import { describe, it, expect, beforeAll } from 'vitest';

const SECRET = 'testovaci-tajemstvi-pro-sso-0123456789';
const NOW = 1_800_000_000_000;

type Mods = {
  buildServer: typeof import('../server.js').buildServer;
  createMemoryStore: typeof import('../db/store.js').createMemoryStore;
  createTicket: typeof import('../auth/sso.js').createTicket;
};
let m: Mods;

beforeAll(async () => {
  process.env.GAMES_SSO_SECRET = SECRET;
  process.env.PORTAL_URL = 'https://games.vevit.cz/';
  m = {
    ...(await import('../server.js')),
    ...(await import('../db/store.js')),
    ...(await import('../auth/sso.js')),
  } as Mods;
});

const STATE = 'stav-prohlizece-0123456789';
const claims = (patch: Partial<{ uid: string; nick: string; exp: number; n: string; s: string }> = {}) => ({
  uid: '3f2b8f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', nick: 'Eva', exp: NOW + 30_000, n: 'nonce-1', s: STATE, ...patch,
});

describe('SSO z vevit.cz', () => {
  const login = async (ticket: string, store = m.createMemoryStore(), cookieState: string | null = STATE) => {
    const app = m.buildServer(store, { now: () => NOW });
    const r = await app.inject({
      method: 'GET',
      url: `/api/auth/sso?ticket=${encodeURIComponent(ticket)}`,
      headers: cookieState ? { cookie: `__Host-vvfstate=${cookieState}` } : {},
    });
    return { r, app, store };
  };

  it('platný ticket založí session a přesměruje na portál', async () => {
    const { r, app } = await login(m.createTicket(claims(), SECRET));
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe('https://games.vevit.cz/');
    const cookie = String(r.headers['set-cookie']).split(';')[0]!;
    const me = await app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie } });
    expect(me.json().guest).toBeUndefined();
    expect(me.json().total).toBe(0);
    // Hlavička portálu z toho ukazuje, kdo je přihlášený.
    expect(me.json().nickname).toBe('Eva');
  });

  it('ticket jde použít jen jednou', async () => {
    const store = m.createMemoryStore();
    const app = m.buildServer(store, { now: () => NOW });
    const ticket = m.createTicket(claims(), SECRET);
    const url = `/api/auth/sso?ticket=${encodeURIComponent(ticket)}`;
    const headers = { cookie: `__Host-vvfstate=${STATE}` };
    expect((await app.inject({ method: 'GET', url, headers })).statusCode).toBe(302);
    expect((await app.inject({ method: 'GET', url, headers })).statusCode).toBe(401);
  });

  it('ticket s cizím podpisem nebo upraveným obsahem neprojde', async () => {
    expect((await login(m.createTicket(claims({ n: 'a' }), 'jine-tajemstvi-jine-tajemstvi-123'))).r.statusCode).toBe(401);
    const good = m.createTicket(claims({ n: 'b' }), SECRET);
    const [body, sig] = good.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims({ n: 'b' }), uid: 'jiny-ucet-12345' })).toString('base64url');
    expect(forged).not.toBe(body);
    expect((await login(`${forged}.${sig}`)).r.statusCode).toBe(401);
  });

  it('ticket bez state cookie nebo s cizím state neprojde (login CSRF)', async () => {
    const ticket = m.createTicket(claims({ n: 'x1' }), SECRET);
    expect((await login(ticket, m.createMemoryStore(), null)).r.statusCode).toBe(401);
    expect((await login(m.createTicket(claims({ n: 'x2' }), SECRET), m.createMemoryStore(), 'jiny-stav-jiny-stav-123456')).r.statusCode).toBe(401);
  });

  it('po úspěšném přihlášení se state cookie smaže', async () => {
    const { r } = await login(m.createTicket(claims({ n: 'x3' }), SECRET));
    const cookies = ([] as string[]).concat(r.headers['set-cookie'] as string | string[]);
    expect(cookies.some((c) => c.startsWith('__Host-vvfstate=;') && c.includes('Max-Age=0'))).toBe(true);
  });

  it('začátek přihlášení uloží state a pošle hráče na vevit.cz', async () => {
    const app = m.buildServer(m.createMemoryStore(), { now: () => NOW });
    const r = await app.inject({ method: 'GET', url: '/api/auth/sso/start' });
    expect(r.statusCode).toBe(302);
    const state = new URL(String(r.headers.location)).searchParams.get('state');
    expect(state).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(String(r.headers['set-cookie'])).toContain(`__Host-vvfstate=${state}`);
  });

  it('po přihlášení se hráč vrátí na stránku, ze které přišel', async () => {
    const back = async (next: string): Promise<string> => {
      const app = m.buildServer(m.createMemoryStore(), { now: () => NOW });
      const start = await app.inject({ method: 'GET', url: `/api/auth/sso/start?next=${encodeURIComponent(next)}` });
      const state = new URL(String(start.headers.location)).searchParams.get('state')!;
      const cookie = String(start.headers['set-cookie']).split(';')[0]!;
      const ticket = m.createTicket(claims({ n: `zpet-${state}`, s: state }), SECRET);
      const r = await app.inject({ method: 'GET', url: `/api/auth/sso?ticket=${encodeURIComponent(ticket)}`, headers: { cookie } });
      expect(r.statusCode).toBe(302);
      return String(r.headers.location);
    };
    const home = await back('');
    const base = home.replace(/\/+$/, '');
    expect(await back('/cs/sudoku')).toBe(`${base}/cs/sudoku`);
    expect(await back('/cs/hledat?q=%C5%A1achy')).toBe(`${base}/cs/hledat?q=%C5%A1achy`);
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/@evil.com', '.evil.com']) {
      expect(await back(bad), bad).toBe(home);
    }
  });

  it('prošlý ticket a ticket s příliš dlouhou platností neprojdou', async () => {
    expect((await login(m.createTicket(claims({ n: 'c', exp: NOW - 1 }), SECRET))).r.statusCode).toBe(401);
    expect((await login(m.createTicket(claims({ n: 'd', exp: NOW + 3_600_000 }), SECRET))).r.statusCode).toBe(401);
  });

  it('nevhodnou přezdívku z webu nahradí neutrální', async () => {
    const { r, app } = await login(m.createTicket(claims({ n: 'e', nick: 'kokot' }), SECRET));
    expect(r.statusCode).toBe(302);
    const cookie = String(r.headers['set-cookie']).split(';')[0]!;
    const start = await app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie }, payload: { gameSlug: 'sudoku', mode: 'klasik' } });
    expect(start.statusCode).toBe(200);
  });

  it('prázdný nebo nesmyslný ticket vrátí 401, ne 500', async () => {
    expect((await login('')).r.statusCode).toBe(401);
    expect((await login('abc')).r.statusCode).toBe(401);
    const page = (await login('abc')).r;
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.body).toContain('href="/api/auth/sso/start?next=');
    expect((await login('a.b.c.d')).r.statusCode).toBe(401);
  });
});
