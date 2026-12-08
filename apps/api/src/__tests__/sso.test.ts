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
  process.env.PORTAL_URL = 'https://www.vevit.fun/';
  m = {
    ...(await import('../server.js')),
    ...(await import('../db/store.js')),
    ...(await import('../auth/sso.js')),
  } as Mods;
});

const claims = (patch: Partial<{ uid: string; nick: string; exp: number; n: string }> = {}) => ({
  uid: '3f2b8f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', nick: 'Eva', exp: NOW + 30_000, n: 'nonce-1', ...patch,
});

describe('SSO z vevit.cz', () => {
  const login = async (ticket: string, store = m.createMemoryStore()) => {
    const app = m.buildServer(store, { now: () => NOW });
    const r = await app.inject({ method: 'GET', url: `/api/auth/sso?ticket=${encodeURIComponent(ticket)}` });
    return { r, app, store };
  };

  it('platný ticket založí session a přesměruje na portál', async () => {
    const { r, app } = await login(m.createTicket(claims(), SECRET));
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe('https://www.vevit.fun/');
    const cookie = String(r.headers['set-cookie']).split(';')[0]!;
    const me = await app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie } });
    expect(me.json().guest).toBeUndefined();
    expect(me.json().total).toBe(0);
  });

  it('ticket jde použít jen jednou', async () => {
    const store = m.createMemoryStore();
    const app = m.buildServer(store, { now: () => NOW });
    const ticket = m.createTicket(claims(), SECRET);
    const url = `/api/auth/sso?ticket=${encodeURIComponent(ticket)}`;
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(302);
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);
  });

  it('ticket s cizím podpisem nebo upraveným obsahem neprojde', async () => {
    expect((await login(m.createTicket(claims({ n: 'a' }), 'jine-tajemstvi-jine-tajemstvi-123'))).r.statusCode).toBe(401);
    const good = m.createTicket(claims({ n: 'b' }), SECRET);
    const [body, sig] = good.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims({ n: 'b' }), uid: 'jiny-ucet-12345' })).toString('base64url');
    expect(forged).not.toBe(body);
    expect((await login(`${forged}.${sig}`)).r.statusCode).toBe(401);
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
    expect((await login('a.b.c.d')).r.statusCode).toBe(401);
  });
});
