/**
 * Přihlášení.
 *
 * Produkce: `GET /api/auth/sso?ticket=…` vymění podepsaný ticket z vevit.cz
 * za session (viz `auth/sso.ts`). Vývoj: `POST /api/auth/dev` bez hesla,
 * v produkci vypnuté, jinak by si kdokoliv založil účet a sbíral XP.
 */

import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import type { Store } from '../db/store.js';
import { createSessionToken, hashToken, sessionCookieHeader } from '../auth/session.js';
import { validateNickname } from '../nickname.js';
import { createTicketLedger, verifyTicket, STATE_PATTERN } from '../auth/sso.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { parseCookie } from '../auth/session.js';

/** Přezdívka z vevit.cz, kterou náš filtr nepustí, se nahradí neutrální. */
function nicknameFromSite(raw: string, uid: string): string {
  const check = validateNickname(raw);
  return check.ok && check.value ? check.value : `Hráč ${uid.replace(/-/g, '').slice(0, 4)}`;
}

/** Cesta portálu, na kterou se hráč po přihlášení vrátí. Nic jiného než cesta neprojde. */
const RETURN_PATH = /^\/(?!\/)[A-Za-z0-9/_-]{0,200}(?:\?[A-Za-z0-9%=&.+_-]{0,200})?$/;

/** Vrací se vždy na `portalUrl`, proměnná je jen cesta: cizí web podstrčit nejde. */
function returnUrl(path: string): string {
  return RETURN_PATH.test(path) ? `${config.portalUrl.replace(/\/+$/, '')}${path}` : config.portalUrl;
}

const failedPage = (again: string): string => `<!doctype html><html lang="cs"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Přihlášení se nepodařilo · VeVit Games</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#08090c;color:#f2f4f7;font:16px/1.5 system-ui,sans-serif">
<main style="max-width:26rem;padding:24px"><h1 style="font-size:1.5rem">Přihlášení se nepodařilo</h1>
<p>Odkaz vypršel nebo byl použitý dvakrát. Zkus to prosím znovu.</p>
<p><a style="color:#3fd496" href="${again}">Přihlásit se znovu</a> · <a style="color:#3fd496" href="/">Zpět na hry</a></p></main></body></html>`;

export function registerAuthRoutes(app: FastifyInstance, store: Store, now: () => number = Date.now): void {
  if (config.ssoSecret) {
    const stateCookie = (value: string, maxAge: number): string =>
      `${config.ssoStateCookie}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

    // Začátek přihlášení: zapamatuje si prohlížeč a pošle ho do vevit.cz.
    // Stránka, ze které hráč přišel, čeká v cookie za tečkou: `<state>.<base64url cesty>`.
    app.get<{ Querystring: { next?: string } }>('/api/auth/sso/start', async (request, reply) => {
      const state = randomBytes(18).toString('base64url');
      const target = new URL(config.ssoIssuerUrl);
      target.searchParams.set('state', state);
      const next = String(request.query.next ?? '');
      const back = RETURN_PATH.test(next) ? `.${Buffer.from(next).toString('base64url')}` : '';
      reply.header('set-cookie', stateCookie(state + back, 600));
      return reply.redirect(target.toString(), 302);
    });

    const firstUse = createTicketLedger();

    // Ticket se pamatuje i v paměti procesu (druhá pojistka). Hlavní ochranou
    // proti opakování je state cookie: po použití se maže, takže ukradený
    // ticket nejde použít ani v jiném procesu.
    app.get<{ Querystring: { ticket?: string } }>('/api/auth/sso', async (request, reply) => {
      const result = verifyTicket(request.query.ticket ?? '', config.ssoSecret, now());
      const [cookieState = '', back = ''] = (parseCookie(request.headers.cookie, config.ssoStateCookie) ?? '').split('.');
      // Stav ve ticketu musí odpovídat cookie prohlížeče, který přihlášení zahájil.
      const sameBrowser = result.ok && STATE_PATTERN.test(cookieState)
        && cookieState.length === result.claims.s.length
        && timingSafeEqual(Buffer.from(cookieState), Buffer.from(result.claims.s));
      if (!result.ok || !sameBrowser || !firstUse(result.claims.n, result.claims.exp, now())) {
        request.log.warn({ reason: !result.ok ? result.reason : !sameBrowser ? 'prohlizec' : 'znovu' }, 'SSO ticket odmítnut');
        reply.header('set-cookie', stateCookie('', 0));
        // Sem přichází prohlížeč přesměrováním, proto stránka s odkazem a ne JSON.
        const again = `/api/auth/sso/start?next=${encodeURIComponent(Buffer.from(back, 'base64url').toString())}`;
        return reply.code(401).type('text/html; charset=utf-8').send(failedPage(again));
      }
      const { uid, nick } = result.claims;
      const id = `vevit:${uid}`;
      await store.upsertUser({ id, nickname: nicknameFromSite(nick, uid), role: 'player' });
      const token = createSessionToken();
      await store.createSession(hashToken(token), id, now() + config.sessionTtlDays * 86_400_000);
      reply.header('set-cookie', [sessionCookieHeader(token), stateCookie('', 0)]);
      return reply.redirect(returnUrl(Buffer.from(back, 'base64url').toString()), 302);
    });
  }

  if (config.isProduction) return;

  app.post<{ Body: { nickname?: string } }>('/api/auth/dev', async (request, reply) => {
    const check = validateNickname(request.body?.nickname ?? '');
    const nickname = check.value;
    if (!check.ok || !nickname) return reply.code(400).send({ error: check.reason });

    const id = `dev:${nickname.toLowerCase()}`;
    await store.upsertUser({ id, nickname, role: 'player' });
    const token = createSessionToken();
    await store.createSession(hashToken(token), id, Date.now() + config.sessionTtlDays * 86_400_000);

    reply.header('set-cookie', sessionCookieHeader(token));
    return reply.send({ id, nickname });
  });
}
